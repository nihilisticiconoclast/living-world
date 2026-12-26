import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	buildCoreIndex,
	describeGrowth,
	formatRingYear,
	parseRingDate,
	placeWideTags,
	resolveTags,
	ringSpan,
	yearAtPoint,
	type RingsDataset
} from '#lib/components/lab/rings/layout.ts';
import marks from './ring_marks.json';

const rings = JSON.parse(readFileSync('static/data/eight_thousand_rings.json', 'utf8')) as RingsDataset;
const tags = resolveTags();

describe('BC and AD year-0 numbering (year 0 is 1 BC)', () => {
	it('maps 2049 BC, 1 BC, and AD 1 accurately in both directions', () => {
		expect(parseRingDate('2049 BC')).toEqual([-2048, -2048]);
		expect(parseRingDate('1 BC')).toEqual([0, 0]);
		expect(parseRingDate('AD 1')).toEqual([1, 1]);
		expect(parseRingDate('3807 or 3806 BC')).toEqual([-3806, -3805]);
		expect(parseRingDate('AD 774 or 775')).toEqual([774, 775]);

		expect(formatRingYear(-2048)).toBe('2049 BC');
		expect(formatRingYear(0)).toBe('1 BC');
		expect(formatRingYear(1)).toBe('AD 1');
		expect(formatRingYear(-6000)).toBe('6001 BC');
		expect(formatRingYear(1979)).toBe('AD 1979');
	});

	it('derives the 28-ring count directly from the verified AD 993 and AD 1021 claims', () => {
		const storm993 = tags.find((t) => t.id === 'ring-date-solar-storm-993')!;
		const norse1021 = tags.find((t) => t.id === 'ring-date-lanse-aux-meadows')!;
		expect(norse1021.yearFrom - storm993.yearFrom).toBe(28);
	});
});

describe('position worked out twice (painter ring_marks.json vs layout.ts)', () => {
	it('matches all twelve dated ring centres on both wide and phone trays within 0.5 px', () => {
		expect(tags).toHaveLength(12);
		for (const view of ['tray', 'phone'] as const) {
			const layout = marks[view];
			const checks = marks.checks[view] as Record<string, { years: number[]; cx: number; cy: number; row: number }>;
			for (const tag of tags) {
				const expected = checks[tag.id];
				expect(expected, `missing ${tag.id} in ring_marks.checks.${view}`).toBeDefined();
				expect(expected.years).toEqual([tag.yearFrom, tag.yearTo]);
				const got = ringSpan(tag.yearFrom, tag.yearTo, rings.first_year, rings.width, layout);
				expect(got.row).toBe(expected.row);
				expect(Math.abs(got.cx - expected.cx), `${view} cx mismatch for ${tag.id}`).toBeLessThan(0.5);
				expect(Math.abs(got.cy - expected.cy), `${view} cy mismatch for ${tag.id}`).toBeLessThan(0.5);
			}
		}
	});

	it('matches AD 993 and AD 1021 centres on the close-up core within 0.5 px', () => {
		const checks = marks.checks.core as Record<string, { years: number[]; cx: number; cy: number }>;
		for (const id of ['ring-date-solar-storm-993', 'ring-date-lanse-aux-meadows'] as const) {
			const tag = tags.find((t) => t.id === id)!;
			const got = ringSpan(tag.yearFrom, tag.yearTo, rings.first_year, rings.width, marks.core);
			expect(Math.abs(got.cx - checks[id].cx)).toBeLessThan(0.5);
			expect(Math.abs(got.cy - checks[id].cy)).toBeLessThan(0.5);
		}
	});

	it('detects moving a tag along by a single ring', () => {
		const seahenge = tags.find((t) => t.id === 'ring-date-seahenge')!;
		const expected = marks.checks.tray['ring-date-seahenge'];
		const shifted = ringSpan(seahenge.yearFrom + 1, seahenge.yearTo + 1, rings.first_year, rings.width, marks.tray);
		expect(Math.abs(shifted.cx - expected.cx)).toBeGreaterThan(5);
	});
});

describe('hit testing, growth descriptions, and tag placement', () => {
	it('recovers every dated year when looking up its own painted centre', () => {
		const idx = buildCoreIndex(rings.first_year, rings.width, marks.tray);
		for (const tag of tags) {
			const r = ringSpan(tag.yearFrom, tag.yearFrom, rings.first_year, rings.width, marks.tray);
			expect(yearAtPoint(idx, r.cx, r.cy)).toBe(tag.yearFrom);
		}
		expect(yearAtPoint(idx, 100, 0)).toBeNull();
	});

	it('describes missing, narrow, normal, and wide rings in plain British English', () => {
		expect(describeGrowth(0)).toContain('missing ring');
		expect(describeGrowth(120)).toContain('very narrow');
		expect(describeGrowth(650)).toContain('narrower than normal');
		expect(describeGrowth(1000)).toContain('near normal');
		expect(describeGrowth(1430)).toContain('wider than normal');
	});

	it('places all twelve tags without pairwise box overlap at laptop widths', () => {
		const rects = tags.map((t) => ringSpan(t.yearFrom, t.yearTo, rings.first_year, rings.width, marks.tray));
		for (const [rw, rh, font] of [
			[1000, 438, 12],
			[1240, 440, 12.5],
			[1400, 612, 13.5]
		] as const) {
			const placed = placeWideTags(tags, rects, marks.tray, rw, rh, font);
			for (let i = 0; i < placed.length; i++) {
				for (let j = i + 1; j < placed.length; j++) {
					const a = placed[i];
					const b = placed[j];
					const overlapX = (a.boxW + b.boxW) / 2 - Math.abs(b.boxX - a.boxX);
					const overlapY = (a.boxH + b.boxH) / 2 - Math.abs(b.boxY - a.boxY);
					expect(overlapX > 0 && overlapY > 0, `overlap at ${rw}x${rh} between ${a.tag.id} and ${b.tag.id}`).toBe(false);
				}
			}
		}
	});
});
