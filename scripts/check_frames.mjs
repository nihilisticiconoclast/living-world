#!/usr/bin/env node
/**
 * Does every plate move smoothly? (P2-18's frame check for the rope, widened to all of them in P8-01.)
 *
 * Jumps from each moment of each pinned plate to the next, and records every requestAnimationFrame interval
 * for the 2.8 s in which the plate moves. Grain: one row per (screen, plate), giving its slowest moment, and
 * the longest frame of any moment.
 *
 * Limits, for a machine with no graphics chip, where every pixel is mixed by the processor. They are set where a
 * reader would notice, not where this page happens to be: a shared machine drifts by half over an evening, so a
 * limit at the edge flips a coin (docs/LESSONS.md, LW-21).
 *   phone size     median 20 ms, 90th percentile 34 ms
 *   desktop sizes  median 34 ms (30 frames a second), 90th percentile 67 ms; tighter for the rope (20 and 51), which
 *                  James once found slow; looser for Act III (51 and 84), whose dive moves two whole maps at once
 *   everywhere     no frame over 250 ms, which a reader would take for a freeze
 * The rope as it was before P2-18 (median 67 to 133 ms) and Act III's freeze (700 ms, LW-18) both fail these.
 * A plate in which nothing moved fails too: a frozen plate would look perfectly smooth. The last line says how fast
 * the machine was. To compare two builds, alternate them.
 *
 * Also checks, at 1440 × 900 on a sharp (2x) screen:
 *   canvas   every canvas has a pixel for each one on the screen, up to its own cap
 *   thread   pointing at the rope names the tree the thread came from
 *   drag     the hole in Act III follows the arrow keys, and the towns named under it change
 *
 *   npm run build && npm run preview
 *   node scripts/check_frames.mjs [url] [cuddly-lamp assets dir]
 *
 * Works on the sketchbook too (a url ending in /lab/), for the sketches that are pinned.
 */
import { goTo, launch, painted, plates, sketchbook, visit } from './browser.mjs';

const PHONE = { median: 20, p90: 34 };
const DESKTOP = { median: 34, p90: 67 };
const OWN_LIMITS = { rope: { median: 20, p90: 51 }, act3: { median: 51, p90: 84 } };
const SCREENS = [
	[1920, 1080],
	[1440, 900],
	[375, 812]
];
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

/** Milliseconds a frame for a fixed, heavy scene, the best of three: how fast this machine is mixing layers now. */
async function machine(browser) {
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
	const page = await ctx.newPage();
	await page.setContent(`<style>
		body { margin: 0; overflow: hidden }
		div { position: absolute; inset: 0; opacity: 0.5; background: linear-gradient(45deg, tan, olive); will-change: transform; animation: grow 3s linear infinite alternate }
		@keyframes grow { to { transform: scale(1.2) } }
	</style>${'<div></div>'.repeat(12)}`);
	await page.waitForTimeout(600);
	let best = Infinity;
	for (let k = 0; k < 3; k++) {
		const ms = await page.evaluate(
			() =>
				new Promise((done) => {
					let frames = 0;
					const start = performance.now();
					const tick = (now) => (++frames, now - start < 2000 ? requestAnimationFrame(tick) : done((now - start) / frames));
					requestAnimationFrame(tick);
				})
		);
		best = Math.min(best, ms);
	}
	await ctx.close();
	return best;
}

const browser = await launch();
const before = await machine(browser);
let atEnd = before;
let failures = 0;
const say = (ok, ...cells) => {
	if (!ok) failures++;
	console.log([...cells, ok ? 'ok' : 'FAIL'].join('\t'));
};
console.log(['screen', 'plate', 'slowest moment', 'median ms', 'p90 ms', 'longest ms', 'why', 'result'].join('\t'));
try {
	for (const [width, height] of SCREENS) {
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
			const limit = width < 600 ? PHONE : (OWN_LIMITS[id] ?? DESKTOP);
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

	if (sketchbook) {
		console.log('thread, drag\tnot in the sketchbook');
	} else {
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
	}
	await ctx.close();
	atEnd = await machine(browser);
} finally {
	await browser.close();
}
console.log(`machine\t${before.toFixed(0)} ms a frame to mix twelve full screens before, ${atEnd.toFixed(0)} after`);
console.log(`failures\t${failures}`);
process.exit(failures || process.exitCode ? 1 : 0);
