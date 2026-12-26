/**
 * What the browser checks share: finding Playwright, opening the page, and finding the plates on it.
 *
 * Playwright isn't a project dependency. If it can't be imported, a pinned copy is installed once into the
 * OS temp directory, so package.json is untouched. Set CHROME to use a system Chrome instead of Playwright's.
 *
 * A pinned plate is any [data-track]. Inside it, [data-held] is what stays put while the reader scrolls,
 * [data-picture] is the picture, and each [data-caption] is one moment's words.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT_VERSION = '1.66.0';

/** The page to check, and optionally a folder to serve the cuddly-lamp house style from instead of jsDelivr. */
export const url = process.argv[2] ?? 'http://localhost:4173/heartwood/';
export const house = process.argv[3];
/** The sketchbook holds whatever is being tried out. Only the front page is held to having its own plates. */
export const sketchbook = /\/lab\/?$/.test(new URL(url).pathname);

async function playwright() {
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

export async function launch() {
	const { chromium } = await playwright();
	return chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
}

/** Opens the page in its own window and lets it settle. Under 600 px wide, it is a phone. `bytes` is told each download's size. */
export async function visit(browser, { width, height, dpr = 1, reduced = false, throttle = 1, init, settle = 1500, bytes }) {
	const phone = width < 600;
	const ctx = await browser.newContext({
		viewport: { width, height },
		deviceScaleFactor: dpr,
		reducedMotion: reduced ? 'reduce' : 'no-preference',
		hasTouch: phone,
		isMobile: phone
	});
	const page = await ctx.newPage();
	page.on('pageerror', (e) => {
		console.log(`FAIL\tthe page threw: ${e}`);
		process.exitCode = 1;
	});
	if (house) {
		await page.route('**/cdn.jsdelivr.net/**', (route) => {
			const file = route.request().url().split('/').pop();
			const contentType = file.endsWith('.css') ? 'text/css' : 'application/javascript';
			return route.fulfill({ body: readFileSync(join(house, file)), contentType });
		});
	}
	if (init) await page.addInitScript(init);
	if (throttle > 1 || bytes) {
		const cdp = await ctx.newCDPSession(page);
		if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
		if (bytes) {
			await cdp.send('Network.enable');
			cdp.on('Network.loadingFinished', (e) => bytes(e.encodedDataLength));
		}
	}
	await page.goto(url, { waitUntil: 'load' });
	await page.evaluate(() => document.fonts.ready.then(() => null));
	await page.waitForTimeout(settle);
	return { ctx, page };
}

/** The names of the plates in the sketchbook, from the top of the page down. */
export const sketches = (page) =>
	page.evaluate(() => [...document.querySelectorAll('section[id]')].filter((s) => !s.parentElement.closest('section[id]')).map((s) => s.id));

/** The sketchbook fetches each plate as the reader reaches it, so go down the page once and wait for them all. */
async function wake(page) {
	const at = await page.evaluate(() => scrollY);
	for (const id of await sketches(page)) {
		await page.evaluate((name) => document.getElementById(name).scrollIntoView({ block: 'start', behavior: 'instant' }), id);
		await page.waitForTimeout(500);
	}
	await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), at);
}

/** The pinned plates in one part of the page, as it stands. */
export const pinned = (page, within = 'body') =>
	page.evaluate(
		(where) =>
			[...document.querySelector(where).querySelectorAll('[data-track]')].map((t) => ({
				id: t.dataset.track,
				moments: t.querySelectorAll('[data-caption]').length
			})),
		within
	);

/**
 * The pinned plates, from the top of the page down. Throws if there are none, because an empty check must not pass,
 * unless the caller has something else to check on such a page (the sketchbook at /lab/, say).
 */
export async function plates(page, { orNone = false } = {}) {
	if (sketchbook) await wake(page);
	const found = await pinned(page);
	if (!found.length && !orNone) throw new Error('no pinned plates ([data-track]) on this page');
	return found;
}

/** Jumps to the middle of one moment of a plate. Moment -1 is half a screen above it, with the plate still to come. */
export const goTo = (page, id, i) =>
	page.evaluate(
		([track, moment]) => {
			const t = document.querySelector(`[data-track="${track}"]`);
			const n = t.querySelectorAll('[data-caption]').length;
			const top = t.getBoundingClientRect().top + scrollY;
			const span = t.offsetHeight - t.querySelector('[data-held]').offsetHeight;
			scrollTo({ top: moment < 0 ? top - innerHeight / 2 : top + ((moment + 0.5) / n) * span, behavior: 'instant' });
		},
		[id, i]
	);

/** Waits until every picture a plate has asked for has arrived. */
export const painted = (page, id) =>
	page.waitForFunction(
		(track) => [...document.querySelectorAll(`[data-track="${track}"] img`)].every((im) => im.complete && im.naturalWidth > 0),
		id,
		{ timeout: 20_000 }
	);
