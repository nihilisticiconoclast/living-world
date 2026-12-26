#!/usr/bin/env node
/**
 * Can every moment of every pinned plate be read? (P2-13, rewritten for P8-01.)
 *
 * At nine screen sizes, stops in the middle of each moment and checks that:
 *   - exactly one caption shows, and it is that moment's;
 *   - all of it is on the screen, and none of it lies over the picture;
 *   - the picture is on the screen, and at least 190 px tall;
 *   - no words lie over other words, or under a numbered marker (LW-23). Words on a panel of their own may cover
 *     what is painted behind them, as a map's title box does, but not the words on another panel.
 * And that the same plates are pinned at every size: one that had come unpinned would otherwise be passed over in silence.
 * Then, with reduced motion, that nothing is pinned and every caption is on the page to read or a button away.
 * Grain: one row per (screen, plate, moment). Exits 1 if any fails, or if there is no plate to check.
 *
 *   npm run build && npm run preview
 *   node scripts/check_moments.mjs [url] [cuddly-lamp assets dir]
 *
 * Works on the sketchbook too (a url ending in /lab/), for the sketches that are pinned.
 * Set BREAK_CSS to a style sheet to see it fail, e.g. BREAK_CSS='[data-caption]{margin-top:-9rem}', or
 * BREAK_CSS='.label{font-size:1.9rem!important}' for the last of them.
 */
import { goTo, launch, plates, sketchbook, visit } from './browser.mjs';

const SCREENS = [
	[375, 667],
	[375, 812],
	[390, 844],
	[768, 1024],
	[1024, 768],
	[1280, 585], // a small laptop, less its browser's bars
	[1280, 720],
	[1536, 730], // a bigger one, at 125%
	[1440, 900]
];
const LEAST_PICTURE = 190;

const look = ([track, i]) => {
	const t = document.querySelector(`[data-track="${track}"]`);
	const captions = [...t.querySelectorAll('[data-caption]')];
	const shown = captions.filter((c) => {
		const s = getComputedStyle(c);
		return s.visibility === 'visible' && Number(s.opacity) > 0.9;
	});
	const picture = t.querySelector('[data-picture]').getBoundingClientRect();
	const words = shown[0]?.getBoundingClientRect();
	const problems = [];
	if (shown.length !== 1) problems.push(`${shown.length} captions show`);
	else if (shown[0] !== captions[i]) problems.push('the wrong caption shows');
	if (words && (words.top < 0 || words.bottom > innerHeight + 1)) problems.push('caption off the screen');
	if (words && words.top < picture.bottom - 1 && words.bottom > picture.top + 1) problems.push('caption over the picture');
	if (picture.top < -1 || picture.bottom > innerHeight + 1) problems.push('picture off the screen');
	return { picture: picture.height, top: words?.top ?? NaN, bottom: words?.bottom ?? NaN, height: innerHeight, problems };
};

