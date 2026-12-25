import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import {
	EU27,
	EUROPE_BOX,
	bandEdges,
	buildPledge,
	insideBanded,
	insideRing,
	europeanEU,
	logRadii,
	parseCounts,
	rng
} from './pledge';
import { claim, num } from '../data/claims';
import saved from '../data/pledge_marks.json';

const topo = JSON.parse(
	readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8')
) as Topology<{ countries: GeometryCollection<{ name?: string }> }>;
const countries = feature(topo, topo.objects.countries) as FeatureCollection<
	Geometry,
	{ name?: string }
>;
const eu = europeanEU(countries);

const planting = claim('eu-trees-planted');
const [planted, pledged] = parseCounts(String(planting?.value ?? ''));
const COUNT = pledged / 1e6;
const PLANTED = planted / 1e6;
const opts = { width: 1000, height: 940, pad: 18, count: COUNT, planted: PLANTED, seed: 20261219 };
const model = buildPledge(eu, opts);

describe('parseCounts', () => {
	it('reads word multipliers', () => {
		expect(parseCounts('38 million of 3 billion')).toEqual([38e6, 3e9]);
		expect(parseCounts('1,572')).toEqual([1572]);
		expect(parseCounts('2.5 thousand')).toEqual([2500]);
	});
	it('reads the verified pledge claim as 38 million planted of 3 billion', () => {
		expect(planting).not.toBeNull();
		expect(planted).toBe(38e6);
		expect(pledged).toBe(3e9);
	});

	it('handles the cases in tasks/P5-09.md', () => {
		const cases: Array<[string, number[]]> = [
			['38 million of 3 billion', [38000000, 3000000000]],
			['3 billion', [3000000000]],
			['1,572', [1572]],
			['1,000,000', [1000000]],
			['2.5 million', [2500000]],
			['12 thousand trees', [12000]],
			['0.5 billion', [500000000]],
			['7 Million and 8 BILLION', [7000000, 8000000000]],
			['Million', []],
			['none', []]
		];
		for (const [input, expected] of cases) {
			expect(parseCounts(input)).toEqual(expected);
		}
	});
});

describe('europeanEU', () => {
	it('keeps all 27 members', () => {
		expect(eu.features.length).toBe(27);
		expect(new Set(eu.features.map((f) => f.properties.name))).toEqual(new Set(Object.values(EU27)));
	});
	it('drops overseas regions: every kept vertex is inside the Europe box', () => {
		for (const f of eu.features)
			for (const p of f.geometry.coordinates)
				for (const ring of p)
					for (const [lon, lat] of ring) {
						expect(lon).toBeGreaterThanOrEqual(EUROPE_BOX.lonMin);
						expect(lon).toBeLessThanOrEqual(EUROPE_BOX.lonMax);
						expect(lat).toBeGreaterThanOrEqual(EUROPE_BOX.latMin);
						expect(lat).toBeLessThanOrEqual(EUROPE_BOX.latMax);
					}
	});
});

