import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	buildRope,
	diameterClass,
	dotRadius,
	extremeShares,
	packCrossSection,
	type TreeIn
} from './rope';
import { claim } from '../data/claims';

const data = JSON.parse(readFileSync('static/data/wytham_trees.json', 'utf8')) as {
	plot: { width_m: number; height_m: number };
	trees: TreeIn[];
};
const live = data.trees.filter((t) => t.live);
const threshold = Number(claim('wytham-large-tree-diameter')!.value);
const opts = (orientation: 'landscape' | 'portrait') => ({
	orientation,
	threshold,
	plotW: data.plot.width_m,
	plotH: data.plot.height_m
});

/** Every coordinate pair in an SVG path built by buildRope (M, C, L with space-separated pairs). */
function pathPoints(d: string): [number, number][] {
	const nums = d.replace(/[MCL]/g, ' ').trim().split(/\s+/).map(Number);
	const out: [number, number][] = [];
	for (let i = 0; i < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
	return out;
}

describe('packCrossSection', () => {
	it('keeps every item inside the disc', () => {
		const vols = [5, 1, 1, 0.5, 0.2, 0.1, 3];
		const offs = packCrossSection(vols, 10);
		for (const [x, y] of offs) expect(Math.hypot(x, y)).toBeLessThanOrEqual(10);
	});
	it('puts the largest item at the centre-most radius', () => {
		const offs = packCrossSection([1, 9, 2], 10);
		const radii = offs.map(([x, y]) => Math.hypot(x, y));
		expect(radii[1]).toBeLessThan(radii[0]);
		expect(radii[1]).toBeLessThan(radii[2]);
	});
	it('dot areas add up to the disc area', () => {
		const vols = [4, 2, 1, 1];
		const total = vols.reduce((a, b) => a + b, 0);
		const sum = vols.reduce((a, v) => a + Math.PI * dotRadius(v, total, 7) ** 2, 0);
		expect(sum).toBeCloseTo(Math.PI * 49, 9);
	});
});

describe('diameterClass', () => {
	it('treats only trees strictly wider than the threshold as giants', () => {
		expect(diameterClass(threshold, threshold)).toBe(3);
		expect(diameterClass(threshold + 0.01, threshold)).toBe(4);
		expect(diameterClass(10, threshold)).toBe(1);
		expect(diameterClass(25, threshold)).toBe(2);
	});
});

for (const orientation of ['landscape', 'portrait'] as const) {
	describe(`buildRope (${orientation})`, () => {
		const m = buildRope(data.trees, opts(orientation));

		it('draws one strand per live tree, with unique ids', () => {
			expect(m.strands.length).toBe(live.length);
			expect(new Set(m.strands.map((s) => s.id)).size).toBe(live.length);
			expect(m.faces[0].count + m.faces[1].count).toBe(live.length);
		});

		it('splits giants exactly as Act II counts them', () => {
			const giants = live.filter((t) => t.dbh_cm > threshold).length;
			expect(m.faces[0].group).toBe('giants');
			expect(m.faces[0].count).toBe(giants);
			expect(m.strands.filter((s) => s.cls === 4).length).toBe(giants);
		});

		it('makes face areas proportional to the volume they hold', () => {
			const [a, b] = m.faces;
			expect((a.rx * a.ry) / (b.rx * b.ry)).toBeCloseTo(a.volume / b.volume, 9);
			expect(a.share + b.share).toBeCloseTo(1, 12);
		});

		it('keeps every path point, tree and face dot inside the drawing', () => {
			for (const s of m.strands) {
				for (const [x, y] of pathPoints(s.d)) {
					expect(x).toBeGreaterThanOrEqual(0);
					expect(x).toBeLessThanOrEqual(m.width);
					expect(y).toBeGreaterThanOrEqual(0);
					expect(y).toBeLessThanOrEqual(m.height);
				}
				expect(Number.isFinite(s.face.cx) && Number.isFinite(s.face.cy)).toBe(true);
			}
		});

		it('ends every strand on its own face', () => {
			for (const s of m.strands) {
				const f = m.faces[s.group === 'giants' ? 0 : 1];
				const nx = (s.face.cx - f.cx) / f.rx;
				const ny = (s.face.cy - f.cy) / f.ry;
				expect(Math.hypot(nx, ny)).toBeLessThanOrEqual(1 + 1e-9);
			}
		});

		it('is deterministic', () => {
			const again = buildRope(data.trees, opts(orientation));
			expect(again.strands.map((s) => s.d).join('|')).toBe(m.strands.map((s) => s.d).join('|'));
		});
	});
}

describe('H10: ten giants against five hundred saplings (docs/HYPOTHESES.md)', () => {
	it('measures both shares', () => {
		const { top, bottom } = extremeShares(
			live.map((t) => t.volume_m3),
			10,
			500
		);
		// Printed so the verdict in HYPOTHESES.md can be checked by re-running the suite.
		console.log(`H10 top10=${(top * 100).toFixed(2)}% bottom500=${(bottom * 100).toFixed(2)}%`);
		expect(top).toBeGreaterThan(0);
		expect(bottom).toBeGreaterThan(0);
	});
});
