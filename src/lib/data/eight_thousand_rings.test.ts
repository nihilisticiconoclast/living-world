import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import facts from './eight_thousand_rings.json';

interface RingsDataset {
	grain: string;
	first_year: number;
	width: number[];
	samples: number[];
}

const rings = JSON.parse(readFileSync('static/data/eight_thousand_rings.json', 'utf8')) as RingsDataset;

const formatYear = (year: number): string => (year <= 0 ? `${1 - year} BC` : `AD ${year}`);

const ringAt = (year: number) => {
	const index = year - rings.first_year;
	return {
		year,
		label: formatYear(year),
		width: rings.width[index],
		samples: rings.samples[index]
	};
};

describe('static/data/eight_thousand_rings.json structure', () => {
	it('has the expected schema and states that year 0 is 1 BC in grain', () => {
		expect(Object.keys(rings).sort()).toEqual(['first_year', 'grain', 'samples', 'width']);
		expect(rings.grain).toMatch(/year 0 is 1 BC/i);
		expect(rings.first_year).toBe(-6000);
		expect(rings.width).toHaveLength(7980);
		expect(rings.samples).toHaveLength(7980);
		expect(rings.width.every((w) => Number.isInteger(w) && w >= 0)).toBe(true);
		expect(rings.samples.every((s) => Number.isInteger(s) && s > 0)).toBe(true);
	});

	it('matches the oracle edge widths and total sum', () => {
		expect(rings.width.slice(0, 8)).toEqual([1345, 1077, 1545, 1319, 1413, 1069, 489, 1171]);
		expect(rings.width.slice(-3)).toEqual([1471, 1444, 1160]);
		expect(rings.width.reduce((acc, w) => acc + w, 0)).toBe(7954753);
	});

	it('places 2049 BC at file year -2048 with width 1.207 (year 0 = 1 BC check)', () => {
		const record = ringAt(-2048);
		expect(record.label).toBe('2049 BC');
		expect(record.width).toBe(1207);
		expect(record).toEqual(facts.reference_2049_bc);
	});
});

describe('every figure in src/lib/data/eight_thousand_rings.json is recomputed from the rings', () => {
	it('recomputes year count, first year, last year, and sum', () => {
		const lastYear = rings.first_year + rings.width.length - 1;
		expect(facts.years).toBe(rings.width.length);
		expect(facts.first_year).toEqual(ringAt(rings.first_year));
		expect(facts.last_year).toEqual(ringAt(lastYear));
		expect(facts.sum_thousandths).toBe(rings.width.reduce((acc, w) => acc + w, 0));
	});

	it('recomputes the widest ring and its sample count', () => {
		const maxWidth = Math.max(...rings.width);
		const indices = rings.width.flatMap((w, i) => (w === maxWidth ? [i] : []));
		expect(indices).toHaveLength(1);
		expect(facts.widest).toEqual(ringAt(rings.first_year + indices[0]));
		expect(facts.widest.year).toBe(-3816);
		expect(facts.widest.width).toBe(1908);
	});

	it('recomputes every zero-width year and the two next narrowest rings', () => {
		const zeroYears = rings.width.flatMap((w, i) => (w === 0 ? [ringAt(rings.first_year + i)] : []));
		expect(facts.zero_width).toEqual(zeroYears);
		expect(zeroYears).toHaveLength(1);
		expect(zeroYears[0].year).toBe(-4606);

		const nonzero = rings.width
			.map((w, i) => ({ w, year: rings.first_year + i }))
			.filter(({ w }) => w > 0)
			.sort((a, b) => a.w - b.w || a.year - b.year);
		expect(facts.next_narrowest).toEqual(nonzero.slice(0, 2).map(({ year }) => ringAt(year)));
		expect(facts.next_narrowest.map((r) => [r.year, r.width])).toEqual([
			[-5371, 2],
			[-1498, 3]
		]);
	});

	it('recomputes the count of years under 0.2', () => {
		const under02 = rings.width.filter((w) => w < 200).length;
		expect(facts.under_0_2).toBe(under02);
		expect(under02).toBe(121);
	});

	it('recomputes sample-depth summary statistics', () => {
		const sorted = [...rings.samples].sort((a, b) => a - b);
		const mid = sorted.length / 2;
		const median =
			sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[Math.floor(mid)];
		expect(facts.samples).toEqual({
			min: sorted[0],
			median,
			max: sorted[sorted.length - 1],
			under_10: rings.samples.filter((s) => s < 10).length
		});
	});
});
