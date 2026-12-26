import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { figures, lean, pick, plant, type Figures, type Standing } from './above';
import type { HugRecords } from './hug';

const records = JSON.parse(readFileSync('static/data/same_hug_trees.json', 'utf8')) as HugRecords;
const { dry_trees: dryTrees } = JSON.parse(readFileSync('src/lib/data/same_hug.json', 'utf8')) as { dry_trees: number };
const published = JSON.parse(readFileSync('src/lib/data/seen_from_above.json', 'utf8')) as Figures;
const actualFigures = figures(records, dryTrees);
const SEEDS = [1, 2, 3, 4];

type PlantCase = { name: string; chosen: number[]; width: number; depth: number };
type QuarterReport = { quarter: number; count: number; mean: number };
type SpacingReport = {
	ok: boolean;
	closest: { distance: number; ratio: number; pair: [number, number] | null };
};

const CASES: PlantCase[] = [
	{ name: 'dry', chosen: pick(0, dryTrees, 600), width: 250, depth: 196 },
	{ name: 'elsewhere', chosen: pick(dryTrees, records.trees.length, 600), width: 250, depth: 196 },
	{ name: 'dry', chosen: pick(0, dryTrees, 300), width: 180, depth: 140 },
	{ name: 'elsewhere', chosen: pick(dryTrees, records.trees.length, 300), width: 180, depth: 140 }
];

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function treeAt(index: number, x = 0, y = 0): Standing {
	const row = records.trees[index];
	return { tree: index, x, y, h: row[0] / 10, w: row[1] / 10, step: row[2] };
}

function spacingReport(trees: Standing[]): SpacingReport {
	let ok = true;
	let closest: SpacingReport['closest'] = { distance: Number.POSITIVE_INFINITY, ratio: Number.POSITIVE_INFINITY, pair: null };
	for (let i = 0; i < trees.length; i++) {
		for (let j = i + 1; j < trees.length; j++) {
			const a = trees[i];
			const b = trees[j];
			const distance = Math.hypot(a.x - b.x, a.y - b.y);
			const required = (0.85 * (a.w + b.w)) / 2;
			const ratio = distance / required;
			if (distance + 1e-7 < required) ok = false;
			if (ratio < closest.ratio) closest = { distance, ratio, pair: [a.tree, b.tree] };
		}
	}
	return { ok, closest };
}

function quarterReport(trees: Standing[], width: number, depth: number) {
	const mean = trees.reduce((sum, tree) => sum + tree.w, 0) / trees.length;
	const quarters: QuarterReport[] = [0, 1, 2, 3].map((quarter) => {
		const group = trees.filter((tree) => (tree.x >= width / 2 ? 1 : 0) + (tree.y >= depth / 2 ? 2 : 0) === quarter);
		return { quarter, count: group.length, mean: group.reduce((sum, tree) => sum + tree.w, 0) / group.length };
	});
	const ok = quarters.every(
		(quarter) =>
			quarter.count >= (0.75 * trees.length) / 4 &&
			quarter.count <= (1.25 * trees.length) / 4 &&
			Math.abs(quarter.mean - mean) <= 0.1 * mean + 1e-7
	);
	return { ok, mean, quarters };
}

function inside(trees: Standing[], width: number, depth: number): boolean {
	return trees.every(
		(tree) =>
			tree.x >= 0.35 * tree.w - 1e-7 &&
			tree.x <= width - 0.35 * tree.w + 1e-7 &&
			tree.y >= 0.35 * tree.w - 1e-7 &&
			tree.y <= depth - 0.35 * tree.w + 1e-7
	);
}

function fixtureRandom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 4294967296;
	};
}

function report(testCase: PlantCase, seed: number, elapsed: number, spacing: SpacingReport, quarters: ReturnType<typeof quarterReport>) {
	if (process.env.P7_04_REPORT !== '1') return;
	const closest = spacing.closest;
	console.log(
		`| ${testCase.name} | ${testCase.chosen.length} / ${testCase.width}×${testCase.depth} | ${seed} | ${closest.pair?.join(' / ')} | ${closest.distance.toFixed(3)} | ${closest.ratio.toFixed(3)} | ${quarters.quarters.map((quarter) => `${quarter.count} / ${quarter.mean.toFixed(2)}`).join(', ')} | ${elapsed.toFixed(1)} |`
	);
}

