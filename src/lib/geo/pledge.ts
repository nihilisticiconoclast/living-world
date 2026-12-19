/**
 * P2-17: geometry for "The promise and the planting" (Act II, Europe).
 *
 * The EU-27 in Lambert azimuthal equal-area (centre 10° E, 52° N, as the EU's own LAEA grid),
 * mainland and islands within Europe only. Exactly N tree marks are spread evenly over EU land,
 * one per million trees pledged; the planted ones are a seeded random subset. Because the
 * projection is equal-area, even spacing on the page is even spacing on the ground.
 *
 * Pure functions; the component draws what this returns. Grain: one mark = one million trees.
 */
import { geoAzimuthalEqualArea, type GeoProjection } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon, Position } from 'geojson';

/** EU-27 members, ISO 3166-1 numeric (world-atlas feature ids). */
export const EU27: Record<string, string> = {
	'040': 'Austria',
	'056': 'Belgium',
	'100': 'Bulgaria',
	'191': 'Croatia',
	'196': 'Cyprus',
	'203': 'Czechia',
	'208': 'Denmark',
	'233': 'Estonia',
	'246': 'Finland',
	'250': 'France',
	'276': 'Germany',
	'300': 'Greece',
	'348': 'Hungary',
	'372': 'Ireland',
	'380': 'Italy',
	'428': 'Latvia',
	'440': 'Lithuania',
	'442': 'Luxembourg',
	'470': 'Malta',
	'528': 'Netherlands',
	'616': 'Poland',
	'620': 'Portugal',
	'642': 'Romania',
	'703': 'Slovakia',
	'705': 'Slovenia',
	'724': 'Spain',
	'752': 'Sweden'
};

/** Polygons are kept only if they lie inside this box: Europe, without overseas regions. */
export const EUROPE_BOX = { lonMin: -11, lonMax: 35, latMin: 34, latMax: 71 };

type Pt = [number, number];
const MULTIPLIERS: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9 };

/**
 * Every count in a claim value, with its word multiplier applied:
 * "38 million of 3 billion" → [38_000_000, 3_000_000_000].
 */
export function parseCounts(value: string): number[] {
	const out: number[] = [];
	const re = /(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion)?/gi;
	let m: RegExpExecArray | null;
	while ((m = re.exec(value)) !== null) {
		const n = Number(m[1].replace(/,/g, ''));
		out.push(n * (m[2] ? MULTIPLIERS[m[2].toLowerCase()] : 1));
	}
	return out;
}

/** Small, fast, seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const inBox = (ring: Position[]) =>
	ring.every(
		([lon, lat]) =>
			lon >= EUROPE_BOX.lonMin &&
			lon <= EUROPE_BOX.lonMax &&
			lat >= EUROPE_BOX.latMin &&
			lat <= EUROPE_BOX.latMax
	);

/** EU-27 member features cut down to their polygons inside Europe (overseas regions dropped). */
export function europeanEU(countries: FeatureCollection<Geometry, { name?: string }>) {
	const out: Feature<MultiPolygon, { id: string; name: string }>[] = [];
	for (const f of countries.features) {
		const id = String(f.id);
		if (!(id in EU27) || !f.geometry) continue;
		const polys: Position[][][] =
			f.geometry.type === 'Polygon'
				? [(f.geometry as Polygon).coordinates]
				: f.geometry.type === 'MultiPolygon'
					? (f.geometry as MultiPolygon).coordinates
					: [];
		const kept = polys.filter((p) => inBox(p[0]));
		if (kept.length)
			out.push({
				type: 'Feature',
				id,
				properties: { id, name: EU27[id] },
				geometry: { type: 'MultiPolygon', coordinates: kept }
			});
	}
	out.sort((a, b) => (a.properties.id < b.properties.id ? -1 : 1));
	return { type: 'FeatureCollection' as const, features: out };
}

export function laea(): GeoProjection {
	return geoAzimuthalEqualArea().rotate([-10, -52]);
}

/** Outline tolerance for the placement test, viewBox units (about 1/12 of the mark spacing). */
export const THIN_TOL = 1;

/** Height of the horizontal bands edges are filed under, viewBox units. */
const BAND = 6;

