#!/usr/bin/env node
/**
 * P2-16: long tasks while scrolling past the rope plate into Act III, at 4× CPU throttle.
 *
 * For viewports 375 × 812 and 1440 × 900: load the page and let it settle, scroll to the rope
 * plate (Act II coda), then to each Act III step in turn. Long tasks (main-thread tasks over
 * 50 ms, from PerformanceObserver) are grouped by phase. Grain: one row per (viewport, phase).
 * Exits 1 if the longest task in the "rope" phase is 500 ms or more at either size.
 *
 *   npm run build && npm run preview
 *   node scripts/perf_longtasks.mjs [url] [cuddly-lamp assets dir]
 *
 * Same Playwright arrangement as scripts/check_mobile_steps.mjs (installed into the OS temp
 * directory if it isn't importable; set CHROME to use a system Chrome).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT_VERSION = '1.66.0';
const VIEWPORTS = [
	[375, 812],
	[1440, 900]
];
const THROTTLE = 4;
const ROPE_LIMIT_MS = 500;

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

const OBSERVE = `window.__lt = [];
new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); })
  .observe({ type: 'longtask', buffered: true });`;

async function main() {
	const url = process.argv[2] ?? 'http://localhost:4173/heartwood/';
	const house = process.argv[3];
	const { chromium } = await loadPlaywright();
	const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
	let worstRope = 0;
	console.log(['viewport', 'phase', 'longTasks', 'maxMs', 'totalMs'].join('\t'));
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
			await page.addInitScript(OBSERVE);
			const cdp = await ctx.newCDPSession(page);
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });

			let seen = 0;
			const phase = async (name) => {
				const all = await page.evaluate(() => window.__lt);
				const mine = all.slice(seen);
				seen = all.length;
				const max = mine.length ? Math.max(...mine) : 0;
				const total = mine.reduce((a, b) => a + b, 0);
				console.log([`${w}x${h}`, name, mine.length, max.toFixed(0), total.toFixed(0)].join('\t'));
				return max;
			};

			await page.goto(url, { waitUntil: 'load' });
			await page.waitForTimeout(4000);
			await phase('load');

			await page.evaluate(() => document.querySelector('.rope').scrollIntoView({ block: 'start' }));
			await page.waitForTimeout(7000);
			worstRope = Math.max(worstRope, await phase('rope'));

			const steps = await page.evaluate(() => document.querySelectorAll('.act3 [data-step]').length);
			for (let i = 0; i < steps; i++) {
				await page.evaluate(
					(k) => document.querySelector(`.act3 [data-step="${k}"]`).scrollIntoView({ block: 'center' }),
					i
				);
				await page.waitForTimeout(3500);
				await phase(`act3-step${i + 1}`);
			}
			await ctx.close();
		}
	} finally {
		await browser.close();
	}
	const ok = worstRope < ROPE_LIMIT_MS;
	console.log(`worst rope-phase long task\t${worstRope.toFixed(0)} ms\t${ok ? 'ok' : `FAIL (limit ${ROPE_LIMIT_MS} ms)`}`);
	process.exit(ok ? 0 : 1);
}

main().catch((err) => {
	console.error(err);
	process.exit(2);
});