/** Runs in the page: words that lie over other words, or under a marker. */
const clashes = (track) => {
	const root = document.querySelector(`[data-track="${track}"]`);
	const solid = (colour) => {
		const n = colour.match(/[\d.]+/g) ?? [];
		return n.length === 3 || Number(n[3]) > 0.8;
	};
	/** A panel is a tag, a card or a title box. Anything bigger than a quarter of the screen is the picture itself. */
	const small = (el) => {
		const r = el.getBoundingClientRect();
		return r.width * r.height < (innerWidth * innerHeight) / 4;
	};
	/** Whether something can be seen, the nearest panel it is written on, and the frame that cuts it off. */
	const about = (el) => {
		let panel = null;
		const frame = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
		if (getComputedStyle(el).visibility !== 'visible') return null;
		for (let e = el; e && e !== root; e = e.parentElement) {
			const s = getComputedStyle(e);
			if (Number(s.opacity) < 0.35 || (s.clipPath !== 'none' && e.clientWidth <= 1)) return null;
			if (!panel && solid(s.backgroundColor) && small(e)) panel = e;
			if (s.overflow !== 'visible') {
				const r = e.getBoundingClientRect();
				Object.assign(frame, { x0: Math.max(frame.x0, r.left), y0: Math.max(frame.y0, r.top), x1: Math.min(frame.x1, r.right), y1: Math.min(frame.y1, r.bottom) });
			}
		}
		return { panel, frame };
	};
	const seen = [];
	const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let n = walk.nextNode(); n; n = walk.nextNode()) {
		const words = n.textContent.replace(/\s+/g, ' ').trim();
		const found = words && about(n.parentElement);
		if (!found) continue;
		const range = document.createRange();
		range.selectNodeContents(n);
		const block = n.parentElement.closest('button, .label, text, p, h1, h2, li') ?? n.parentElement;
		for (const r of range.getClientRects()) {
			// Letters fill about the middle two thirds of their line.
			const slack = r.height * 0.18;
			const { panel, frame } = found;
			const box = { x0: Math.max(r.left, frame.x0), x1: Math.min(r.right, frame.x1), y0: Math.max(r.top + slack, frame.y0), y1: Math.min(r.bottom - slack, frame.y1) };
			if (box.x1 - box.x0 > 1 && box.y1 - box.y0 > 1) seen.push({ words, block, panel, ...box });
		}
	}
	for (const s of root.querySelectorAll('.station')) {
		if (!about(s)) continue;
		const r = s.getBoundingClientRect();
		seen.push({ words: `marker ${s.textContent}`, block: s, panel: null, marker: true, x0: r.left, x1: r.right, y0: r.top, y1: r.bottom });
	}
	const out = new Set();
	seen.forEach((p, i) => {
		for (const q of seen.slice(i + 1)) {
			if (p.block === q.block) continue;
			// Two labels, each on a panel of its own: one hides the other. A panel over bare words is meant.
			const rivals = p.panel && q.panel && !p.panel.contains(q.panel) && !q.panel.contains(p.panel);
			if (p.panel !== q.panel && !rivals && !p.marker && !q.marker) continue;
			const w = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
			const h = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
			if (w > 1.5 && h > 1.5) out.add(`"${p.words.slice(0, 24)}" lies over "${q.words.slice(0, 24)}"`);
		}
	});
	return [...out];
};

const browser = await launch();
let failures = 0;
console.log(['screen', 'plate', 'moment', 'picture px', 'caption top', 'caption bottom', 'result'].join('\t'));
try {
	const pinned = new Map();
	for (const [width, height] of SCREENS) {
		const { ctx, page } = await visit(browser, { width, height });
		if (process.env.BREAK_CSS) await page.addStyleTag({ content: process.env.BREAK_CSS });
		const found = await plates(page);
		pinned.set(`${width}x${height}`, found.map((p) => p.id));
		for (const { id, moments } of found) {
			await goTo(page, id, -1);
			await page.waitForTimeout(500);
			for (let i = 0; i < moments; i++) {
				await goTo(page, id, i);
				await page.waitForTimeout(750);
				const m = await page.evaluate(look, [id, i]);
				if (m.picture < LEAST_PICTURE) m.problems.push(`picture under ${LEAST_PICTURE} px`);
				await page.waitForTimeout(900); // the labels come in after the picture has moved
				m.problems.push(...(await page.evaluate(clashes, id)));
				if (m.problems.length) failures++;
				console.log(
					[`${width}x${height}`, id, i + 1, m.picture.toFixed(0), m.top.toFixed(0), m.bottom.toFixed(0), m.problems.length ? `FAIL ${m.problems.join(', ')}` : 'ok'].join('\t')
				);
			}
		}
		await ctx.close();
	}
	const all = new Set([...pinned.values()].flat());
	for (const [screen, ids] of pinned) {
		const missing = [...all].filter((id) => !ids.includes(id));
		if (missing.length) failures++;
		console.log(`${screen}\t${ids.length} of ${all.size} plates pinned\t${missing.length ? `FAIL not checked here: ${missing.join(', ')}` : 'ok'}`);
	}

	for (const [width, height] of [[375, 812], [1440, 900]]) {
		const { ctx, page } = await visit(browser, { width, height, reduced: true });
		if (sketchbook) await plates(page, { orNone: true }); // goes down the page, so every sketch has loaded
		const r = await page.evaluate(() => ({
			pinned: document.querySelectorAll('[data-track]').length,
			moments: document.querySelectorAll('.moment .words').length,
			pictures: document.querySelectorAll('.moment .picture').length,
			tabs: document.querySelectorAll('.plate .tab').length
		}));
		const ok = r.pinned === 0 && r.moments > 0 && r.moments === r.pictures && (sketchbook || r.tabs > 0);
		if (!ok) failures++;
		console.log(
			`${width}x${height}\treduced motion\t${r.pinned} pinned, ${r.moments} moments each with a picture, ${r.tabs} stories on buttons\t${ok ? 'ok' : 'FAIL'}`
		);
		await ctx.close();
	}
} finally {
	await browser.close();
}
console.log(`failures\t${failures}`);
process.exit(failures || process.exitCode ? 1 : 0);
