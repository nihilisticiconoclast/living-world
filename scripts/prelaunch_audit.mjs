#!/usr/bin/env node
/**
 * P5-01: pre-launch audit of the built page, at 320, 375 and 1440 px wide.
 *
 * Scrolls the whole page in steps (so every lazy plate loads and animates), then reports:
 *   overflow     elements wider than the viewport (DESIGN.md §11: no horizontal scroll at 320 px)
 *   figures      visible text containing a digit that is not inside a <Fig> ([data-claim-id]),
 *                for a human to trace (P5-05: every figure traces to a verified claim)
 *   spelling     American spellings from a fixed word list (CLAUDE.md rule 7: British English)
 *   bytes        bytes transferred (encoded) per phase: first load, then each section reached
 * and saves a full-page screenshot per width to the output folder.
 * Grain: one block per viewport; figures are unique (text, nearest element) pairs.
 * Exits 1 on any overflow or American spelling; figures are listed for review, not failed.
 *
 *   npm run build && npm run preview
 *   node scripts/prelaunch_audit.mjs [url] [out dir] [cuddly-lamp assets dir]
 *
 * Playwright as in scripts/check_mobile_steps.mjs (installed into the OS temp directory if it
 * isn't importable; set CHROME to use a system Chrome).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT_VERSION = '1.66.0';
const VIEWPORTS = [
	[320, 640],
	[375, 812],
	[1440, 900]
];
const SECTIONS = [
	['act2', '.act2'],
	['hug', '.hug'],
	['rope', '.rope'],
	['pledge', '.pledge'],
	['act3', '.act3']
];
// American → British. Matched as whole words, case-insensitive.
const US_WORDS = [
	'color', 'colors', 'colored', 'center', 'centers', 'centered', 'meter', 'meters', 'liter',
	'liters', 'gray', 'favorite', 'behavior', 'neighbor', 'neighbors', 'neighboring', 'organize',
	'organized', 'recognize', 'recognized', 'analyze', 'analyzed', 'modeled', 'modeling', 'labeled',
	'labeling', 'traveled', 'program', 'defense', 'license', 'catalog', 'artifact', 'fiber',
	'harbor', 'kilometer', 'kilometers', 'centimeter', 'centimeters', 'visualize', 'visualization',
	'optimize', 'emphasize', 'realize', 'realized', 'quantize', 'quantized', 'percent',
	'aluminum', 'analog', 'caliber', 'canceled', 'canceling', 'catalogs', 'cozy', 'endeavor', 'flavor', 'fulfill',
	'honor', 'honors', 'humor', 'jewelry', 'labor', 'leveled', 'maneuver', 'mold', 'odor', 'pajamas',
	'plow', 'rumor', 'signaled', 'skeptical', 'theater', 'totaled', 'traveling', 'vapor', 'apologize', 'criticize',
	'minimize', 'maximize', 'prioritize', 'summarize', 'utilize', 'categorize', 'characterize', 'standardize', 'offense', 'aging'
];

async function loadPlaywright() {
	try {
		return await import('playwright');
	} catch {
		const dir = join(tmpdir(), `heartwood-playwright-${PLAYWRIGHT_VERSION}`);
		const entry = join(dir, 'node_modules', 'playwright', 'index.mjs');
		if (!existsSync(entry)) {
			const cmd = ['install', '--no-save', '--no-audit', '--no-fund', '--prefix', dir, `playwright@${PLAYWRIGHT_VERSION}`];
			console.error(`$ npm ${cmd.join(' ')}`);
			execFileSync('npm', cmd, { stdio: ['ignore', 'ignore', 'inherit'] });
		}
		return await import(pathToFileURL(entry).href);
	}
}

/** Runs in the page: overflowing elements, untraced digits, American spellings. */
function inspect(usWords) {
	const vw = document.documentElement.clientWidth;
	const overflow = [];
	if (document.documentElement.scrollWidth > vw) {
		for (const el of document.querySelectorAll('body *')) {
			const r = el.getBoundingClientRect();
			if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
				const cs = getComputedStyle(el);
				if (cs.position === 'fixed' || cs.visibility === 'hidden') continue;
				overflow.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} right=${Math.round(r.right)} vw=${vw}`);
			}
		}
	}
	const figures = new Map();
	const words = new Map();
	const re = new RegExp(`\\b(${usWords.join('|')})\\b`, 'gi');
	const walker = document.createTreeWalker(document.querySelector('main') ?? document.body, NodeFilter.SHOW_TEXT);
	for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		const text = n.textContent.replace(/\s+/g, ' ').trim();
		if (!text) continue;
		const host = n.parentElement;
		if (!host || host.closest('script, style')) continue;
		const where = host.closest('[class]');
		const tag = where ? `${where.tagName.toLowerCase()}.${[...where.classList].slice(0, 2).join('.')}` : host.tagName.toLowerCase();
		if (/\d/.test(text) && !host.closest('[data-claim-id]')) {
			const key = `${tag} :: ${text.slice(0, 140)}`;
			figures.set(key, (figures.get(key) ?? 0) + 1);
		}
		for (const m of text.matchAll(re)) words.set(`${m[0]} (in ${tag})`, 1);
	}
	return {
		overflow: overflow.slice(0, 20),
		figures: [...figures.keys()].sort(),
		spelling: [...words.keys()].sort(),
		pageHeight: document.documentElement.scrollHeight
	};
}

async function main() {
	const url = process.argv[2] ?? 'http://localhost:4173/heartwood/';
	const out = process.argv[3] ?? join(tmpdir(), 'heartwood-audit');
	const house = process.argv[4];
	mkdirSync(out, { recursive: true });
	const { chromium } = await loadPlaywright();
	const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
	let failures = 0;
	try {
		for (const [w, h] of VIEWPORTS) {
			const ctx = await browser.newContext({ viewport: { width: w, height: h } });
			const page = await ctx.newPage();
			if (house) {
				await page.route('**/cdn.jsdelivr.net/**', (route) => {
					const file = route.request().url().split('/').pop();
					const type = file.endsWith('.css') ? 'text/css' : 'application/javascript';
					return route.fulfill({ body: readFileSync(join(house, file)), contentType: type });
				});
			}
			const cdp = await ctx.newCDPSession(page);
			await cdp.send('Network.enable');
			let bytes = 0;
			cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
			const phases = [];
			let mark = 0;
			const phase = (name) => {
				phases.push([name, bytes - mark]);
				mark = bytes;
			};

			await page.goto(url, { waitUntil: 'load' });
			await page.waitForTimeout(2500);
			phase('first load');
			for (const [name, sel] of SECTIONS) {
				await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'start' }), sel);
				await page.waitForTimeout(2500);
				phase(`reach ${name}`);
			}
			// Walk the whole page so every step and lazy element is reached.
			const height = await page.evaluate(() => document.documentElement.scrollHeight);
			for (let y = 0; y < height; y += Math.round(h * 0.8)) {
				await page.evaluate((v) => scrollTo(0, v), y);
				await page.waitForTimeout(250);
			}
			await page.waitForTimeout(6000);
			phase('rest of page');

			const r = await page.evaluate(inspect, US_WORDS);
			await page.evaluate(() => scrollTo(0, 0));
			await page.waitForTimeout(500);
			await page.screenshot({ path: join(out, `page-${w}.png`), fullPage: true });

			const total = phases.reduce((a, [, b]) => a + b, 0);
			console.log(`\n## ${w} × ${h}`);
			console.log(`page height ${r.pageHeight} px; screenshot ${join(out, `page-${w}.png`)}`);
			console.log('bytes transferred (encoded):');
			for (const [name, b] of phases) console.log(`  ${name.padEnd(14)} ${(b / 1024).toFixed(1).padStart(8)} KiB`);
			console.log(`  ${'total'.padEnd(14)} ${(total / 1024).toFixed(1).padStart(8)} KiB`);
			console.log(`overflow: ${r.overflow.length ? '' : 'none'}`);
			for (const o of r.overflow) console.log(`  ${o}`);
			console.log(`American spellings: ${r.spelling.length ? '' : 'none'}`);
			for (const s of r.spelling) console.log(`  ${s}`);
			console.log(`text with digits outside <Fig> (${r.figures.length}, review each):`);
			for (const f of r.figures) console.log(`  ${f}`);
			failures += r.overflow.length + r.spelling.length;
			await ctx.close();
		}
	} finally {
		await browser.close();
	}
	console.log(`\nfailures\t${failures}`);
	process.exit(failures ? 1 : 0);
}

main().catch((err) => {
	console.error(err);
	process.exit(2);
});
