import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import facts from '../data/same_hug.json';
import {
	COLOUR_STEPS,
	growTree,
	heightAt,
	LEAF_SHAPES,
	leavesUpwards,
	metres,
	nearestLeaf,
	rampSteps,
	stack,
	thickness,
	thread,
	typical,
	type HugRecords,
	type HugSheet
} from './hug';

const read = <T>(name: string) => JSON.parse(readFileSync(`static/data/same_hug_${name}.json`, 'utf8')) as T;
const records = read<HugRecords>('trees');
const [HEIGHT, , STEP, SHAPE, SPECIES, COUNTRY, TRUNK] = [0, 1, 2, 3, 4, 5, 6];
const trees = records.trees;
const heights = trees.map((t) => t[HEIGHT]);
const inCountry = (name: string) => trees.map((_, i) => i).filter((i) => records.countries[trees[i][COUNTRY]] === name);
const ofSpecies = (latin: string, country: string) =>
	inCountry(country).filter((i) => trees[i][SPECIES] >= 0 && records.species[trees[i][SPECIES]][0] === latin);

describe('the records', () => {
	it('are all the same hug: every trunk 39 to 41 cm across', () => {
		const [lo, hi] = facts.trunk_cm;
		expect(trees.every((t) => t[TRUNK] >= lo * 10 && t[TRUNK] <= hi * 10)).toBe(true);
	});
	it('run from dry to wet, in colour steps that never go back', () => {
		for (let i = 1; i < trees.length; i++) expect(trees[i][STEP]).toBeGreaterThanOrEqual(trees[i - 1][STEP]);
		expect(trees[0][STEP]).toBe(0);
		expect(trees.at(-1)![STEP]).toBe(COLOUR_STEPS - 1);
	});
	it('draw a ring exactly where no species is recorded', () => {
		for (const t of trees) expect(t[SHAPE] === 0).toBe(t[SPECIES] === -1);
	});
	it('do not republish the climate index or any position', () => {
		expect(Object.keys(records).sort()).toEqual(['countries', 'fields', 'grain', 'species', 'trees']);
		expect(trees.every((t) => t.length === 7 && t.every(Number.isInteger))).toBe(true);
	});
});

describe('every figure the prose uses comes out of the records', () => {
	it('count, shortest, tallest and countries', () => {
		expect(facts.trees).toBe(trees.length);
		expect(facts.shortest_m * 10).toBeCloseTo(Math.min(...heights), 9);
		expect(facts.tallest_m * 10).toBeCloseTo(Math.max(...heights), 9);
		expect(heights[facts.marks.shortest]).toBe(Math.min(...heights));
		expect(heights[facts.marks.tallest]).toBe(Math.max(...heights));
		expect(new Set(trees.map((t) => t[COUNTRY])).size).toBe(facts.countries);
	});
	it('the two typical heights', () => {
		expect(facts.dry_typical_m).toBe(typical(heights.slice(0, facts.dry_trees)));
		expect(facts.elsewhere_typical_m).toBe(typical(heights.slice(facts.dry_trees)));
	});
	it('each Scots pine is the middle-height tree of its group', () => {
		for (const [mark, metres, country] of [
			[facts.marks.pine_spain, facts.pines_m.spain, 'Spain'],
			[facts.marks.pine_poland, facts.pines_m.poland, 'Poland']
		] as const) {
			const group = ofSpecies('Pinus sylvestris', country);
			expect(group).toContain(mark);
			expect(metres).toBe(heights[mark] / 10);
			expect(metres).toBe(typical(group.map((i) => heights[i])));
		}
	});
	it('holm oaks of Spain', () => {
		expect(facts.holm_oaks_spain_typical_m).toBe(typical(ofSpecies('Quercus ilex', 'Spain').map((i) => heights[i])));
	});
	it('leaf shapes, adding up to every tree', () => {
		expect(facts.leaf_shapes).toEqual(LEAF_SHAPES.map((_, k) => trees.filter((t) => t[SHAPE] === k).length));
		expect(facts.leaf_shapes.reduce((a, b) => a + b, 0)).toBe(trees.length);
	});
	it('the Wytham trees are every UK tree here, each with its name, its height and the same weather', () => {
		expect(facts.marks.wytham).toEqual(inCountry('United Kingdom'));
		expect(facts.wytham).toEqual(
			facts.marks.wytham.map((i) => ({ tree: records.species[trees[i][SPECIES]][1], height_m: heights[i] / 10 }))
		);
		expect(facts.wytham.every(({ tree }) => tree !== '')).toBe(true);
		expect(new Set(facts.marks.wytham.map((i) => trees[i][STEP])).size).toBe(1);
	});
	// Numbers in disguise (LW-8): sentences on the plate that state no figure.
	it('"more than a third of these trees are in Spain"', () => {
		const share = inCountry('Spain').length / trees.length;
		expect(share).toBeCloseTo(facts.spain_share, 4);
		expect(share).toBeGreaterThan(1 / 3);
		expect(share).toBeLessThan(0.4);
	});
	it('"rain meets half the air’s thirst", "all of it", "1½ times over"', () => {
		expect(facts.rain_over_thirst).toEqual([0.5, 1, 1.5]);
	});
	it('"people round heights to the nearest half metre"', () => {
		const spain = inCountry('Spain').map((i) => heights[i]);
		expect(spain.filter((h) => h % 5 === 0).length / spain.length).toBeGreaterThan(0.95);
	});
});

