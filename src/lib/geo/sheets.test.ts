import { geoArea, geoAzimuthalEqualArea, geoCircle, geoEqualEarth, geoMercator, geoPath, type GeoProjection } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { num } from '../data/claims';
import places from '../data/places.json';
import reliefs from '../data/reliefs.json';
import {
	align,
	distanceKm,
	EARTH_KM,
	follow,
	homeScale,
	inflation,
	lay,
	layWorld,
	localScale,
	nameTowns,
	onPage,
	pixelsPerKm,
	project,
	radiusKm,
	regionScale,
	sentence,
	townsWithin,
	unproject,
	type LonLat,
	type Place,
	type SheetName
} from './sheets';

const PRINTED = places.printed as Place[];
const TOWNS = ([...places.printed, ...places.listed] as Place[]).sort((a, b) => b[3] - a[3]);
const lossKm2 = num('tropical-primary-loss-2025')! * 10_000;
const R = radiusKm(lossKm2);
const HOME: LonLat = [-1.5, 52.5];
const d3: Record<SheetName, GeoProjection> = {
	world: geoEqualEarth(),
	home: geoAzimuthalEqualArea().rotate([-reliefs.home.centre[0], -reliefs.home.centre[1]]),
	mercator: geoMercator().rotate([-reliefs.mercator.centre[0], 0]).center([0, reliefs.mercator.centre[1]])
};
for (const s of Object.keys(d3) as SheetName[]) d3[s].scale(reliefs[s].scale).translate([reliefs[s].x, reliefs[s].y]);
const spots: LonLat[] = [[-62, -7], [-1.5, 52.5], [24, 38], [-9.1, 38.7], [18, 59.3], [-20, 63], [35, 45]];

describe('the sheets agree with d3-geo', () => {
	it.each(['world', 'home', 'mercator'] as const)('%s: every place within a hundredth of a pixel', (s) => {
		for (const p of spots) {
			const [x, y] = project(s, p);
			const [a, b] = d3[s](p)!;
			expect(Math.hypot(x - a, y - b)).toBeLessThan(0.01);
		}
	});
	it('and back again', () => {
		for (const s of ['home', 'mercator'] as const)
			for (const p of spots.slice(1)) {
				const [lon, lat] = unproject(s, project(s, p));
				expect(lon).toBeCloseTo(p[0], 9);
				expect(lat).toBeCloseTo(p[1], 9);
			}
	});
});

describe('the hole is the right size', () => {
	it('on the globe: a circle of this radius holds the loss', () => {
		const cap = geoCircle().center(HOME).radius((R / EARTH_KM) * (180 / Math.PI)).precision(0.5)();
		expect((geoArea(cap) * EARTH_KM ** 2) / lossKm2).toBeCloseTo(1, 2);
		expect(R).toBeCloseTo(117, 0);
	});
	it('on every sheet, wherever it is dragged: within 1% of the true projected area', () => {
		for (const s of ['world', 'home', 'mercator'] as const)
			for (const p of s === 'world' ? spots.slice(0, 1) : spots.slice(1)) {
				const cap = geoCircle().center(p).radius((R / EARTH_KM) * (180 / Math.PI)).precision(0.5)();
				const drawn = Math.PI * (R * pixelsPerKm(s, p[1])) ** 2;
				expect(drawn / geoPath(d3[s]).area(cap), `${s} ${p}`).toBeGreaterThan(0.99);
				expect(drawn / geoPath(d3[s]).area(cap), `${s} ${p}`).toBeLessThan(1.01);
			}
	});
	it('Mercator makes it 2.7 times bigger over the Midlands', () => {
		expect(inflation(HOME[1])).toBeCloseTo(2.7, 1);
	});
});

describe('the sheets cover the screen', () => {
	const screens = [[320, 300], [375, 420], [430, 520], [768, 620], [1024, 560], [1280, 500], [1440, 720], [1920, 880], [2560, 1180]];
	it.each(screens)('%i × %i, at home, on Mercator and across Europe', (w, h) => {
		const at: [number, number] = [w * 0.5, h * 0.54];
		const views = [
			lay('home', [-1.5, 52.7], at, homeScale(w, h)),
			lay('mercator', HOME, at, homeScale(w, h)),
			...(['home', 'mercator'] as const).flatMap((s) =>
				spots.slice(1).map((p) => follow(s, w, h, regionScale(w, h)).lie(p).view)
			)
		];
		for (const v of views) {
			const r = reliefs[v.sheet];
			expect(v.x, 'left').toBeLessThanOrEqual(0);
			expect(v.y, 'top').toBeLessThanOrEqual(0);
			expect(v.x + r.width * v.zoom, 'right').toBeGreaterThanOrEqual(w - 1e-6);
			expect(v.y + r.height * v.zoom, 'bottom').toBeGreaterThanOrEqual(h - 1e-6);
		}
		const [x, y] = onPage(layWorld(w, h), [-62, -7]);
		expect(x > 20 && x < w - 20 && y > 20 && y < h - 20, 'the Amazon is on the page').toBe(true);
	});
});

