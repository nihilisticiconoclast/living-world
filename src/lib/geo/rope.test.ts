import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { claim } from '../data/claims';
import wood from '../data/wytham_wood.json';
import { buildRope, extremeShares, FACE_SQUASH, packSectors, smallestToMatch, START_TAPER, threadAt, threadRadius, type TreeIn } from './rope';

const data = JSON.parse(readFileSync('static/data/wytham_trees.json', 'utf8')) as { trees: TreeIn[] };
const live = data.trees.filter((t) => t.live);
const threshold = Number(claim('wytham-large-tree-diameter')!.value);
const total = live.reduce((a, t) => a + t.volume_m3, 0);

describe('packSectors', () => {
	const vols = [5, 1, 1, 0.5, 0.2, 0.1, 3];
	const groups = [1, 0, 0, 0, 1, 0, 1];
	const offs = packSectors(vols, groups, 10);
	it('keeps every thread inside the rope', () => {
		for (const [x, y] of offs) expect(Math.hypot(x, y)).toBeLessThanOrEqual(10);
	});
	it('gives each group a sector as wide as its share', () => {
		const share = (5 + 0.2 + 3) / vols.reduce((a, b) => a + b, 0);
		offs.forEach(([x, y], i) => {
			const turn = ((Math.atan2(y, x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI);
			if (groups[i] === 1) expect(turn).toBeLessThanOrEqual(share + 1e-9);
			else expect(turn).toBeGreaterThanOrEqual(share - 1e-9);
		});
	});
	it('thread areas add up to the rope', () => {
		const sum = vols.reduce((a, v) => a + Math.PI * threadRadius(v, 10.8, 7) ** 2, 0);
		expect(sum).toBeCloseTo(Math.PI * 49, 9);
	});
});

for (const orientation of ['wide', 'tall'] as const) {
	describe(`buildRope (${orientation})`, () => {
		const m = buildRope(data.trees, { orientation, threshold });

		it('spins one thread per living tree', () => {
			expect(m.strands.length).toBe(live.length);
			expect(new Set(m.strands.map((s) => s.id)).size).toBe(live.length);
			expect(m.faces[0].count + m.faces[1].count).toBe(live.length);
		});
		it('counts the giants as the balance does', () => {
			expect(m.faces[0].group).toBe('giants');
			expect(m.faces[0].count).toBe(wood.giants);
			expect(m.faces[0].share).toBeCloseTo(wood.giants_share_of_wood, 3);
		});
		it('thickness squared is in proportion to the wood', () => {
			const k = m.strands[0].width ** 2 / m.strands[0].volume;
			for (const s of m.strands) expect(s.width ** 2 / s.volume).toBeCloseTo(k, 9);
			const area = m.strands.reduce((a, s) => a + s.face.rx * s.face.ry, 0);
			expect(area / (m.faces[0].rx * m.faces[0].ry + m.faces[1].rx * m.faces[1].ry)).toBeCloseTo(1, 9);
		});
		it('makes each cut face as big as the wood it holds', () => {
			const [a, b] = m.faces;
			expect((a.rx * a.ry) / (b.rx * b.ry)).toBeCloseTo(a.volume / b.volume, 9);
			expect(a.share + b.share).toBeCloseTo(1, 12);
		});
		it('keeps every thread and cut end on the sheet', () => {
			for (const s of m.strands) {
				for (let k = 0; k < s.points.length; k += 2) {
					expect(s.points[k]).toBeGreaterThanOrEqual(0);
					expect(s.points[k]).toBeLessThanOrEqual(m.width);
					expect(s.points[k + 1]).toBeGreaterThanOrEqual(0);
					expect(s.points[k + 1]).toBeLessThanOrEqual(m.height);
				}
				const f = m.faces[s.group === 'giants' ? 0 : 1];
				expect(Math.hypot((s.face.cx - f.cx) / f.rx, (s.face.cy - f.cy) / f.ry)).toBeLessThanOrEqual(1 + 1e-9);
			}
		});
		it('ends each thread at its own cut end', () => {
			for (const s of m.strands) {
				const last = s.points.length - 2;
				expect(Math.hypot(s.points[last] - s.face.cx, s.points[last + 1] - s.face.cy)).toBeLessThan(6);
			}
		});
		it('starts each thread in its own painted crown', () => {
			// The biggest tree's place is saved by the painter; the two must agree.
			const big = m.strands.reduce((a, s) => (s.volume > a.volume ? s : a));
			expect((big.foot[0] - m.slab.x) / m.slab.scale).toBeCloseTo(wood.sheet.biggest.x, 1);
			expect((big.foot[1] - m.slab.y) / m.slab.scale).toBeCloseTo(wood.sheet.biggest.foot, 1);
			expect(big.tall / m.slab.scale).toBeCloseTo(wood.sheet.biggest.foot - wood.sheet.biggest.top, 1);
			for (const s of m.strands) {
				expect(s.points[0]).toBeCloseTo(s.foot[0], 3);
				expect(s.points[1]).toBeLessThan(s.foot[1]);
				expect(s.points[1]).toBeGreaterThan(s.foot[1] - s.tall);
			}
		});
		it('tapers from the crown to full thickness in the rope, and never beyond', () => {
			expect(m.taper[0]).toBeCloseTo(START_TAPER, 9);
			expect(m.taper[m.loose]).toBe(1);
			expect(m.taper.length).toBe(m.strands[0].depth.length);
			for (let k = 1; k < m.taper.length; k++) expect(m.taper[k]).toBeGreaterThanOrEqual(m.taper[k - 1]);
			for (const s of m.strands) for (const v of [...s.depth, ...s.across]) expect(Math.abs(v)).toBeLessThanOrEqual(1.0001);
		});
		it('finds a thread by touch, and nothing on bare paper', () => {
			const s = m.strands[400];
			const k = 6;
			const hit = threadAt(m, [s.points[k * 2], s.points[k * 2 + 1]], 8);
			expect(hit).not.toBeNull();
			const big = m.strands.reduce((a, q) => (q.volume > a.volume ? q : a));
			expect(threadAt(m, [big.points[8], big.points[9]], 8)).not.toBeNull();
			expect(threadAt(m, [m.width - 4, m.height - 4], 8)).toBeNull();
		});
		it('is the same every time', () => {
			const again = buildRope(data.trees, { orientation, threshold });
			expect(again.strands.map((s) => [...s.points]).join('|')).toBe(m.strands.map((s) => [...s.points]).join('|'));
		});
	});
}

describe('ten against the rest', () => {
	const vols = live.map((t) => t.volume_m3);
	it('the page’s count of small trees matches the ten biggest, and one fewer would not', () => {
		const n = smallestToMatch(vols, wood.few.biggest);
		expect(n).toBe(wood.few.smallest);
		expect(extremeShares(vols, wood.few.biggest, n).bottom).toBeGreaterThanOrEqual(extremeShares(vols, wood.few.biggest, n).top);
		expect(extremeShares(vols, wood.few.biggest, n - 1).bottom).toBeLessThan(extremeShares(vols, wood.few.biggest, n).top);
	});
	it('H10: measures both shares (docs/HYPOTHESES.md)', () => {
		const { top, bottom } = extremeShares(vols, 10, 500);
		// Printed so the verdict in HYPOTHESES.md can be checked by re-running the suite.
		console.log(`H10 top10=${(top * 100).toFixed(2)}% bottom500=${(bottom * 100).toFixed(2)}%`);
		expect(top).toBeGreaterThan(0);
		expect(bottom).toBeGreaterThan(0);
		expect(total).toBeGreaterThan(0);
		expect(FACE_SQUASH).toBeLessThan(1);
	});
});
