#!/usr/bin/env node
/**
 * P2-19: does The same hug say what its records say, at every width, under a finger, while it grows?
 *
 *   words    22 widths, each with normal and 13% wider lettering: no label off the page or on top of
 *            another, title and intro clear of every leaf, no sideways scroll, no label under 11 px
 *   ink      ring leaves standing clear of all others: the painted centre, read back from the canvas
 *            and turned into metres, is within 0.2 m of the recorded height
 *   taps     120 seeded taps at each of 3 widths: the card names the tapped tree's height and country,
 *            and the label stays on the page
 *   stories  the Wytham button follows its four trees with four separate labels
 *   frames   frame times while the tree grows, unthrottled: median, 90th percentile, longest. On a desktop
 *            screen the rope starts building meanwhile; "alone" keeps it out of range with blank space.
 *            Fails if the median is over 34 ms
 * Grain: one line per check and width. Exits 1 on any failure.
 *
 *   npm run build && npm run preview
 *   node scripts/check_hug.mjs [url] [cuddly-lamp assets dir]
 *
 * Playwright as in scripts/check_mobile_steps.mjs (set CHROME to use a system Chrome). On a machine
 * that can't reach Google Fonts, set FONTS to a node_modules folder holding @fontsource-variable/fraunces,
 * @fontsource-variable/public-sans and @fontsource/ibm-plex-mono, so lettering has its real width.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT_VERSION = '1.66.0';
const WIDTHS = [320, 340, 360, 375, 390, 430, 520, 639, 640, 680, 720, 768, 820, 960, 1079, 1080, 1200, 1280, 1366, 1440, 1760, 1920];
const TAP_WIDTHS = [375, 768, 1440];
const TAPS = 120;
const url = process.argv[2] ?? 'http://localhost:4173/heartwood/';
const house = process.argv[3];
const fonts = process.env.FONTS;

const read = (name) => JSON.parse(readFileSync(`static/data/same_hug_${name}.json`, 'utf8'));
const records = read('trees');
const sheets = { narrow: read('narrow'), mid: read('mid'), wide: read('wide') };
const sheetFor = (w) => (w < 640 ? 'narrow' : w < 1080 ? 'mid' : 'wide');
const spots = Object.fromEntries(
	Object.entries(sheets).map(([k, s]) => [k, records.trees.map((t, i) => [s.lx[i] / 10, s.ground - (t[0] / 10) * s.px])])
);
const metres = (dm) => (dm / 10).toLocaleString('en-GB', { maximumFractionDigits: 1 });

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

const FACES = [
	['Fraunces', 'normal', '100 900', '@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2'],
	['Public Sans', 'normal', '100 900', '@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2'],
	['IBM Plex Mono', 'normal', '400', '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'],
	['IBM Plex Mono', 'normal', '600', '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2']
];

async function open(browser, width, { still = true, dpr = 1 } = {}) {
	const ctx = await browser.newContext({
		viewport: { width, height: 900 },
		deviceScaleFactor: dpr,
		reducedMotion: still ? 'reduce' : 'no-preference'
	});
	const page = await ctx.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	if (house) {
		await page.route('**/cdn.jsdelivr.net/**', (route) => {
			const file = route.request().url().split('/').pop();
			return route.fulfill({ body: readFileSync(join(house, file)), contentType: file.endsWith('.css') ? 'text/css' : 'application/javascript' });
		});
	}
	if (fonts) {
		await page.route('**/fonts.googleapis.com/**', (route) =>
			route.fulfill({
				contentType: 'text/css',
				body: FACES.map(([f, s, w], i) => `@font-face{font-family:'${f}';font-style:${s};font-weight:${w};src:url(https://fonts.gstatic.com/${i}.woff2) format('woff2')}`).join('')
			})
		);
		await page.route('**/fonts.gstatic.com/**', (route) =>
			route.fulfill({ body: readFileSync(join(fonts, FACES[parseInt(route.request().url().split('/').pop(), 10)][3])), contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' } })
		);
	}
	await page.goto(url, { waitUntil: 'load' });
	return { ctx, page, errors };
}

async function reach(page) {
	await page.evaluate(() => document.querySelector('.hug-stage').scrollIntoView({ block: 'start' }));
	await page.waitForSelector('.hug-ink.is-shown', { timeout: 30000 });
	await page.evaluate(() => document.fonts.ready);
	await page.waitForTimeout(500);
}

/** Runs in the page: everything written on the plate, as boxes relative to the picture. */
function boxes(wider) {
	if (wider) {
		const s = document.createElement('style');
		s.textContent = '.hug-ink text{letter-spacing:.075em}.hug-lede{letter-spacing:.06em}';
		document.head.append(s);
	}
	const st = document.querySelector('.hug-stage').getBoundingClientRect();
	const rel = (r) => [r.left - st.left, r.top - st.top, r.right - st.left, r.bottom - st.top];
	const out = [];
	for (const [name, sel] of [
		['title', '.hug-head h2'],
		['intro', '.hug-lede']
	]) {
		const g = document.createRange();
		g.selectNodeContents(document.querySelector(sel));
		for (const r of g.getClientRects()) out.push({ name, box: rel(r) });
	}
	for (const e of document.querySelectorAll('.hug-ink text')) {
		out.push({ name: e.textContent.trim().replace(/\s+/g, ' '), box: rel(e.getBoundingClientRect()), size: parseFloat(getComputedStyle(e).fontSize) * e.getCTM().a });
	}
	return { out, width: st.width, left: st.left, view: document.documentElement.clientWidth, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}

function judgeWords(r, name) {
	const bad = [];
	if (r.sideways > 0) bad.push(`sideways scroll ${r.sideways}px`);
	const heads = (n) => n === 'title' || n === 'intro';
	for (const { name: n, box } of r.out) if (box[0] + r.left < -0.5 || box[2] + r.left > r.view + 0.5) bad.push(`off the page: ${n}`);
	for (let i = 0; i < r.out.length; i++) {
		for (let j = i + 1; j < r.out.length; j++) {
			const [a, b] = [r.out[i], r.out[j]];
			if (heads(a.name) && heads(b.name)) continue;
			const [w, h] = [Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]), Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1])];
			if (w > 1 && h > 0.3 * Math.min(a.box[3] - a.box[1], b.box[3] - b.box[1])) bad.push(`overlap: ${a.name} × ${b.name}`);
		}
	}
	const k = r.width / sheets[name].W;
	for (const { name: n, box } of r.out.filter((o) => heads(o.name))) {
		const trim = (box[3] - box[1]) * 0.12;
		const hit = spots[name].filter(([x, y]) => x * k > box[0] - 5 * k && x * k < box[2] + 5 * k && y * k > box[1] + trim - 5 * k && y * k < box[3] - trim + 5 * k).length;
		if (hit) bad.push(`${n} covers ${hit} leaves`);
	}
	return bad;
}

