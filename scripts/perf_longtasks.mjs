#!/usr/bin/env node
/**
 * Does any plate hold the page up? (P2-16 and P2-19, rewritten for P8-01.)
 *
 * On a processor slowed to a quarter, goes down the page plate by plate, stopping at every moment of each, and
 * records the long tasks: work of over 50 ms on the main thread, during which nothing can be clicked or typed.
 * Grain: one row per (screen, plate). Exits 1 if any single task reaches 300 ms, or if a plate's pictures never
 * arrived (nothing drawn would otherwise look like nothing slow).
 *
 *   npm run build && npm run preview
 *   node scripts/perf_longtasks.mjs [url] [cuddly-lamp assets dir]
 */
import { goTo, launch, painted, plates, visit } from './browser.mjs';

const SCREENS = [
	[375, 812],
	[1440, 900]
];
const SLOWED = 4;
const LIMIT_MS = 300;
const OBSERVE = `window.__long = [];
new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); })
  .observe({ type: 'longtask', buffered: true });`;

const browser = await launch();
let failures = 0;
console.log(['screen', 'plate', 'long tasks', 'longest ms', 'total ms', 'result'].join('\t'));
try {
	for (const [width, height] of SCREENS) {
		const { ctx, page } = await visit(browser, { width, height, throttle: SLOWED, init: OBSERVE, settle: 4000 });
		let seen = 0;
		const row = async (name, limited = true) => {
			const all = await page.evaluate(() => window.__long);
			const mine = all.slice(seen);
			seen = all.length;
			const longest = Math.max(0, ...mine);
			const ok = !limited || longest < LIMIT_MS;
			if (!ok) failures++;
			console.log([`${width}x${height}`, name, mine.length, longest.toFixed(0), mine.reduce((a, b) => a + b, 0).toFixed(0), ok ? 'ok' : 'FAIL'].join('\t'));
		};
		await row('first load', false);
		const through = async ({ id, moments }) => {
			for (let i = -1; i < moments; i++) {
				await goTo(page, id, i);
				await page.waitForTimeout(3200);
				if (i === 0) await painted(page, id);
			}
			await row(id);
		};
		const [opening, balance, ...rest] = await plates(page);
		await through(opening);
		await through(balance);
		// The same hug isn't pinned: it grows once, in place.
		await page.evaluate(() => document.querySelector('.hug').scrollIntoView({ block: 'start' }));
		await page.waitForTimeout(7000);
		if (!(await page.locator('.hug-ink.is-shown').count())) {
			failures++;
			console.log(`${width}x${height}\thug\tnever drawn\tFAIL`);
		}
		await row('hug');
		for (const plate of rest) await through(plate);
		await ctx.close();
	}
} finally {
	await browser.close();
}
console.log(`failures\t${failures}`);
process.exit(failures || process.exitCode ? 1 : 0);