describe('the hole and the map move together', () => {
	it.each([[375, 420], [1440, 720]])('%i × %i: a place and its spot on the page are one and the same', (w, h) => {
		let tried = 0;
		for (const s of ['home', 'mercator'] as const) {
			const map = follow(s, w, h, regionScale(w, h));
			for (const p of spots.slice(1)) {
				const { at, view } = map.lie(p);
				const [x, y] = onPage(view, p);
				expect(Math.hypot(at[0] - x, at[1] - y), 'the hole sits on its place').toBeLessThan(1e-6);
				// The hole stops 12 px short of the edge, so places beyond that come back as the nearest one it can reach.
				const reachable = at[0] >= 12 && at[0] <= w - 12 && at[1] >= 12 && at[1] <= h - 12;
				const off = distanceKm(map.placeAt(at), p);
				if (reachable) expect(off, 'and dragging it there finds the same place').toBeLessThan(0.01);
				tried += reachable ? 1 : 0;
			}
		}
		expect(tried).toBeGreaterThanOrEqual(8);
	});
	it('one place keeps its spot and its size when the maps change over', () => {
		const from = lay('home', HOME, [700, 380], 1.1);
		const to = align('mercator', HOME, onPage(from, HOME), localScale(from, HOME[1]));
		const [x, y] = onPage(to, HOME);
		expect(x).toBeCloseTo(700, 9);
		expect(y).toBeCloseTo(380, 9);
		expect(localScale(to, HOME[1])).toBeCloseTo(localScale(from, HOME[1]), 9);
	});
});

describe('the towns', () => {
	it('under the hole over England include the ones the page is bound to name', () => {
		const names = townsWithin(TOWNS, HOME, R).map((p) => p[0]);
		expect(names.slice(0, 2)).toEqual(['Birmingham', 'Nottingham']);
		expect(names).toContain('Oxford');
		expect(names).not.toContain('London');
		expect(names).not.toContain('Manchester');
		expect(distanceKm(HOME, [-0.126, 51.509])).toBeGreaterThan(R);
	});
	it('are listed biggest first, once each', () => {
		for (let i = 1; i < TOWNS.length; i++) expect(TOWNS[i][3]).toBeLessThanOrEqual(TOWNS[i - 1][3]);
		expect(new Set(TOWNS.map((p) => `${p[0]} ${p[1]}`)).size).toBe(TOWNS.length);
	});
	it('never have two names touching, or one off the sheet or under the furniture', () => {
		const [w, h] = [1440, 720];
		const view = lay('home', [-1.5, 52.7], [w * 0.54, h * 0.54], homeScale(w, h));
		const box: [number, number, number, number] = [0, 0, 420, 150];
		const labels = nameTowns(PRINTED, view, w, h, { least: 15_000, size: 13, keepOut: [box] });
		expect(labels.length).toBeGreaterThan(40);
		const boxes = labels.map((l) => {
			const long = l.place[0].length * 13 * 0.56 + 9;
			const y = l.y + l.dy;
			return l.left ? [l.x - long, y - 8, l.x + 5, y + 8] : [l.x - 5, y - 8, l.x + long, y + 8];
		});
		boxes.forEach((a, i) => {
			expect(a[0] < box[2] && a[1] < box[3]).toBe(false);
			labels.forEach((l, k) => {
				if (k !== i) expect(l.x > a[0] && l.x < a[2] && l.y > a[1] && l.y < a[3], `${l.place[0]} is under a name`).toBe(false);
			});
			for (const b of boxes.slice(i + 1)) expect(a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]).toBe(false);
		});
	});
	it.each([[375, 530], [768, 620], [1280, 500], [1440, 735], [1920, 880]])('%i × %i: every town the caption names is on the map', (w, h) => {
		const wide = w >= 760;
		const view = lay('home', HOME, [w * 0.5, h * 0.54], homeScale(w, h));
		const [x, y] = onPage(view, HOME);
		const hole = { x, y, r: R * localScale(view, HOME[1]) };
		const first = townsWithin(TOWNS, HOME, R).slice(0, 4).map((p) => p[0]);
		const printed = nameTowns(PRINTED, view, w, h, { least: wide ? 24_000 : 120_000, size: wide ? 13.5 : 12, hole, first }).map((l) => l.place[0]);
		for (const name of first) expect(printed).toContain(name);
	});
	it('read as a sentence', () => {
		expect(sentence(['Paris', 'Reims', 'Orléans'])).toBe('Paris, Reims and Orléans');
		expect(sentence(['Paris'])).toBe('Paris');
		expect(sentence([])).toBe('');
	});
});
