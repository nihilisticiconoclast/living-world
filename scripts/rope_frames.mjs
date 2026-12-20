#!/usr/bin/env node
/**
 * P2-18: frame timing and regression checks for the Act II rope plate draw-in.
 *
 * For viewports 1920 × 1080, 1440 × 900 and 375 × 812: load the page, scroll `.rope` into view,
 * wait for `.rope.is-drawn` to be set (the draw-in trigger), and record every
 * `requestAnimationFrame` interval for 3.4 s. Grain: one row per viewport.
 *
 * Also checks:
 *   - Draw-in duration: via Replay at 1440 × 900, verifies visual/style progress continues for
 *     at least 2.5 s (catches a removed or truncated animation).
 *   - Retina backing size: at 1440 × 900 with deviceScaleFactor 2, asserts any `<canvas>` in
 *     `.rope` has backing dimensions matching CSS size × devicePixelRatio.
 *   - Interaction: dispatches `pointerover` on tree 446's plot dot and checks `.rope-caption`
 *     reads `Tree 446:`, then clicks "The giants" and checks `aria-pressed="true"`.
 *
 * Exits 1 if desktop median > 20 ms or p90 > 34 ms (at 1920 × 1080 or 1440 × 900), if the
 * observed draw-in lasts < 2.5 s, if a canvas is blurry on retina, or if interaction fails.
 *
 *   npm run build && npm run preview
 *   node scripts/rope_frames.mjs [url] [cuddly-lamp assets dir]
 *
 * Same Playwright arrangement as scripts/perf_longtasks.mjs (installed into the OS temp
 * directory if it isn't importable; set CHROME to use a system Chrome).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT_VERSION = '1.66.0';
const TRIGGER_SELECTOR = '.rope.is-drawn';
const VIEWPORTS = [
	[1920, 1080, true],
	[1440, 900, true],
	[375, 812, false]
];
const RECORD_MS = 3400;
const MEDIAN_LIMIT_MS = 20;
const P90_LIMIT_MS = 34;
const MIN_DURATION_MS = 2500;

async function loadPlaywright() {
	try {
		return await import('playwright');
	} catch {
		const dir = join(tmpdir(), `heartwood-playwright-${PLAYWRIGHT_VERSION}`);
		const entry = join(dir, 'node_modules', 'playwright', 'index.mjs');
		if (!existsSync(entry)) {
			const cmd = [
				'install',
				'--no-save',
				'--no-audit',
				'--no-fund',
				'--prefix',
				dir,
				`playwright@${PLAYWRIGHT_VERSION}`
			];
			console.error(`$ npm ${cmd.join(' ')}`);
			execFileSync('npm', cmd, { stdio: ['ignore', 'ignore', 'inherit'] });
		}
		return await import(pathToFileURL(entry).href);
	}
}

function stats(intervals) {
	const sorted = [...intervals].sort((a, b) => a - b);
	const n = sorted.length;
	if (n === 0) return { count: 0, median: Infinity, p90: Infinity, max: Infinity };
	const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
	const p90 = sorted[Math.min(n - 1, Math.ceil(0.9 * n) - 1)];
	const max = sorted[n - 1];
	return { count: n, median, p90, max };
}

async function attachHouseRoute(page, house) {
	if (!house) return;
	await page.route('**/cdn.jsdelivr.net/**', (route) => {
		const file = route.request().url().split('/').pop();
		const type = file.endsWith('.css') ? 'text/css' : 'application/javascript';
		return route.fulfill({ body: readFileSync(join(house, file)), contentType: type });
	});
}

async function measureViewport(browser, url, house, w, h) {
	const ctx = await browser.newContext({ viewport: { width: w, height: h } });
	const page = await ctx.newPage();
	await attachHouseRoute(page, house);
	await page.goto(url, { waitUntil: 'load' });
	await page.waitForTimeout(800);

	// Watch for `.rope.is-drawn` before scrolling so frame timing starts on the exact draw-in frame.
	const intervals = await page.evaluate(
		({ triggerSel, recordMs }) =>
			new Promise((resolve, reject) => {
				const rope = document.querySelector('.rope');
				if (!rope) return reject(new Error('No .rope element found'));

				let started = false;
				const timeout = setTimeout(
					() => reject(new Error(`Timed out waiting for ${triggerSel}`)),
					15000
				);

				const beginRecording = () => {
					if (started) return;
					started = true;
					clearTimeout(timeout);
					const dts = [];
					const t0 = performance.now();
					let prev = t0;
					const tick = (now) => {
						dts.push(now - prev);
						prev = now;
						if (now - t0 < recordMs) {
							requestAnimationFrame(tick);
						} else {
							resolve(dts);
						}
					};
					requestAnimationFrame(tick);
				};

				const observer = new MutationObserver(() => {
					if (document.querySelector(triggerSel)) {
						observer.disconnect();
						beginRecording();
					}
				});
				observer.observe(rope, { attributes: true, attributeFilter: ['class'] });

				rope.scrollIntoView({ block: 'start' });
				if (document.querySelector(triggerSel)) {
					observer.disconnect();
					beginRecording();
				}
			}),
		{ triggerSel: TRIGGER_SELECTOR, recordMs: RECORD_MS }
	);

	return { ctx, page, intervals };
}

/**
 * Clicks Replay on an already-loaded desktop page and samples the visual/style state every 100 ms
 * for 4.2 s to verify the draw-in animation actually runs for at least 2.5 s.
 */
