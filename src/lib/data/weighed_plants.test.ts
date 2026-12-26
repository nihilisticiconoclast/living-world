import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type PlantRow = [number, number, number, number, number, number, number, number, number];
type PlantData = {
	grain: string;
	fields: string[];
	species: string[];
	studies: string[];
	plants: PlantRow[];
};
type ClassFigures = {
	from_g: number;
	to_g: number | null;
	plants: number;
	studies: number;
	leaf: number;
	stem: number;
	root: number;
};
type Facts = {
	generated_by: string;
	plants: number;
	species: number;
	studies: number;
	lightest_g: number;
	heaviest_kg: number;
	classes: ClassFigures[];
};

const data = JSON.parse(readFileSync('static/data/weighed_plants.json', 'utf8')) as PlantData;
const facts = JSON.parse(readFileSync('src/lib/data/weighed_plants.json', 'utf8')) as Facts;
const [TOTAL, LEAF, STEM, ROOT, , GROWN, SPECIES, STUDY, HEIGHT] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const BOUNDS: Array<readonly [number, number | null]> = [
	[0, 0.01],
	[0.01, 0.1],
	[0.1, 1],
	[1, 10],
	[10, 100],
	[100, 1000],
	[1000, 10000],
	[10000, 100000],
	[100000, null]
];

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentage(values: number[]): number {
	return Number((median(values) / 10).toFixed(2));
}

function expectedClasses(): ClassFigures[] {
	return BOUNDS.map(([from_g, to_g]) => {
		const group = data.plants.filter(
			(row) => row[TOTAL] >= from_g && (to_g === null || row[TOTAL] < to_g)
		);
		return {
			from_g,
			to_g,
			plants: group.length,
			studies: new Set(group.map((row) => row[STUDY])).size,
			leaf: percentage(group.map((row) => row[LEAF])),
			stem: percentage(group.map((row) => row[STEM])),
			root: percentage(group.map((row) => row[ROOT]))
		};
	});
}

describe('weighed plants data', () => {
	it('recomputes the summary counts and extremes from the plant rows', () => {
		expect(facts.generated_by).toBe('pipeline/weighed_plants.py');
		expect(facts.plants).toBe(data.plants.length);
		expect(facts.species).toBe(data.species.length);
		expect(facts.studies).toBe(data.studies.length);
		expect(facts.lightest_g).toBe(data.plants[0][TOTAL]);
		expect(facts.heaviest_kg).toBe(data.plants[data.plants.length - 1][TOTAL] / 1000);
		expect(data.plants).toHaveLength(8641);
		expect(data.species).toHaveLength(256);
		expect(data.studies).toHaveLength(65);
		expect(data.plants.filter((row) => row[GROWN] === 2)).toHaveLength(11);
		expect(data.plants.filter((row) => row[HEIGHT] === -1)).toHaveLength(829);
	});

	it('recomputes every size-class figure from total_g as written', () => {
		expect(facts.classes).toEqual(expectedClasses());
		expect(facts.classes.map((row) => [row.plants, row.studies, row.leaf, row.stem, row.root])).toEqual([
			[51, 3, 36.8, 30, 28.6],
			[454, 10, 38.35, 27.45, 30.45],
			[2485, 21, 39.7, 24.5, 31.9],
			[3456, 29, 37.6, 28.4, 29.9],
			[1218, 26, 32, 36.2, 29.9],
			[268, 23, 19.65, 45.85, 32],
			[273, 30, 12.4, 60.9, 20.5],
			[287, 31, 6.9, 73.7, 19.4],
			[149, 16, 3.2, 79.7, 16.7]
		]);
	});

	it('keeps every share non-negative, integral and summing to 1,000', () => {
		expect(
			data.plants.every((row) => {
				const shares = [row[LEAF], row[STEM], row[ROOT]];
				return shares.every((share) => Number.isInteger(share) && share >= 0) &&
					shares.reduce((sum, share) => sum + share, 0) === 1000;
			})
		).toBe(true);
	});

	it('keeps the rows in nondecreasing total_g order', () => {
		expect(data.plants.every((row, index) => index === 0 || data.plants[index - 1][TOTAL] <= row[TOTAL])).toBe(true);
	});

	it('matches the independent reference rows and schema', () => {
		expect(data.fields).toEqual(['total_g', 'leaf', 'stem', 'root', 'conifer', 'grown', 'species', 'study', 'height_cm']);
		expect(data.plants.every((row) => row.length === data.fields.length)).toBe(true);
		expect(data.plants[0].slice(0, 4)).toEqual([0.001, 700, 100, 200]);
		expect(data.species[data.plants[0][SPECIES]]).toBe('Betula papyrifera');
		expect(data.plants[4320].slice(0, 4)).toEqual([1.998, 203, 588, 209]);
		expect(data.species[data.plants[4320][SPECIES]]).toBe('Fagus grandifolia');
		expect(data.plants[data.plants.length - 1].slice(0, 4)).toEqual([3932000, 10, 862, 128]);
		expect(data.species[data.plants[data.plants.length - 1][SPECIES]]).toBe('Acer saccharum');
		expect(data.plants[data.plants.length - 1][HEIGHT]).toBe(2830);
		expect(data.plants.every((row) => row[SPECIES] >= 0 && row[SPECIES] < data.species.length)).toBe(true);
		expect(data.plants.every((row) => row[STUDY] >= 0 && row[STUDY] < data.studies.length)).toBe(true);
	});
});
