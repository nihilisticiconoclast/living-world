#!/usr/bin/env node
/**
 * Does every plate move smoothly? (P2-18's frame check for the rope, widened to all of them in P8-01.)
 *
 * Jumps from each moment of each pinned plate to the next, and records every requestAnimationFrame interval
 * for the 2.8 s in which the plate moves. Grain: one row per (screen, plate), giving its slowest moment, and
 * the longest frame of any moment.
 *
 * Limits, set for a machine with no graphics chip, where every pixel is mixed by the processor:
 *   1440 × 900 and the phone size   median 20 ms, 90th percentile 34 ms
 *   1920 × 1080                     median 34 ms (30 frames a second), 90th percentile 51 ms; but the rope keeps
 *                                   the tighter limit it was given in P2-18, after James found it slow
 *   everywhere                      no frame over 250 ms, which a reader would take for a freeze
 * A plate in which nothing moved fails too: a frozen plate would look perfectly smooth.
 *
 * Also checks, at 1440 × 900 on a sharp (2x) screen:
 *   canvas   every canvas has a pixel for each one on the screen, up to its own cap
 *   thread   pointing at the rope names the tree the thread came from
 *   drag     the hole in Act III follows the arrow keys, and the towns named under it change
 *
 *   npm run build && npm run preview
 *   node scripts/check_frames.mjs [url] [cuddly-lamp assets dir]
 */
import { goTo, launch, painted, plates, visit } from './browser.mjs';

const TIGHT = { median: 20, p90: 34 };
const LOOSE = { median: 34, p90: 51 };
const SCREENS = [
	[1920, 1080, LOOSE],
	[1440, 900, TIGHT],
	[375, 812, TIGHT]
];
const ALWAYS_TIGHT = new Set(['rope']);
const FREEZE_MS = 250;
const RECORD_MS = 2800;

/** Runs in the page: frame intervals, and whether anything in the plate was animating or being drawn. */
const record = ([track, ms]) =>
	new Promise((done) => {
		const plate = document.querySelector(`[data-track="${track}"]`);
		const gaps = [];
		let moving = 0;
		let last;
		const start = performance.now();
		const tick = (now) => {
			if (last !== undefined) gaps.push(now - last);
			last = now;
			if (gaps.length % 8 === 1) moving += plate.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length;
			if (now - start < ms) requestAnimationFrame(tick);
			else done({ gaps, moving });
		};
		requestAnimationFrame(tick);
	});

const stats = (gaps) => {
	const s = [...gaps].sort((a, b) => a - b);
	const at = (q) => s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)];
	return { median: at(0.5), p90: at(0.9), max: s[s.length - 1] };
};

const browser = await launch();
let failures = 0;
const say = (ok, ...cells) => {
	if (!ok) failures++;
	console.log([...cells, ok ? 'ok' : 'FAIL'].join('\t'));
};
console.log(['screen', 'plate', 'slowest moment', 'median ms', 'p90 ms', 'longest ms', 'why', 'result'].join('\t'));
try {
	for (const [width, height, limits] of SCREENS) {
		const { ctx, page } = await visit(browser, { width, height });
		for (const { id, moments } of await plates(page)) {
			await goTo(page, id, -1);
			await page.waitForTimeout(700);
			let worst = null;
			let longest = 0;
			let moved = 0;
			for (let i = 0; i < moments; i++) {
				await goTo(page, id, i);
				const { gaps, moving } = await page.evaluate(record, [id, RECORD_MS]);
				if (i === 0) await painted(page, id);
				const s = { moment: i + 1, ...stats(gaps) };
				moved += moving;
				longest = Math.max(longest, s.max);
				if (!worst || s.median > worst.median || (s.median === worst.median && s.p90 > worst.p90)) worst = s;
			}
			const limit = ALWAYS_TIGHT.has(id) ? TIGHT : limits;
			const why = [
				worst.median > limit.median && `median over ${limit.median}`,
				worst.p90 > limit.p90 && `p90 over ${limit.p90}`,
				longest > FREEZE_MS && 'froze',
				!moved && 'nothing moved'
			].filter(Boolean);
			say(!why.length, `${width}x${height}`, id, worst.moment, worst.median.toFixed(1), worst.p90.toFixed(1), longest.toFixed(0), why.join(', ') || '-');
		}
		await ctx.close();
	}

	const { ctx, page } = await visit(browser, { width: 1440, height: 900, dpr: 2 });
	for (const { id, moments } of await plates(page)) {
		await goTo(page, id, -1);
		await page.waitForTimeout(500);
		await goTo(page, id, Math.min(1, moments - 1));
		await page.waitForTimeout(1500);
		const canvases = await page.evaluate(
			(track) =>
				[...document.querySelectorAll(`[data-track="${track}"] canvas`)].map((c) => {
					const shown = c.getBoundingClientRect();
					return { ratio: c.width / shown.width, pixels: c.width * c.height };
				}),
			id
		);
		for (const c of canvases) say(c.ratio >= 1.9 || c.pixels >= 8e6, 'canvas', id, `${c.ratio.toFixed(2)} px per px`, `${(c.pixels / 1e6).toFixed(1)} MP`);
	}

	await goTo(page, 'rope', 1);
	await page.waitForTimeout(2600);
	const art = await page.locator('[data-track="rope"] .art').boundingBox();
	await page.mouse.move(art.x + art.width * 0.5, art.y + art.height * 0.45);
	let named = '';
	for (let k = 0; k < 12 && !named; k++) {
		await page.mouse.move(art.x + art.width * (0.42 + k * 0.02), art.y + art.height * 0.45, { steps: 3 });
		await page.waitForTimeout(120);
		named = (await page.locator('[data-track="rope"] .meet').innerText()).replace(/\s+/g, ' ').trim();
	}
	say(/^Tree \d+ .*\d m³/.test(named), 'thread', named || 'nothing was named');

	const last = (await plates(page)).at(-1);
	await goTo(page, last.id, last.moments - 1);
	await page.waitForTimeout(3200);
	const towns = () => page.locator(`[data-track="${last.id}"] [data-caption].is-on`).innerText();
	const before = await towns();
	await page.locator(`[data-track="${last.id}"] [aria-label^="The hole."]`).focus();
	for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowUp');
	await page.waitForTimeout(900);
	const after = await towns();
	say(before !== after && /cover/.test(after), 'drag', after.replace(/\s+/g, ' ').slice(0, 110));
	await ctx.close();
} finally {
	await browser.close();
}
console.log(`failures\t${failures}`);
process.exit(failures || process.exitCode ? 1 : 0);