async function measureDuration(page) {
	const replayBtn = page.locator('.rope').getByRole('button', { name: 'Replay' });
	await replayBtn.waitFor({ state: 'visible', timeout: 10000 });

	// Set up an observer for the re-triggered `.rope.is-drawn`, then click Replay.
	const watchPromise = page.evaluate(
		({ triggerSel }) =>
			new Promise((resolve, reject) => {
				const rope = document.querySelector('.rope');
				if (!rope) return reject(new Error('No .rope element found'));

				let sawUndrawn = !document.querySelector(triggerSel);
				const timeout = setTimeout(
					() => reject(new Error(`Timed out waiting for Replay to restart ${triggerSel}`)),
					10000
				);

				const sampleState = () => {
					const canvas = rope.querySelector('canvas');
					if (canvas && canvas.width > 0 && canvas.height > 0) {
						const probe = document.createElement('canvas');
						probe.width = 64;
						probe.height = 36;
						const pctx = probe.getContext('2d', { willReadFrequently: true });
						pctx.drawImage(canvas, 0, 0, 64, 36);
						return { kind: 'canvas', bytes: pctx.getImageData(0, 0, 64, 36).data };
					}
					const strands = Array.from(rope.querySelectorAll('.strand'));
					const picks = [];
					const step = Math.max(1, Math.floor(strands.length / 16));
					for (let i = 0; i < strands.length; i += step) {
						picks.push(getComputedStyle(strands[i]).strokeDashoffset);
					}
					if (strands.length) {
						picks.push(getComputedStyle(strands[strands.length - 1]).strokeDashoffset);
					}
					const clips = Array.from(rope.querySelectorAll('clipPath *, mask *')).map((el) => {
						const cs = getComputedStyle(el);
						return `${el.getAttribute('width') ?? ''}:${el.getAttribute('height') ?? ''}:${el.getAttribute('d') ?? ''}:${cs.transform}`;
					});
					return { kind: 'svg', sig: `${picks.join('|')}#${clips.join('|')}` };
				};

				const diffSample = (a, b) => {
					if (!a || !b || a.kind !== b.kind) return true;
					if (a.kind === 'canvas') {
						for (let i = 0; i < a.bytes.length; i++) {
							if (Math.abs(a.bytes[i] - b.bytes[i]) > 2) return true;
						}
						return false;
					}
					return a.sig !== b.sig;
				};

				const startSampling = () => {
					clearTimeout(timeout);
					const t0 = performance.now();
					let prev = sampleState();
					let lastChangeMs = 0;
					let changes = 0;
					const iv = setInterval(() => {
						const elapsed = performance.now() - t0;
						const cur = sampleState();
						if (diffSample(prev, cur)) {
							lastChangeMs = elapsed;
							changes++;
							prev = cur;
						}
						if (elapsed >= 4200) {
							clearInterval(iv);
							resolve({ durationMs: changes >= 2 ? lastChangeMs : 0, changes, kind: cur.kind });
						}
					}, 100);
				};

				const obs = new MutationObserver(() => {
					const has = Boolean(document.querySelector(triggerSel));
					if (!has) {
						sawUndrawn = true;
					} else if (sawUndrawn && has) {
						obs.disconnect();
						startSampling();
					}
				});
				obs.observe(rope, { attributes: true, attributeFilter: ['class'] });
			}),
		{ triggerSel: TRIGGER_SELECTOR }
	);

	await replayBtn.click();
	return await watchPromise;
}