function checkPlant(testCase: PlantCase, seed: number) {
	const started = performance.now();
	const trees = plant(records, testCase.chosen, testCase.width, testCase.depth, seed);
	const elapsed = performance.now() - started;
	expect(elapsed).toBeLessThan(200);
	expect(trees).toHaveLength(testCase.chosen.length);
	for (let i = 0; i < trees.length; i++) {
		const row = records.trees[testCase.chosen[i]];
		expect(trees[i].tree).toBe(testCase.chosen[i]);
		expect(trees[i].h).toBe(row[0] / 10);
		expect(trees[i].w).toBe(row[1] / 10);
		expect(trees[i].step).toBe(row[2]);
	}
	expect(inside(trees, testCase.width, testCase.depth)).toBe(true);
	const spacing = spacingReport(trees);
	expect(spacing.ok, JSON.stringify(spacing.closest)).toBe(true);
	const quarters = quarterReport(trees, testCase.width, testCase.depth);
	expect(quarters.ok, JSON.stringify(quarters)).toBe(true);
	expect(plant(records, testCase.chosen, testCase.width, testCase.depth, seed)).toEqual(trees);
	expect(plant(records, testCase.chosen, testCase.width, testCase.depth, seed + 1)).not.toEqual(trees);
	report(testCase, seed, elapsed, spacing, quarters);
}

if (process.env.P7_04_REPORT === '1') {
	console.log('| group | trees / plot (m) | seed | closest pair | distance (m) | clearance (×) | quarters (n / mean crown m) | time (ms) |');
}

describe('pick', () => {
	it('uses the specified evenly spaced rows, including both endpoints', () => {
		expect(pick(3, 10, 4)).toEqual([3, 5, 7, 9]);
		expect(pick(0, dryTrees, 600).slice(0, 3)).toEqual([0, 2, 5]);
		expect(pick(0, dryTrees, 600).at(-1)).toBe(1354);
		expect(pick(dryTrees, records.trees.length, 600).slice(0, 3)).toEqual([1355, 1360, 1364]);
		expect(pick(dryTrees, records.trees.length, 600).at(-1)).toBe(4135);
		expect(pick(4, 9, 1)).toEqual([4]);
		expect(pick(4, 9, 0)).toEqual([]);
	});

	it('gives the reference medians for the 600 picked trees', () => {
		const dry = pick(0, dryTrees, 600);
		const elsewhere = pick(dryTrees, records.trees.length, 600);
		expect(median(dry.map((index) => records.trees[index][0] / 10))).toBeCloseTo(9.5, 8);
		expect(median(elsewhere.map((index) => records.trees[index][0] / 10))).toBeCloseTo(22.85, 8);
		expect(median(dry.map((index) => records.trees[index][1] / 10))).toBeCloseTo(7, 8);
		expect(median(elsewhere.map((index) => records.trees[index][1] / 10))).toBeCloseTo(7.5, 8);
	});
});

describe('plant', () => {
	for (const testCase of CASES) {
		for (const seed of SEEDS) {
			it(`${testCase.name}: ${testCase.chosen.length} trees in ${testCase.width}×${testCase.depth} m, seed ${seed}`, () => {
				checkPlant(testCase, seed);
			});
		}
	}

	it('returns an empty plot for an empty selection', () => {
		expect(plant(records, [], 250, 196, 1)).toEqual([]);
	});

	it('uses the seed even for a single tree', () => {
		expect(plant(records, [0], 250, 196, 1)).not.toEqual(plant(records, [0], 250, 196, 2));
	});

	it('the independent spacing check rejects random placement', () => {
		const testCase = CASES[0];
		const random = fixtureRandom(99);
		const bad = testCase.chosen.map((index) => treeAt(index, random() * testCase.width, random() * testCase.depth));
		expect(spacingReport(bad).ok).toBe(false);
	});

	it('the independent quarters check rejects placement in order of size', () => {
		const testCase = CASES[0];
		const ordered = testCase.chosen.map((index) => treeAt(index)).sort((a, b) => b.w - a.w || a.tree - b.tree);
		const bad = ordered.map((tree, index) => ({
			...tree,
			x: ((index % 25) / 24) * testCase.width,
			y: (Math.floor(index / 25) / 23) * testCase.depth
		}));
		expect(quarterReport(bad, testCase.width, testCase.depth).ok).toBe(false);
	});
});