/**
 * A projected polygon with each ring's edges filed by horizontal band, so a point-in-polygon
 * test only looks at the few edges that cross the point's row (P5-01: 90 ms → a few ms).
 */
type PlanarPoly = {
	rings: Pt[][];
	bbox: [number, number, number, number];
	bands: Map<number, number[]>[];
};

export function bandEdges(ring: Pt[]): Map<number, number[]> {
	const bands = new Map<number, number[]>();
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi === yj) continue;
		const b0 = Math.floor(Math.min(yi, yj) / BAND);
		const b1 = Math.floor(Math.max(yi, yj) / BAND);
		for (let b = b0; b <= b1; b++) {
			let list = bands.get(b);
			if (!list) bands.set(b, (list = []));
			list.push(xi, yi, xj, yj);
		}
	}
	return bands;
}

export function insideBanded([x, y]: Pt, bands: Map<number, number[]>): boolean {
	const e = bands.get(Math.floor(y / BAND));
	if (!e) return false;
	let c = false;
	for (let k = 0; k < e.length; k += 4) {
		const xi = e[k];
		const yi = e[k + 1];
		const xj = e[k + 2];
		const yj = e[k + 3];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
	}
	return c;
}

function shoelace(ring: Pt[]): number {
	let a = 0;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
	}
	return a / 2;
}

/**
 * Drop vertices closer than `tol` viewBox units to the last one kept. Natural Earth 1:50m has
 * many vertices per drawn pixel here; the placement test only needs the outline to within
 * a fraction of the mark spacing, and this cuts its cost several times over (P5-01).
 */
export function thinRing(ring: Pt[], tol: number): Pt[] {
	if (ring.length <= 4) return ring;
	const out: Pt[] = [ring[0]];
	let [lx, ly] = ring[0];
	for (let i = 1; i < ring.length - 1; i++) {
		const [x, y] = ring[i];
		if (Math.abs(x - lx) + Math.abs(y - ly) >= tol) {
			out.push(ring[i]);
			lx = x;
			ly = y;
		}
	}
	out.push(ring[ring.length - 1]);
	return out.length >= 4 ? out : ring;
}

/** Plain even-odd point-in-ring test; the banded version must agree with it (tested). */
export function insideRing([x, y]: Pt, ring: Pt[]): boolean {
	let c = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
	}
	return c;
}

function insidePoly(p: Pt, poly: PlanarPoly): boolean {
	const [x0, y0, x1, y1] = poly.bbox;
	if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) return false;
	if (!insideBanded(p, poly.bands[0])) return false;
	for (let k = 1; k < poly.bands.length; k++) if (insideBanded(p, poly.bands[k])) return false;
	return true;
}

export type Mark = { x: number; y: number; country: string };

export type PledgeModel = {
	projection: GeoProjection;
	marks: Mark[];
	/** Indices into marks of the planted ones, in planting order. */
	planted: number[];
	/** Projected EU land area, viewBox units². */
	area: number;
	/** Grid spacing used, viewBox units. */
	spacing: number;
	byCountry: Record<string, number>;
	/** How many placement passes it took to fit at least `count` marks (cost check). */
	passes: number;
	/** Projected land area per country, viewBox units² (equal-area, so ∝ real area). */
	areaByCountry: Record<string, number>;
};

/**
 * Fit the EU into [width × height] (with padding), then place exactly `count` marks on a jittered
 * hexagonal grid over EU land: the spacing is tuned until at least `count` points fall inside,
 * and the surplus is removed by a seeded draw. `planted` of them are picked by another seeded draw.
 */
