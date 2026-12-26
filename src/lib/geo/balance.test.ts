import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { num } from '../data/claims';
import facts from '../data/wytham_wood.json';
import { DECK_HALF, FULL_TILT, layout, plotLoad, stackBuses, tilt } from './balance';

type Tree = { dbh_cm: number; volume_m3: number; live: boolean };
const trees = (JSON.parse(readFileSync('static/data/wytham_trees.json', 'utf8')).trees as Tree[]).filter((t) => t.live);
const hectares = num('wytham-plot-area')!;
const bus = num('bus-unladen-weight')!;
const laser = plotLoad(num('wytham-agb-tls')!, hectares, bus);
const formulas = plotLoad(num('wytham-agb-allometric')!, hectares, bus);

describe('the figures the plate quotes', () => {
	it('come out of the scanned trees', () => {
		const giants = trees.filter((t) => t.dbh_cm > num('wytham-large-tree-diameter')!);
		const wood = (list: Tree[]) => list.reduce((s, t) => s + t.volume_m3, 0);
		expect(facts.trees).toBe(trees.length);
		expect(facts.giants).toBe(giants.length);
		expect(facts.giants_share_of_wood).toBeCloseTo(wood(giants) / wood(trees), 4);
		expect(facts.biggest_share_of_wood).toBeCloseTo(Math.max(...trees.map((t) => t.volume_m3)) / wood(trees), 4);
	});
	it('weigh the whole plot, in tonnes and in buses', () => {
		expect(laser.tonnes).toBeCloseTo(573.86, 2);
		expect(laser.buses).toBeCloseTo(47.82, 2);
		expect(formulas.tonnes).toBeCloseTo(324.66, 2);
		expect(formulas.buses).toBeCloseTo(27.055, 3);
	});
	it('"half the weight" is half', () => {
		expect(num('wytham-large-tree-biomass-share')).toBe(50);
		expect(Math.abs(facts.giants_share_of_wood - 0.5)).toBeLessThan(0.01);
	});
	it('"two football pitches" is two football pitches', () => {
		const pitch = JSON.parse(readFileSync('src/lib/data/sources.json', 'utf8'))['football-pitch-dimensions'].value as string;
		const [a, b] = pitch.split(/[×x]/).map((v) => parseFloat(v));
		expect((hectares * 10_000) / (a * b)).toBeGreaterThan(1.9);
		expect((hectares * 10_000) / (a * b)).toBeLessThan(2.1);
	});
});

describe('the beam', () => {
	it('leans fully with nothing loaded, less with the formulas’ buses, and levels with the laser’s', () => {
		expect(tilt(0, laser.buses)).toBe(-FULL_TILT);
		const part = tilt(formulas.buses, laser.buses);
		expect(part).toBeLessThan(-1);
		expect(part).toBeGreaterThan(-FULL_TILT);
		expect(part / -FULL_TILT).toBeCloseTo(1 - formulas.tonnes / laser.tonnes, 9);
		expect(tilt(laser.buses, laser.buses)).toBeCloseTo(0, 12);
	});
});

describe('the buses', () => {
	it('add up to the count, with the last one cut to size', () => {
		for (const n of [formulas.buses, laser.buses, 6, 0.4]) {
			const s = stackBuses(n);
			expect(s.reduce((t, b) => t + b.part, 0)).toBeCloseTo(n, 9);
			expect(s.slice(0, -1).every((b) => b.part === 1)).toBe(true);
		}
		expect(stackBuses(0)).toEqual([]);
	});
	it('stand in rows of six, from the bottom', () => {
		const s = stackBuses(laser.buses);
		expect(s[0]).toMatchObject({ column: 0, row: 0 });
		expect(s.at(-1)).toMatchObject({ column: 5, row: 7 });
		expect(new Set(s.map((b) => `${b.column},${b.row}`)).size).toBe(s.length);
	});
});

describe('the layout', () => {
	it('keeps both platforms on the sheet, apart, and clear of the bottom at full tilt', () => {
		for (const [w, h] of [[320, 250], [375, 420], [430, 470], [768, 500], [1024, 560], [1280, 560], [1440, 720], [1920, 860], [2560, 1200]]) {
			const l = layout(w, h);
			const deck = DECK_HALF * l.deck;
			expect(l.cx - l.half - deck, `${w}: left edge`).toBeGreaterThanOrEqual(0);
			expect(l.cx + l.half + deck, `${w}: right edge`).toBeLessThanOrEqual(w);
			expect(2 * l.half, `${w}: apart`).toBeGreaterThan(2 * deck);
			const lowest = l.beamY + l.rope + l.half * Math.sin((FULL_TILT * Math.PI) / 180);
			expect(lowest, `${w}: bottom`).toBeLessThan(h - 30);
		}
	});
});
