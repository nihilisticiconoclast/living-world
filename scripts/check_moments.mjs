#!/usr/bin/env node
/**
 * Can every moment of every pinned plate be read? (P2-13, rewritten for P8-01.)
 *
 * At six screen sizes, stops in the middle of each moment and checks that:
 *   - exactly one caption shows, and it is that moment's;
 *   - all of it is on the screen, and none of it lies over the picture;
 *   - the picture is on the screen, and at least 190 px tall.
 * Then, with reduced motion, that nothing is pinned and every caption is on the page to read or a button away.
 * Grain: one row per (screen, plate, moment). Exits 1 if any fails, or if there is no plate to check.
 *
 *   npm run build && npm run preview
 *   node scripts/check_moments.mjs [url] [cuddly-lamp assets dir]
 *
 * Set BREAK_CSS to a style sheet to see it fail, e.g. BREAK_CSS='[data-caption]{margin-top:-9rem}'.
 */
import { goTo, launch, plates, visit } from './browser.mjs';

const SCREENS = [
	[375, 667],
	[375, 812],
	[390, 844],
	[768, 1024],
	[1280, 720],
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

const browser = await launch();
let failures = 0;
console.log(['screen', 'plate', 'moment', 'picture px', 'caption top', 'caption bottom', 'result'].join('\t'));
try {
	for (const [width, height] of SCREENS) {
		const { ctx, page } = await visit(browser, { width, height });
		if (process.env.BREAK_CSS) await page.addStyleTag({ content: process.env.BREAK_CSS });
		for (const { id, moments } of await plates(page)) {
			await goTo(page, id, -1);
			await page.waitForTimeout(500);
			for (let i = 0; i < moments; i++) {
				await goTo(page, id, i);
				await page.waitForTimeout(750);
				const m = await page.evaluate(look, [id, i]);
				if (m.picture < LEAST_PICTURE) m.problems.push(`picture under ${LEAST_PICTURE} px`);
				if (m.problems.length) failures++;
				console.log(
					[`${width}x${height}`, id, i + 1, m.picture.toFixed(0), m.top.toFixed(0), m.bottom.toFixed(0), m.problems.length ? `FAIL ${m.problems.join(', ')}` : 'ok'].join('\t')
				);
			}
		}
		await ctx.close();
	}

	for (const [width, height] of [[375, 812], [1440, 900]]) {
		const { ctx, page } = await visit(browser, { width, height, reduced: true });
		const r = await page.evaluate(() => ({
			pinned: document.querySelectorAll('[data-track]').length,
			moments: document.querySelectorAll('.moment .words').length,
			pictures: document.querySelectorAll('.moment .picture').length,
			tabs: document.querySelectorAll('.plate .tab').length
		}));
		const ok = r.pinned === 0 && r.moments > 0 && r.moments === r.pictures && r.tabs > 0;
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