for (const name of ['wide', 'mid', 'narrow'] as const) {
	describe(`the ${name} sheet`, () => {
		const sheet = read<HugSheet>(name);
		const tree = growTree(records, sheet, 10);

		it('hangs every leaf at its own true height', () => {
			for (let i = 0; i < trees.length; i++) {
				expect(heightAt(sheet, tree.leafY[i])).toBeCloseTo(heights[i] / 10, 3);
			}
		});
		it('keeps the leaves in order, give or take a nudge, and on the sheet', () => {
			for (let i = 0; i + 400 < tree.leaves; i++) expect(tree.leafX[i + 400]).toBeGreaterThan(tree.leafX[i]);
			for (let i = 0; i < tree.leaves; i++) {
				expect(tree.leafX[i]).toBeGreaterThan(0);
				expect(tree.leafX[i]).toBeLessThan(sheet.W);
				expect(tree.leafY[i]).toBeGreaterThan(0);
			}
		});
		it('joins every leaf to the one trunk', () => {
			expect(tree.load[0]).toBe(trees.length);
			for (let i = 0; i < tree.leaves; i += 37) {
				let n = tree.hangs[i];
				let steps = 0;
				while (tree.parent[n] >= 0 && steps++ < tree.twigs) n = tree.parent[n];
				expect(n).toBe(0);
			}
		});
		it('keeps leaves close to their twigs', () => {
			for (let i = 0; i < tree.leaves; i++) {
				const twig = tree.hangs[i];
				expect(Math.hypot(tree.leafX[i] - tree.x[twig], tree.leafY[i] - tree.y[twig])).toBeLessThan(sheet.px * 1.3);
			}
		});
		it('grows outwards: every twig and leaf once, nearest the foot first', () => {
			expect(new Set(tree.twigOrder).size).toBe(tree.twigs - 1);
			expect(new Set(tree.leafOrder).size).toBe(tree.leaves);
			for (let k = 1; k < tree.twigOrder.length; k++) {
				expect(tree.reach[tree.twigOrder[k]]).toBeGreaterThanOrEqual(tree.reach[tree.twigOrder[k - 1]] - 0.07);
			}
		});
		it('puts the climate band and its marks under the leaves', () => {
			const ends = sheet.strip.map(([, x]) => x);
			expect(ends).toEqual([...ends].sort((a, b) => a - b));
			expect(ends.at(-1)).toBe(sheet.x1 * 10);
			expect(sheet.strip.map(([s]) => s)).toEqual([...new Set(trees.map((t) => t[STEP]))]);
			const [half] = sheet.cuts;
			const near = (i: number) => Math.abs(sheet.lx[i] - half) < (sheet.x1 - sheet.x0) * 10 * 0.035;
			expect(near(facts.dry_trees - 1) && near(facts.dry_trees)).toBe(true);
		});
		it('traces a route from the leaf to the foot of the trunk', () => {
			const trunk = 0.4 * sheet.px;
			for (const i of [facts.marks.pine_spain, facts.marks.pine_poland, ...facts.marks.wytham]) {
				const { line, edge } = thread(tree, i, trunk);
				expect(line.startsWith(`M${Math.round(tree.leafX[i] * 10) / 10} `)).toBe(true);
				expect(line.endsWith(`L${sheet.root[0] / 10} ${sheet.root[1] / 10}`)).toBe(true);
				expect(line.startsWith(edge)).toBe(true);
				expect(edge.length).toBeLessThan(line.length);
				expect(typeof leavesUpwards(tree, i)).toBe('boolean');
			}
		});
		it('finds the leaf under a finger', () => {
			for (const i of [0, 1129, 3659]) expect(nearestLeaf(tree, tree.leafX[i], tree.leafY[i], 20)).toBe(i);
			expect(nearestLeaf(tree, 2, 2, 20)).toBeNull();
		});
	});
}