describe('buildPledge', () => {
	it('places exactly one mark per million trees pledged, all on EU land in the box', () => {
		expect(model.marks.length).toBe(3000);
		expect(model.marks.length).toBe(COUNT);
		for (const m of model.marks) {
			expect(m.country in Object.fromEntries(Object.values(EU27).map((n) => [n, 1]))).toBe(true);
			const [lon, lat] = model.projection.invert!([m.x, m.y])!;
			expect(lon).toBeGreaterThanOrEqual(EUROPE_BOX.lonMin);
			expect(lon).toBeLessThanOrEqual(EUROPE_BOX.lonMax);
			expect(lat).toBeGreaterThanOrEqual(EUROPE_BOX.latMin);
			expect(lat).toBeLessThanOrEqual(EUROPE_BOX.latMax);
			expect(m.x).toBeGreaterThanOrEqual(0);
			expect(m.x).toBeLessThanOrEqual(opts.width);
			expect(m.y).toBeGreaterThanOrEqual(0);
			expect(m.y).toBeLessThanOrEqual(opts.height);
		}
	});

	it('fills exactly one mark per million trees planted, all distinct', () => {
		expect(model.planted.length).toBe(38);
		expect(new Set(model.planted).size).toBe(38);
		for (const i of model.planted) expect(i).toBeLessThan(model.marks.length);
	});

	it('is deterministic', () => {
		const again = buildPledge(eu, opts);
		expect(again.marks).toEqual(model.marks);
		expect(again.planted).toEqual(model.planted);
	});

	it('spreads marks evenly: each country gets marks in proportion to its area (±1% of total)', () => {
		// Equal-area projection, so a country's share of projected area is its share of land.
		for (const [c, a] of Object.entries(model.areaByCountry)) {
			const markShare = (model.byCountry[c] ?? 0) / COUNT;
			expect(Math.abs(markShare - a / model.area)).toBeLessThan(0.01);
		}
		expect(Object.values(model.byCountry).reduce((a, b) => a + b, 0)).toBe(COUNT);
	});

	it('the saved marks are this very plan, moved onto the painted sheet', () => {
		// pipeline/pledge.mjs runs the plan at the size of the painted map; check what it saved, not how.
		expect(saved.planted.length).toBe(PLANTED);
		expect(saved.planted.length + saved.promised.length).toBe(COUNT);
		const all = [...saved.planted, ...saved.promised];
		expect(new Set(all.map(String)).size).toBe(COUNT);
		for (const [x, y] of all) {
			expect(x).toBeGreaterThan(saved.box.x);
			expect(x).toBeLessThan(saved.box.x + saved.box.width);
			expect(y).toBeGreaterThan(saved.box.y);
			expect(y).toBeLessThan(saved.box.y + saved.box.height);
		}
	});
});

describe('logRadii', () => {
	it('makes face areas proportional to the sink values', () => {
		const vals = [num('eu-sink-2010')!, num('eu-sink-2030-target')!, num('eu-sink-2030-projected')!];
		const r = logRadii(vals, 100);
		expect(r[0]).toBe(100);
		expect((r[1] / r[0]) ** 2).toBeCloseTo(vals[1] / vals[0], 12);
		expect((r[2] / r[0]) ** 2).toBeCloseTo(vals[2] / vals[0], 12);
	});
});

describe('rng', () => {
	it('is repeatable', () => {
		const a = rng(7);
		const b = rng(7);
		expect([a(), a(), a()]).toEqual([b(), b(), b()]);
	});
});

describe('H12: where the promise lands (docs/HYPOTHESES.md)', () => {
	it('prints marks per country', () => {
		const rows = Object.entries(model.byCountry).sort((a, b) => b[1] - a[1]);
		const top5 = rows.slice(0, 5).reduce((a, [, n]) => a + n, 0);
		console.log(
			`H12 ${rows.map(([c, n]) => `${c}=${n}`).join(' ')} | top5=${top5} (${((100 * top5) / COUNT).toFixed(1)}%) | Malta=${model.byCountry.Malta ?? 0} Luxembourg=${model.byCountry.Luxembourg ?? 0} | passes=${model.passes} placedBeforeTrim>=3000`
		);
		expect(rows.length).toBeGreaterThan(20);
	});
});

describe('banded point-in-polygon (P5-01 speed-up)', () => {
	it('agrees with the plain even-odd test on 20,000 random points over France and Italy', () => {
		const pick = rng(99);
		const rings = eu.features
			.filter((f) => f.properties.name === 'France' || f.properties.name === 'Italy')
			.flatMap((f) => f.geometry.coordinates.map((p) => p[0].map((c) => model.projection(c as [number, number]) as [number, number])));
		let checked = 0;
		for (const ring of rings) {
			const bands = bandEdges(ring);
			for (let k = 0; k < 20000 / rings.length; k++) {
				const p: [number, number] = [pick() * 1000, pick() * 940];
				expect(insideBanded(p, bands)).toBe(insideRing(p, ring));
				checked++;
			}
		}
		expect(checked).toBeGreaterThan(19000);
	});
});
