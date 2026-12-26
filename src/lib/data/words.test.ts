import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { claim, num } from './claims';
import { about, count, portion, times } from './words';
import facts from './wytham_wood.json';
import opening from './opening_marks.json';
import pledge from './pledge_marks.json';
import { buildRope } from '../geo/rope';
import { EARTH_KM, distanceKm, radiusKm } from '../geo/sheets';

const need = (id: string): number => {
	const v = num(id);
	if (v === null) throw new Error(`${id} is not a verified claim`);
	return v;
};
const read = (path: string) => readFileSync(path, 'utf8');

describe('numbers in words', () => {
	it('says how many', () => {
		expect([0, 1, 7.2, 10, 11.4, 1200].map(count)).toEqual(['none', 'one', 'seven', 'ten', '11', '1,200']);
	});

	it('says how many times, and gives up on words when none fits', () => {
		expect([1.9, 2, 2.02, 2.1, 2.96, 3, 2.4, 9].map(times)).toEqual([
			'almost twice',
			'twice',
			'twice',
			'just over twice',
			'almost three times',
			'three times',
			'2.4 times',
			'9 times'
		]);
	});

	it('says roughly how many', () => {
		expect([1.96, 2.1, 2.4].map(about)).toEqual(['about two', 'about two', 'about 2.4']);
	});

	it('says half only for a half', () => {
		expect([50, 49, 49.4].map(portion)).toEqual(['half', '49% of', '49.4% of']);
	});
});

/** Facts the captions state in plain words, with no number to interpolate. Each fails if the data stops agreeing. */
describe('what the captions say without a number', () => {
	it('Act II, the rope: "half the wood each"', () => {
		expect(Math.abs(facts.giants_share_of_wood - 0.5)).toBeLessThan(0.01);
	});

	it('Act II, Europe: "one for every million", and the log ends up inside its target', () => {
		expect(String(claim('eu-trees-planted')?.value)).toBe('38 million of 3 billion');
		expect(pledge.planted.length).toBe(38);
		expect(pledge.planted.length + pledge.promised.length).toBe(3e9 / 1e6);
		expect(need('eu-sink-2030-projected')).toBeLessThan(need('eu-sink-2030-target'));
		expect(need('eu-sink-2030-target')).toBeLessThan(need('eu-sink-2010'));
	});

	it('Act II, Europe: "rose fivefold"', () => {
		expect(String(claim('europe-spruce-disturbance-fivefold')?.value)).toBe('5×');
	});

	it('Act III: "this was the better year"', () => {
		expect(need('tropical-primary-loss-change-2025')).toBeLessThan(0);
	});

	it('Act III: the hole, set down at home, takes in "the wood we just weighed"', () => {
		const wytham: [number, number] = [-1.34, 51.78]; // Wytham Woods, near Oxford
		const page = read('src/lib/components/acts/Act3Home.svelte');
		const home = page.match(/const HOME: LonLat = \[(-?[\d.]+), (-?[\d.]+)\]/)!.slice(1).map(Number) as [number, number];
		expect(distanceKm(home, wytham)).toBeLessThan(radiusKm(need('tropical-primary-loss-2025') * 10_000) - 20);
	});

	it('Act I: Menara is "taller than" the tower, and the ground-line dots are what trees and soil leave over', () => {
		expect(need('menara-height')).toBeGreaterThan(need('elizabeth-tower-height'));
		for (const forest of ['tropical', 'boreal'] as const) {
			const { trees, ground, soil } = opening.dots[forest];
			expect(trees.length).toBe(need(`${forest}-carbon-biomass-share`));
			expect(soil.length).toBe(need(`${forest}-carbon-soil-share`));
			expect(trees.length + ground.length + soil.length).toBe(100);
		}
	});
});

/** Measurements the plates were painted with. A repainted plate must bring its component along. */
describe('constants a component shares with its painting', () => {
	it('the Earth is the size the source gives', () => {
		expect(EARTH_KM).toBe(need('earth-mean-radius'));
	});

	it('every plate is painted on the page’s own paper', () => {
		const tokens = read('src/lib/styles/tokens.css');
		const token = (name: string) => tokens.match(new RegExp(`${name}: (#[0-9A-F]{6});`))?.[1];
		const paper = (file: string) => read(`pipeline/plates/${file}`).match(/^PAPER = "(#[0-9A-F]{6})"/m)?.[1];
		expect(paper('opening.py')).toBe(token('--paper-vellum'));
		expect(paper('rope.py')).toBe(token('--map-sea-buff'));
		const sea = read('pipeline/plates/relief.py').match(/^SEA, INK = \(0x(..), 0x(..), 0x(..)\)/m)!;
		expect(`#${sea.slice(1).join('')}`).toBe(token('--map-sea-buff'));
	});

	it('Act I: the painted tower and Menara are in proportion to their measured heights', () => {
		const painted = (opening.ground - opening.tower_top) / (opening.ground - opening.menara_top);
		expect(painted).toBeCloseTo(need('elizabeth-tower-height') / need('menara-height'), 3);
	});

	it('Act I: every ray falls at one angle, and stops above the ground', () => {
		expect(opening.rays.length).toBeGreaterThan(20);
		for (const [x0, y0, x, y] of opening.rays) {
			expect((x - x0) / (y - y0)).toBeCloseTo(0.46, 1);
			expect(y).toBeLessThan(opening.ground);
		}
	});

	it('Act I: every dot is on the painting, on its own side of the ground line', () => {
		for (const { trees, ground, soil } of Object.values(opening.dots)) {
			for (const [x, y] of [...trees, ...ground, ...soil]) {
				expect(x).toBeGreaterThanOrEqual(0);
				expect(x).toBeLessThanOrEqual(opening.size[0]);
				expect(y).toBeLessThanOrEqual(opening.size[1]);
			}
			expect(Math.max(...trees.map((p) => p[1]))).toBeLessThan(opening.ground);
			expect(Math.min(...soil.map((p) => p[1]))).toBeGreaterThan(opening.ground);
		}
	});

	it('Act II, Europe: the sheet and the box round the EU', () => {
		const code = read('src/lib/components/acts/PledgeMap.svelte');
		expect(code).toContain(`const SHEET = { width: ${pledge.width}, height: ${pledge.height} };`);
		const { x, y, width, height } = pledge.box;
		expect(code).toContain(`const BOX = { x: ${x}, y: ${y}, width: ${width}, height: ${height} };`);
	});

	it('Act II, the rope: where the two cut ends are', () => {
		const code = read('src/lib/components/acts/Rope.svelte');
		const { trees } = JSON.parse(read('static/data/wytham_trees.json'));
		for (const orientation of ['wide', 'tall'] as const) {
			const model = buildRope(trees, { orientation, threshold: need('wytham-large-tree-diameter') });
			const line = code.match(new RegExp(`${orientation}: \\{ width: (\\d+), height: (\\d+), grow: .*?, giants: \\[(\\d+), (\\d+)\\], rest: \\[(\\d+), (\\d+)\\], rx: (\\d+), ry: (\\d+) \\}`));
			expect(line, orientation).not.toBeNull();
			const [width, height, gx, gy, rx0, ry0, rx, ry] = line!.slice(1).map(Number);
			const [giants, rest] = model.faces;
			expect([width, height]).toEqual([model.width, model.height]);
			for (const [typed, laid] of [[gx, giants.cx], [gy, giants.cy], [rx0, rest.cx], [ry0, rest.cy], [rx, giants.rx], [ry, giants.ry]])
				expect(Math.abs(typed - laid), orientation).toBeLessThanOrEqual(1);
		}
	});
});