describe('growTree refuses bad files', () => {
	const sheet = read<HugSheet>('narrow');
	it('a sheet made for different trees', () => {
		expect(() => growTree({ ...records, trees: trees.slice(1) }, sheet, 10)).toThrow(/places for/);
	});
	it('a twig that comes before its parent', () => {
		expect(() => growTree(records, { ...sheet, up: [2, ...sheet.up.slice(1)] }, 10)).toThrow(/has parent/);
	});
});

describe('small parts', () => {
	it('the trunk is drawn at its true width and thins outwards', () => {
		expect(thickness(100, 100, 5.72)).toBeCloseTo(5.72, 9);
		expect(thickness(50, 100, 5.72)).toBeLessThan(5.72);
		expect(thickness(0, 100, 5.72)).toBe(0.34);
	});
	it('stacked labels keep their order and their gap', () => {
		const out = stack([100, 101, 30, 102], 18);
		expect(out[2]).toBeLessThan(out[0]);
		expect(out[1] - out[0]).toBeGreaterThanOrEqual(18 - 1e-3);
		expect(out[3] - out[1]).toBeGreaterThanOrEqual(18 - 1e-3);
		expect(out.reduce((a, b) => a + b)).toBeCloseTo(333, 6);
	});
	it('none of the 24 mixed colours is a banned blue (DESIGN.md §2.3)', () => {
		const css = readFileSync('src/lib/styles/tokens.css', 'utf8');
		const stops = Array.from({ length: 9 }, (_, i) => css.match(new RegExp(`--ramp-dry-${i + 1}:\\s*(#[0-9A-Fa-f]{6})`))![1]);
		const steps = rampSteps(stops);
		expect(steps).toHaveLength(COLOUR_STEPS);
		for (const hex of steps) {
			const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
			const hi = Math.max(r, g, b);
			const lo = Math.min(r, g, b);
			const hue = hi === r ? ((g - b) / (hi - lo)) * 60 : hi === g ? ((b - r) / (hi - lo) + 2) * 60 : ((r - g) / (hi - lo) + 4) * 60;
			expect(hue).toBeLessThan(180);
		}
	});
	it('typical() is the median, rounded as a reader would', () => {
		expect(typical([10, 20, 30])).toBe(2);
		expect(typical([95, 95, 96, 100])).toBe(9.6);
		expect(metres(7)).toBe('7');
		expect(metres(50.6)).toBe('50.6');
	});
});
