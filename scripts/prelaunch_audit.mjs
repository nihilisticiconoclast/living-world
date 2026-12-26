#!/usr/bin/env node
/**
 * P5-01: pre-launch audit of the built page, at 320, 375 and 1440 px wide.
 *
 * Stops at every moment of every plate (so all of them load and move), then reports:
 *   overflow     elements wider than the viewport (DESIGN.md §11: no horizontal scroll at 320 px)
 *   figures      visible text containing a digit that is not inside a <Fig> ([data-claim-id]),
 *                for a human to trace (P5-05: every figure traces to a verified claim)
 *   spelling     American spellings from a fixed word list (CLAUDE.md rule 7: British English)
 *   bytes        bytes transferred (encoded) per phase: first load, then each plate reached. The phone sizes
 *                have two pixels to the point, as phones do, so they fetch the pictures a phone would
 *   shift        how far the page jumps about while it loads (cumulative layout shift, "good" under 0.1)
 * and saves a full-page screenshot per width to the output folder.
 * Grain: one block per viewport; figures are unique (text, nearest element) pairs.
 * Exits 1 on any overflow, American spelling, or a shift over 0.1; figures are listed for review, not failed.
 *
 *   npm run build && npm run preview
 *   node scripts/prelaunch_audit.mjs [url] [cuddly-lamp assets dir] [out dir]
 */
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { goTo, launch, plates, visit } from './browser.mjs';

const VIEWPORTS = [
	[320, 640],
	[375, 812],
	[1440, 900]
];
const SHIFT_LIMIT = 0.1;
const OBSERVE = `window.__shift = 0;
new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; })
  .observe({ type: 'layout-shift', buffered: true });`;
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
	const out = process.argv[4] ?? join(tmpdir(), 'heartwood-audit');
	mkdirSync(out, { recursive: true });
	const browser = await launch();
	let failures = 0;
	try {
		for (const [w, h] of VIEWPORTS) {
			let bytes = 0;
			let mark = 0;
			const phases = [];
			const phase = (name) => {
				phases.push([name, bytes - mark]);
				mark = bytes;
			};
			const { ctx, page } = await visit(browser, { width: w, height: h, dpr: w < 600 ? 2 : 1, init: OBSERVE, settle: 2500, bytes: (n) => (bytes += n) });
			const shift = await page.evaluate(() => window.__shift);
			phase('first load');
			for (const { id, moments } of await plates(page, { orNone: true })) {
				for (let i = -1; i < moments; i++) {
					await goTo(page, id, i);
					await page.waitForTimeout(i < 0 ? 1500 : 900);
				}
				phase(`reach ${id}`);
			}
			// Walk the whole page too, for whatever isn't pinned.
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
			await page.screenshot({ path: join(out, `page-${w}.png`), fullPage: true, scale: 'css' });

			const total = phases.reduce((a, [, b]) => a + b, 0);
			console.log(`\n## ${w} × ${h}`);
			console.log(`page height ${r.pageHeight} px; screenshot ${join(out, `page-${w}.png`)}`);
			console.log('bytes transferred (encoded):');
			for (const [name, b] of phases) console.log(`  ${name.padEnd(14)} ${(b / 1024).toFixed(1).padStart(8)} KiB`);
			console.log(`  ${'total'.padEnd(14)} ${(total / 1024).toFixed(1).padStart(8)} KiB`);
			console.log(`layout shift while loading: ${shift.toFixed(3)}${shift > SHIFT_LIMIT ? '  FAIL' : ''}`);
			console.log(`overflow: ${r.overflow.length ? '' : 'none'}`);
			for (const o of r.overflow) console.log(`  ${o}`);
			console.log(`American spellings: ${r.spelling.length ? '' : 'none'}`);
			for (const s of r.spelling) console.log(`  ${s}`);
			console.log(`text with digits outside <Fig> (${r.figures.length}, review each):`);
			for (const f of r.figures) console.log(`  ${f}`);
			failures += r.overflow.length + r.spelling.length + (shift > SHIFT_LIMIT ? 1 : 0);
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