async function main() {
	const { chromium } = await loadPlaywright();
	const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
	let failures = 0;
	const report = (what, ok, detail) => {
		if (!ok) failures++;
		console.log(`${ok ? 'ok  ' : 'FAIL'}\t${what}\t${detail}`);
	};
	try {
		for (const w of WIDTHS) {
			const { ctx, page, errors } = await open(browser, w);
			await reach(page);
			const plain = await page.evaluate(boxes, false);
			const wide = await page.evaluate(boxes, true);
			const name = sheetFor(plain.width);
			const small = Math.min(...plain.out.filter((o) => o.size).map((o) => o.size));
			const bad = [...judgeWords(plain, name), ...judgeWords(wide, name).map((b) => `(wider) ${b}`), ...errors];
			if (small < 11) bad.push(`smallest label ${small.toFixed(1)}px`);
			report(`words ${w}`, !bad.length, bad.length ? bad.join('; ') : `${name}, smallest label ${small.toFixed(1)}px`);
			await ctx.close();
		}

		for (const w of TAP_WIDTHS) {
			const name = sheetFor(w);
			const { ctx, page } = await open(browser, w, { dpr: 3 });
			await reach(page);
			const s = sheets[name];

			// ink: rings that stand clear of every other leaf
			const gap = { wide: 22, mid: 16, narrow: 12 }[name];
			const rings = records.trees
				.map((t, i) => i)
				.filter((i) => records.trees[i][3] === 0 && spots[name].every(([x, y], j) => j === i || Math.hypot(x - spots[name][i][0], y - spots[name][i][1]) > gap));
			const errs = await page.evaluate(
				([list, W, half]) => {
					const cv = document.querySelector('.hug-leaves');
					const k = cv.width / W;
					const c = cv.getContext('2d');
					return list.map(([x, y]) => {
						const r = Math.floor(half * k);
						const [x0, y0] = [Math.max(0, Math.floor(x * k) - r), Math.max(0, Math.floor(y * k) - r)];
						const size = 2 * r + 1;
						const { data } = c.getImageData(x0, y0, size, size);
						const rows = [];
						for (let q = 0; q < size * size; q++) if (data[q * 4 + 3] > 128) rows.push(Math.floor(q / size));
						// The stalk is a pixel or two; the ring's own top and bottom set its middle.
						return rows.length < 8 ? null : (y0 + (Math.min(...rows) + Math.max(...rows) + 1) / 2) / k - y;
					});
				},
				[rings.map((i) => spots[name][i]), s.W, gap * 0.4]
			);
			const off = errs.map((e) => (e === null ? Infinity : Math.abs(e) / s.px));
			report(`ink ${w}`, rings.length >= 5 && Math.max(...off) < 0.2, `${rings.length} clear leaves, worst ${Math.max(...off).toFixed(2)} m from the record`);

			// taps
			let seed = 19;
			const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
			let [wrong, astray] = [0, 0];
			for (let n = 0; n < TAPS; n++) {
				const i = Math.floor(next() * records.trees.length);
				const t = records.trees[i];
				const got = await page.evaluate(
					([x, y, W]) => {
						const st = document.querySelector('.hug-stage');
						const b = st.getBoundingClientRect();
						const k = b.width / W;
						st.dispatchEvent(new MouseEvent('click', { clientX: b.left + x * k, clientY: b.top + y * k, bubbles: true }));
						return new Promise((done) =>
							requestAnimationFrame(() => {
								const card = document.querySelector('.hug-story').textContent.replace(/\s+/g, ' ');
								const labels = [...document.querySelectorAll('.hug-ink .bead ~ text')].map((e) => e.getBoundingClientRect());
								done({ card, out: labels.some((r) => r.left < 0 || r.right > document.documentElement.clientWidth || r.top < b.top - 1) });
							})
						);
					},
					[...spots[name][i], s.W]
				);
				if (!got.card.includes(`${metres(t[0])} m tall`) || !got.card.includes(records.countries[t[5]])) wrong++;
				if (got.out) astray++;
			}
			// Two leaves can share a spot to within a pixel, so a few taps land on a neighbour.
			report(`taps ${w}`, wrong <= TAPS * 0.02 && !astray, `${TAPS - wrong}/${TAPS} cards match the tapped record, ${astray} labels off the page`);

			// stories
			await page.click('.hug-buttons button:nth-child(2)');
			await page.waitForTimeout(100);
			const four = await page.evaluate(() => ({
				beads: document.querySelectorAll('.hug-ink .bead').length,
				labels: [...document.querySelectorAll('.hug-ink .bead ~ text')].map((e) => [e.textContent.trim(), e.getBoundingClientRect().top, e.getBoundingClientRect().bottom, e.getBoundingClientRect().right])
			}));
			const tops = [...four.labels].sort((a, b) => a[1] - b[1]);
			const clash = tops.some((l, i) => i && tops[i - 1][2] - l[1] > 0.3 * (l[2] - l[1]));
			report(`stories ${w}`, four.beads === 4 && four.labels.length === 4 && !clash && four.labels.every((l) => l[3] <= w), four.labels.map((l) => l[0]).join(', '));
			await ctx.close();
		}

		for (const [w, alone] of [
			[375, false],
			[1440, false],
			[1440, true]
		]) {
			const { ctx, page } = await open(browser, w, { still: false, dpr: w < 640 ? 3 : 1 });
			await page.waitForTimeout(2500); // the page's own start-up is not this plate's
			await page.evaluate((alone) => {
				if (alone) {
					const gap = document.createElement('div');
					gap.style.height = '5000px';
					document.querySelector('.hug').after(gap);
				}
				window.__f = [];
				const tick = (t) => {
					window.__f.push(t);
					requestAnimationFrame(tick);
				};
				document.querySelector('.hug-stage').scrollIntoView({ block: 'start' });
				requestAnimationFrame(tick);
			}, alone);
			await page.waitForSelector('.hug-ink.is-shown', { timeout: 30000 });
			await page.waitForTimeout(900); // labels appear at 72% of the growth: see it out
			const gaps = await page.evaluate(() => window.__f.slice(1).map((t, i) => [t - window.__f[i], window.__f[i] - window.__f[0]]));
			const d = gaps.map(([ms]) => ms).sort((a, b) => a - b);
			const [longest, when] = gaps.reduce((a, b) => (b[0] > a[0] ? b : a));
			const [mid, p90] = [d[Math.floor(d.length / 2)], d[Math.floor(d.length * 0.9)]];
			report(
				`frames ${w}${alone ? ' alone' : ''}`,
				mid <= 34,
				`${d.length} frames, median ${mid.toFixed(1)} ms, p90 ${p90.toFixed(1)} ms, longest ${longest.toFixed(0)} ms at ${(when / 1000).toFixed(1)} s`
			);
			await ctx.close();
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
