#!/usr/bin/env node
/**
 * P2-16, P2-19: long tasks while scrolling past the two data plates of Act II into Act III, at 4×
 * CPU throttle.
 *
 * For viewports 375 × 812 and 1440 × 900: load the page and let it settle, scroll to The same hug
 * and let the tree finish growing, then to the rope plate (Act II coda), then to each Act III step
 * in turn. On a desktop screen the rope starts building while the tree is growing, so a separate
 * load with blank space under the first plate, which keeps every later plate out of range, gives
 * its own cost ("hug alone"). Long tasks (main-thread tasks over 50 ms, from PerformanceObserver)
 * are grouped by phase.
 * Grain: one row per (viewport, phase).
 * Exits 1 if the longest task reaches 300 ms for the hug alone or 500 ms for the rope at either
 * size, or if either plate didn't finish drawing (nothing drawn would otherwise look like nothing
 * slow). The "hug" phase is printed but has no limit: its worst task is the rope's.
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
const LIMITS_MS = { 'hug alone': 300, rope: 500 };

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
	const worst = {};
	const undrawn = [];
	console.log(['viewport', 'phase', 'longTasks', 'maxMs', 'totalMs'].join('\t'));
	try {
		for (const [w, h] of VIEWPORTS) {
			/** A fresh, throttled page, and a function that prints the long tasks since it was last called. */
			const open = async () => {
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
				await page.goto(url, { waitUntil: 'load' });
				await page.waitForTimeout(4000);
				let seen = 0;
				const phase = async (name) => {
					const all = await page.evaluate(() => window.__lt);
					const mine = all.slice(seen);
					seen = all.length;
					const max = mine.length ? Math.max(...mine) : 0;
					const total = mine.reduce((a, b) => a + b, 0);
					if (name) console.log([`${w}x${h}`, name, mine.length, max.toFixed(0), total.toFixed(0)].join('\t'));
					return max;
				};
				/** Scroll a plate to the top, give it time to draw, and record its worst task. */
				const plate = async (sel, drawn, name) => {
					await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start' }), sel);
					await page.waitForTimeout(7000);
					worst[name] = Math.max(worst[name] ?? 0, await phase(name));
					if (!(await page.locator(drawn).count())) undrawn.push(`${name} at ${w}x${h}`);
				};
				return { ctx, page, phase, plate };
			};

			const alone = await open();
			await alone.page.evaluate(() => {
				const gap = document.createElement('div');
				gap.style.height = '5000px';
				document.querySelector('.hug').after(gap);
			});
			await alone.phase('');
			await alone.plate('.hug', '.hug-ink.is-shown', 'hug alone');
			await alone.ctx.close();

			const { ctx, page, phase, plate } = await open();
			await phase('load');
			await plate('.hug', '.hug-ink.is-shown', 'hug');
			await plate('.rope', '.rope.is-drawn', 'rope');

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
	let failed = undrawn.length > 0;
	for (const [name, limit] of Object.entries(LIMITS_MS)) {
		if (worst[name] >= limit) failed = true;
		console.log(`worst ${name} long task\t${worst[name].toFixed(0)} ms\t${worst[name] < limit ? 'ok' : 'FAIL'} (limit ${limit} ms)`);
	}
	if (undrawn.length) console.log(`FAIL\tnever drawn: ${undrawn.join(', ')}`);
	process.exit(failed ? 1 : 0);
}

main().catch((err) => {
	console.error(err);
	process.exit(2);
});