async function checkRetina(browser, url, house) {
	const ctx = await browser.newContext({
		viewport: { width: 1440, height: 900 },
		deviceScaleFactor: 2
	});
	const page = await ctx.newPage();
	await attachHouseRoute(page, house);
	await page.goto(url, { waitUntil: 'load' });
	await page.waitForTimeout(800);
	await page.evaluate(() => document.querySelector('.rope').scrollIntoView({ block: 'start' }));
	await page.waitForSelector(TRIGGER_SELECTOR, { timeout: 15000 });
	await page.waitForTimeout(200);

	const info = await page.evaluate(() => {
		const dpr = window.devicePixelRatio;
		const canvas = document.querySelector('.rope canvas');
		if (!canvas) return { hasCanvas: false, dpr };
		const rect = canvas.getBoundingClientRect();
		return {
			hasCanvas: true,
			dpr,
			cssW: rect.width,
			cssH: rect.height,
			backingW: canvas.width,
			backingH: canvas.height,
			expectedW: Math.round(rect.width * dpr),
			expectedH: Math.round(rect.height * dpr)
		};
	});
	await ctx.close();
	return info;
}

async function checkInteraction(page) {
	const dot = page.locator('.rope .plot-dots [data-id="446"]');
	await dot.waitFor({ state: 'attached', timeout: 10000 });
	await dot.dispatchEvent('pointerover');
	await page.waitForTimeout(100);
	const caption = ((await page.locator('.rope .rope-caption').textContent()) ?? '')
		.replace(/\s+/g, ' ')
		.trim();
	const hoverOk = caption.includes('Tree 446:');

	const giantsBtn = page.locator('.rope').getByRole('button', { name: 'The giants' });
	await giantsBtn.click();
	await page.waitForTimeout(100);
	const pressed = await giantsBtn.getAttribute('aria-pressed');
	const buttonOk = pressed === 'true';

	return { hoverOk, caption, buttonOk, pressed };
}

async function main() {
	const url = process.argv[2] ?? 'http://localhost:4173/heartwood/';
	const house = process.argv[3];
	const { chromium } = await loadPlaywright();
	const browser = await chromium.launch(
		process.env.CHROME ? { executablePath: process.env.CHROME } : {}
	);
	let failures = 0;

	console.log(['viewport', 'frames', 'medianMs', 'p90Ms', 'maxMs', 'result'].join('\t'));

	try {
		let desktopPageCtx = null;
		for (const [w, h, isDesktop] of VIEWPORTS) {
			const { ctx, page, intervals } = await measureViewport(browser, url, house, w, h);
			const s = stats(intervals);
			const problems = [];
			if (isDesktop && s.median > MEDIAN_LIMIT_MS) {
				problems.push(`median>${MEDIAN_LIMIT_MS}`);
			}
			if (isDesktop && s.p90 > P90_LIMIT_MS) {
				problems.push(`p90>${P90_LIMIT_MS}`);
			}
			if (problems.length) failures++;
			console.log(
				[
					`${w}x${h}`,
					s.count,
					s.median.toFixed(1),
					s.p90.toFixed(1),
					s.max.toFixed(1),
					problems.length ? `FAIL ${problems.join(' ')}` : 'ok'
				].join('\t')
			);
			if (w === 1440 && h === 900) {
				desktopPageCtx = { ctx, page };
			} else {
				await ctx.close();
			}
		}

		// Draw-in duration check via Replay at 1440 × 900.
		const dur = await measureDuration(desktopPageCtx.page);
		const durOk = dur.durationMs >= MIN_DURATION_MS;
		if (!durOk) failures++;
		console.log(
			`draw-in duration\t${dur.durationMs.toFixed(0)} ms (${dur.kind}, ${dur.changes} changes)\t${
				durOk ? 'ok' : `FAIL (< ${MIN_DURATION_MS} ms)`
			}`
		);

		// Hover and button interaction check on 1440 × 900.
		const inter = await checkInteraction(desktopPageCtx.page);
		if (!inter.hoverOk) failures++;
		if (!inter.buttonOk) failures++;
		console.log(
			`hover tree 446\t${inter.caption}\t${inter.hoverOk ? 'ok' : 'FAIL (expected "Tree 446:")'}`
		);
		console.log(
			`button The giants\taria-pressed=${inter.pressed}\t${inter.buttonOk ? 'ok' : 'FAIL'}`
		);
		await desktopPageCtx.ctx.close();

		// Retina backing size check at deviceScaleFactor: 2.
		const ret = await checkRetina(browser, url, house);
		if (ret.hasCanvas) {
			const wOk = Math.abs(ret.backingW - ret.expectedW) <= 2 && ret.backingW > 0;
			const hOk = Math.abs(ret.backingH - ret.expectedH) <= 2 && ret.backingH > 0;
			const dprOk = ret.dpr === 2;
			const retOk = wOk && hOk && dprOk;
			if (!retOk) failures++;
			console.log(
				`retina (${ret.dpr}x)\t${ret.backingW}x${ret.backingH} vs ${ret.expectedW}x${ret.expectedH}\t${
					retOk ? 'ok' : 'FAIL'
				}`
			);
		} else {
			console.log(`retina (${ret.dpr}x)\tsvg (no canvas)\tok`);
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
