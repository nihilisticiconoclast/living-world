#!/usr/bin/env node
/**
 * Does any plate hold the page up? (P2-16 and P2-19, rewritten for P8-01.)
 *
 * On a processor slowed to a quarter, goes down the page plate by plate, stopping at every moment of each, and
 * records the long tasks: work of over 50 ms on the main thread, during which nothing can be clicked or typed.
 * Grain: one row per (screen, plate). Exits 1 if any single task reaches 300 ms, or if a plate's pictures never
 * arrived (nothing drawn would otherwise look like nothing slow).
 *
 * On the sketchbook (a url ending in /lab/), each sketch is measured by itself with the others taken off the page,
 * from the moment the page opens, and the limit is 200 ms.
 *
 *   npm run build && npm run preview
 *   node scripts/perf_longtasks.mjs [url] [cuddly-lamp assets dir]
 */
import { goTo, launch, painted, pinned, plates, sketchbook, sketches, visit } from './browser.mjs';

const SCREENS = [
	[375, 812],
	[1440, 900]
];
const SLOWED = 4;
const LIMIT_MS = sketchbook ? 200 : 300;
const OBSERVE = `window.__long = [];
new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); })
  .observe({ type: 'longtask', buffered: true });`;
/** Hidden, the other sketches never come near the reader, so their code is never fetched. */
const without = (names) => `document.addEventListener('DOMContentLoaded', () => {
	const others = document.createElement('style');
	others.textContent = ${JSON.stringify(names.map((n) => `[id="${n}"] { display: none }`).join('\n'))};
	document.head.append(others);
});`;

const browser = await launch();
let failures = 0;

/** Opens the page on a slowed processor. `row` prints what has held it up since the last row. */
async function open([width, height], init = '') {
	const { ctx, page } = await visit(browser, { width, height, throttle: SLOWED, init: OBSERVE + init, settle: 4000 });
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
	const through = async ({ id, moments }) => {
		for (let i = -1; i < moments; i++) {
			await goTo(page, id, i);
			await page.waitForTimeout(3200);
			if (i === 0) await painted(page, id);
		}
	};
	const never = (name) => {
		failures++;
		console.log(`${width}x${height}\t${name}\tnever drawn\tFAIL`);
	};
	return { ctx, page, row, through, never };
}

async function frontPage(screen) {
	const { ctx, page, row, through, never } = await open(screen);
	await row('first load', false);
	const [opening, balance, ...rest] = await plates(page);
	for (const plate of [opening, balance]) {
		await through(plate);
		await row(plate.id);
	}
	// The same hug isn't pinned: it grows once, in place.
	await page.evaluate(() => document.querySelector('.hug').scrollIntoView({ block: 'start' }));
	await page.waitForTimeout(7000);
	if (await page.locator('.hug-ink.is-shown').count()) await row('hug');
	else never('hug');
	for (const plate of rest) {
		await through(plate);
		await row(plate.id);
	}
	await ctx.close();
}

async function everySketch(screen) {
	const { ctx, page } = await visit(browser, { width: screen[0], height: screen[1] });
	const names = await sketches(page);
	await ctx.close();
	if (!names.length) throw new Error('nothing in the sketchbook to check');
	for (const name of names) {
		const { ctx, page, row, through, never } = await open(screen, without(names.filter((n) => n !== name)));
		await page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: 'start', behavior: 'instant' }), name);
		await page.waitForTimeout(5000);
		for (const plate of await pinned(page, `[id="${name}"]`)) await through(plate);
		if (await page.locator(`[id="${name}"] :is(img, canvas, svg)`).count()) await row(name);
		else never(name);
		await ctx.close();
	}
}

console.log(['screen', 'plate', 'long tasks', 'longest ms', 'total ms', 'result'].join('\t'));
try {
	for (const screen of SCREENS) await (sketchbook ? everySketch(screen) : frontPage(screen));
} finally {
	await browser.close();
}
console.log(`failures\t${failures}`);
process.exit(failures || process.exitCode ? 1 : 0);
