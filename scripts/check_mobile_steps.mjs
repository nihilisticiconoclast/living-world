#!/usr/bin/env node
/**
 * P2-13 — On a phone, is each step's text visible below the pinned plate when the step activates?
 *
 * For viewports 375 × 812 and 390 × 844 and every step of Acts II and III, scroll down in small
 * increments until the step's card gets `.is-active`, then measure at that moment:
 *   plateBottom  bottom edge of the Act's pinned element (whatever is position: sticky in its stage)
 *   textTop      top edge of the step's first line of text
 *   gap          textTop − plateBottom
 *   pinPct       pinned element's height as a % of the screen (spec: ≤ 42)
 * Grain: one row per (viewport, act, step). Exits 1 if any gap < 8 px, any first line is off-screen,
 * any pinned element is taller than 42% of the screen, or a step never activates.
 *
 *   npm run build && npm run preview
 *   node scripts/check_mobile_steps.mjs [url] [cuddly-lamp assets dir]
 *
 * url defaults to http://localhost:4173/heartwood/. The optional assets dir serves the house style
 * locally instead of from jsDelivr (for sandboxes without CDN access). Playwright is not a project
 * dependency: if it isn't importable, a pinned copy is installed once into the OS temp directory
 * (npm install --no-save), so package.json is untouched. Set CHROME to use a system Chrome binary
 * instead of Playwright's own browser.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT_VERSION = '1.66.0';
const VIEWPORTS = [
	[375, 812],
	[390, 844]
];
const ACTS = [
	['II', '.act2', '.act2-stage'],
	['III', '.act3', '.act3-stage']
];
const STEP_PX = 12;
const MIN_GAP = 8;
const MAX_PIN_PCT = 42;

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

const MEASURE = ([cardSel, stageSel]) => {
	const card = document.querySelector(cardSel);
	const first = card.firstElementChild;
	const stage = document.querySelector(stageSel);
	const pinned = [stage, ...stage.querySelectorAll('*')].filter((el) => {
		if (getComputedStyle(el).position !== 'sticky') return false;
		const r = el.getBoundingClientRect();
		return r.height > 0;
	});
	const rects = pinned.map((el) => el.getBoundingClientRect());
	const bottom = rects.length ? Math.max(...rects.map((r) => r.bottom)) : 0;
	const height = rects.length ? Math.max(...rects.map((r) => r.height)) : 0;
	return { plateBottom: bottom, pinHeight: height, textTop: first.getBoundingClientRect().top, vh: innerHeight };
};

async function main() {
	const url = process.argv[2] ?? 'http://localhost:4173/heartwood/';
	const house = process.argv[3];
	const { chromium } = await loadPlaywright();
	const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
	let failures = 0;
	console.log(['viewport', 'act', 'step', 'plateBottom', 'textTop', 'gap', 'pinPct', 'result'].join('\t'));
	try {
		for (const [w, h] of VIEWPORTS) {
			const page = await browser.newPage({ viewport: { width: w, height: h } });
			if (house) {
				await page.route('**/cdn.jsdelivr.net/**', (route) => {
					const file = route.request().url().split('/').pop();
					const type = file.endsWith('.css') ? 'text/css' : 'application/javascript';
					return route.fulfill({ body: readFileSync(join(house, file)), contentType: type });
				});
			}
			await page.goto(url, { waitUntil: 'load' });
			await page.waitForTimeout(1200);
			for (const [act, sect, stage] of ACTS) {
				const n = await page.evaluate((s) => document.querySelectorAll(`${s} [data-step]`).length, sect);
				if (n === 0) throw new Error(`${sect}: no [data-step] cards found`);
				let y = Math.floor(
					await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top + scrollY, sect)
				);
				await page.evaluate((v) => scrollTo(0, v), y);
				await page.waitForTimeout(300);
				for (let i = 0; i < n; i++) {
					const card = `${sect} [data-step="${i}"]`;
					let activated = false;
					for (let k = 0; k < 4000; k++) {
						if (await page.evaluate((c) => document.querySelector(c).classList.contains('is-active'), card)) {
							activated = true;
							break;
						}
						y += STEP_PX;
						await page.evaluate((v) => scrollTo(0, v), y);
						await page.waitForTimeout(16);
					}
					if (!activated) {
						console.log([`${w}x${h}`, act, i + 1, '-', '-', '-', '-', 'FAIL never active'].join('\t'));
						failures++;
						continue;
					}
					const m = await page.evaluate(MEASURE, [card, stage]);
					const gap = m.textTop - m.plateBottom;
					const pinPct = (100 * m.pinHeight) / m.vh;
					const problems = [];
					if (gap < MIN_GAP) problems.push(`gap<${MIN_GAP}`);
					if (m.textTop > m.vh - 24 || m.textTop < 0) problems.push('off-screen');
					if (pinPct > MAX_PIN_PCT) problems.push(`pin>${MAX_PIN_PCT}%`);
					if (problems.length) failures++;
					console.log(
						[`${w}x${h}`, act, i + 1, m.plateBottom.toFixed(0), m.textTop.toFixed(0), gap.toFixed(0), pinPct.toFixed(1),
							problems.length ? `FAIL ${problems.join(' ')}` : 'ok'].join('\t')
					);
				}
			}
			await page.close();
		}
	} finally {
		await browser.close();
	}
	console.log(`failures\t${failures}`);
	process.exit(failures ? 1 : 0);
}

main().catch((err) => {
	console.error(err);
	process.exit(2);
});