export function buildPledge(
	eu: ReturnType<typeof europeanEU>,
	opts: { width: number; height: number; pad: number; count: number; planted: number; seed: number }
): PledgeModel {
	const projection = laea().fitExtent(
		[
			[opts.pad, opts.pad],
			[opts.width - opts.pad, opts.height - opts.pad]
		],
		eu
	);
	const polys: { country: string; poly: PlanarPoly }[] = [];
	let area = 0;
	const areaByCountry: Record<string, number> = {};
	for (const f of eu.features) {
		for (const p of f.geometry.coordinates) {
			const full = p.map((ring) => ring.map((c) => projection(c as [number, number]) as Pt));
			const rings = full.map((r) => thinRing(r, THIN_TOL));
			const xs = rings[0].map((q) => q[0]);
			const ys = rings[0].map((q) => q[1]);
			polys.push({
				country: f.properties.name,
				poly: {
					rings,
					bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
					bands: rings.map(bandEdges)
				}
			});
			const a =
				Math.abs(shoelace(full[0])) -
				full.slice(1).reduce((s, r) => s + Math.abs(shoelace(r)), 0);
			area += a;
			areaByCountry[f.properties.name] = (areaByCountry[f.properties.name] ?? 0) + a;
		}
	}

	const place = (d: number): Mark[] => {
		const r = rng(opts.seed);
		const out: Mark[] = [];
		const dy = (d * Math.sqrt(3)) / 2;
		for (let row = 0, y = dy / 2; y < opts.height; row++, y += dy) {
			for (let x = (row % 2 ? d / 2 : 0) + d / 4; x < opts.width; x += d) {
				const p: Pt = [x + (r() - 0.5) * d * 0.35, y + (r() - 0.5) * dy * 0.35];
				for (const { country, poly } of polys) {
					if (insidePoly(p, poly)) {
						out.push({ x: p[0], y: p[1], country });
						break;
					}
				}
			}
		}
		return out;
	};

	// Spacing for `count` hexagons over `area`, then shrink until at least `count` points land.
	// Coasts and borders cost a few percent of points, so start 2% tighter than the ideal.
	let spacing = 0.98 * Math.sqrt(area / (opts.count * (Math.sqrt(3) / 2)));
	let marks = place(spacing);
	let passes = 1;
	for (; marks.length < opts.count && passes < 200; passes++) {
		spacing *= 0.997;
		marks = place(spacing);
	}
	if (marks.length < opts.count) throw new Error(`pledge: only ${marks.length} marks fit`);
	const drop = rng(opts.seed + 1);
	while (marks.length > opts.count) marks.splice(Math.floor(drop() * marks.length), 1);

	const pick = rng(opts.seed + 2);
	const order = marks.map((_, i) => i);
	for (let i = order.length - 1; i > 0; i--) {
		const j = Math.floor(pick() * (i + 1));
		[order[i], order[j]] = [order[j], order[i]];
	}
	const planted = order.slice(0, opts.planted);

	const byCountry: Record<string, number> = {};
	for (const m of marks) byCountry[m.country] = (byCountry[m.country] ?? 0) + 1;
	return { projection, marks, planted, area, spacing, byCountry, areaByCountry, passes };
}

/** Radii for log faces whose areas are proportional to values, the largest at rMax. */
export function logRadii(values: number[], rMax: number): number[] {
	const max = Math.max(...values);
	return values.map((v) => rMax * Math.sqrt(v / max));
}

/**
 * Countries worth drawing behind the EU: those with any vertex inside a box a little wider than
 * Europe. Saves projecting and clipping the whole world's outlines (P5-01).
 */
export function nearEurope<T extends { geometry: Geometry | null }>(features: T[]): T[] {
	const box = { lonMin: -35, lonMax: 60, latMin: 25, latMax: 78 };
	const near = (coords: unknown): boolean => {
		if (typeof (coords as number[])[0] === 'number') {
			const [lon, lat] = coords as number[];
			return lon >= box.lonMin && lon <= box.lonMax && lat >= box.latMin && lat <= box.latMax;
		}
		return (coords as unknown[]).some(near);
	};
	return features.filter((f) => {
		const g = f.geometry as Polygon | MultiPolygon | null;
		return !!g && 'coordinates' in g && near(g.coordinates);
	});
}

/** One SVG path drawing a small tree at every given point (used for the 3,000 ghost marks). */
export function treesPath(points: { x: number; y: number }[], size: number): string {
	const h = size;
	const w = size * 0.42;
	const f = (n: number) => (Math.round(n * 10) / 10).toString();
	return points
		.map(
			({ x, y }) =>
				`M${f(x)} ${f(y - h * 0.62)}l${f(w)} ${f(h * 0.78)}h${f(-2 * w)}zM${f(x)} ${f(y + h * 0.16)}v${f(h * 0.3)}`
		)
		.join('');
}
