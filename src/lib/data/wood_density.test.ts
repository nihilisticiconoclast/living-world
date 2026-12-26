import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import facts from './wood_density.json';

interface WoodDensityFile {
	grain: string;
	density: number[];
	kind: string;
}

interface WoodNamesFile {
	grain: string;
	genera: string[];
	genus: number[];
	epithet: string[];
}

const densities = JSON.parse(readFileSync('static/data/wood_density.json', 'utf8')) as WoodDensityFile;
const names = JSON.parse(readFileSync('static/data/wood_names.json', 'utf8')) as WoodNamesFile;

const speciesName = (file: WoodNamesFile, index: number): string => {
	const g = file.genera[file.genus[index]];
	const e = file.epithet[index];
	return e ? `${g} ${e}` : g;
};

const buildNameIndex = (file: WoodNamesFile): Map<string, number> => {
	const map = new Map<string, number>();
	for (let i = 0; i < file.genus.length; i++) {
		map.set(speciesName(file, i), i);
	}
	return map;
};

const median = (sorted: number[]): number => {
	const mid = sorted.length / 2;
	return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[Math.floor(mid)];
};

const nameIndex = buildNameIndex(names);

describe('static/data/wood_density.json and wood_names.json structure', () => {
	it('have matching lengths, valid kinds, and sorted genera', () => {
		expect(Object.keys(densities).sort()).toEqual(['density', 'grain', 'kind']);
		expect(Object.keys(names).sort()).toEqual(['epithet', 'genera', 'genus', 'grain']);
		expect(densities.density).toHaveLength(facts.species);
		expect(densities.kind).toHaveLength(facts.species);
		expect(names.genus).toHaveLength(facts.species);
		expect(names.epithet).toHaveLength(facts.species);
		expect(nameIndex.size).toBe(facts.species);

		expect(densities.density.every((d) => Number.isInteger(d) && d > 0)).toBe(true);
		expect(/^[bcn]+$/.test(densities.kind)).toBe(true);

		for (let i = 1; i < names.genera.length; i++) {
			expect(names.genera[i - 1] < names.genera[i]).toBe(true);
		}
		expect(names.genus.every((g) => Number.isInteger(g) && g >= 0 && g < names.genera.length)).toBe(
			true
		);
	});

	it('are ordered lightest first, then alphabetically by species name within ties', () => {
		for (let i = 1; i < densities.density.length; i++) {
			const prevD = densities.density[i - 1];
			const currD = densities.density[i];
			expect(currD).toBeGreaterThanOrEqual(prevD);
			if (currD === prevD) {
				expect(speciesName(names, i - 1) < speciesName(names, i)).toBe(true);
			}
		}
	});
});

describe('every figure in src/lib/data/wood_density.json is recomputed from the two files', () => {
	it('recomputes species count, kind counts, and lightest / heaviest species', () => {
		let b = 0;
		let c = 0;
		let n = 0;
		for (const ch of densities.kind) {
			if (ch === 'b') b++;
			else if (ch === 'c') c++;
			else if (ch === 'n') n++;
		}
		expect(facts.kinds).toEqual({ broadleaf: b, conifer: c, neither: n });
		expect(b + c + n).toBe(facts.species);

		expect(speciesName(names, 0)).toBe(facts.lightest.name);
		expect(densities.density[0]).toBe(facts.lightest.density);
		expect(densities.kind[0]).toBe(facts.lightest.kind);

		const last = densities.density.length - 1;
		expect(speciesName(names, last)).toBe(facts.heaviest.name);
		expect(densities.density[last]).toBe(facts.heaviest.density);
		expect(densities.kind[last]).toBe(facts.heaviest.kind);
	});

	it('recomputes sinking count and one-in-N ratio', () => {
		const sink = densities.density.filter((d) => d > 1000).length;
		expect(facts.sink.count).toBe(sink);
		expect(facts.sink.one_in).toBe(Math.round((densities.density.length / sink) * 10) / 10);
	});

	it('recomputes median seasoned density for each kind', () => {
		const byKind: Record<'b' | 'c' | 'n', number[]> = { b: [], c: [], n: [] };
		for (let i = 0; i < densities.density.length; i++) {
			byKind[densities.kind[i] as 'b' | 'c' | 'n'].push(densities.density[i]);
		}
		expect(facts.median_density).toEqual({
			broadleaf: median(byKind.b),
			conifer: median(byKind.c),
			neither: median(byKind.n)
		});
	});

	it('recomputes the share of broadleaves lighter than Scots pine', () => {
		const scotsIdx = nameIndex.get('Pinus sylvestris');
		expect(scotsIdx).toBeDefined();
		const scotsDensity = densities.density[scotsIdx!];
		let broadleaves = 0;
		let lighter = 0;
		for (let i = 0; i < densities.density.length; i++) {
			if (densities.kind[i] === 'b') {
				broadleaves++;
				if (densities.density[i] < scotsDensity) lighter++;
			}
		}
		expect(facts.broadleaves_lighter_than_scots_pine.scots_pine_density).toBe(scotsDensity);
		expect(facts.broadleaves_lighter_than_scots_pine.count).toBe(lighter);
		expect(facts.broadleaves_lighter_than_scots_pine.share).toBeCloseTo(lighter / broadleaves, 4);
	});

	it('looks up balsa, box, lignum vitae, and all 15 named woods in alignment across both files', () => {
		for (const wood of Object.values(facts.woods)) {
			const idx = nameIndex.get(wood.name);
			expect(idx, `missing ${wood.name} in wood_names.json`).toBeDefined();
			expect(densities.density[idx!], `density mismatch for ${wood.name}`).toBe(wood.density);
			expect(densities.kind[idx!], `kind mismatch for ${wood.name}`).toBe(wood.kind);
			expect(Math.round(wood.seasoned * 1000)).toBe(wood.density);
		}
	});
});