describe('lean', () => {
	const tree: Standing = { tree: 0, x: 12, y: 20, h: 10, w: 8, step: 3 };

	it('is a circle at 90 degrees and puts every foot on the ground at 0', () => {
		expect(lean(tree, 90)).toEqual({ foot: [12, 20], crown: [12, 20], rx: 4, ry: 4 });
		const side = lean(tree, 0);
		expect(side.foot).toEqual([12, 0]);
		expect(side.crown[0]).toBe(12);
		expect(side.crown[1] + side.ry).toBeCloseTo(tree.h, 10);
		expect(side.rx).toBe(4);
		expect(side.ry).toBeCloseTo(3.1, 10);
	});

	it('uses the turned-ellipsoid equations between the endpoints', () => {
		for (const tilt of [15, 30, 45, 60, 75]) {
			const angle = (tilt * Math.PI) / 180;
			const s = Math.sin(angle);
			const c = Math.cos(angle);
			const depth = Math.min(0.62 * tree.h, 0.95 * tree.w);
			const result = lean(tree, tilt);
			expect(result.foot[0]).toBe(tree.x);
			expect(result.foot[1]).toBeCloseTo(tree.y * s, 10);
			expect(result.crown[0]).toBe(tree.x);
			expect(result.crown[1]).toBeCloseTo(tree.y * s + (tree.h - depth / 2) * c, 10);
			expect(result.rx).toBe(tree.w / 2);
			expect(result.ry).toBeCloseTo(Math.hypot((tree.w / 2) * s, (depth / 2) * c), 10);
		}
	});

	it('uses crown width when that is shallower than 0.62 of height', () => {
		const wide = { ...tree, h: 30, w: 4 };
		const side = lean(wide, 0);
		expect(side.ry).toBeCloseTo(1.9, 10);
		expect(side.crown[1] + side.ry).toBeCloseTo(wide.h, 10);
	});
});

describe('figures', () => {
	it('matches the generated JSON and every reference figure', () => {
		expect(published).toEqual(actualFigures);
		expect(actualFigures).toEqual({
			all: {
				dry: { trees: 1355, median_height_m: 9.5, median_crown_width_m: 7, wider_than_tall: 375 },
				elsewhere: { trees: 2781, median_height_m: 23.2, median_crown_width_m: 7.4, wider_than_tall: 59 },
				elsewhere_wider_crown_pct: 53.09,
				elsewhere_taller_pct: 88.24
			},
			without_spain: {
				dry: { trees: 393, median_height_m: 12, median_crown_width_m: 6, wider_than_tall: 36 },
				elsewhere: { trees: 2233, median_height_m: 25.1, median_crown_width_m: 7.5, wider_than_tall: 28 },
				elsewhere_wider_crown_pct: 64.75,
				elsewhere_taller_pct: 82.92
			}
		});
	});

	it('counts a tied pair as one half', () => {
		const fixture: HugRecords = {
			species: [],
			countries: ['Elsewhere'],
			trees: [
				[100, 100, 0, 0, 0, 0, 400],
				[100, 100, 0, 0, 0, 0, 400],
				[200, 50, 0, 0, 0, 0, 400]
			]
		};
		const result = figures(fixture, 1);
		expect(result.all.elsewhere_wider_crown_pct).toBe(25);
		expect(result.all.elsewhere_taller_pct).toBe(75);
	});
});
