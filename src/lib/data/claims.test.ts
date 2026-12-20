import { describe, expect, it } from 'vitest';
import { claim, claimYear, claimYears, num, parseClaimNumber, type SourcesMap } from './claims';

const FIXTURE_SOURCES: SourcesMap = {
	'numeric-plain': {
		value: 409.9,
		unit: 't/ha',
		measure: 'AGB density (TLS estimate)',
		source: {
			title: 'Fixture Paper',
			url: 'https://example.org/paper',
			locator: 'Table 1'
		}
	},
	'numeric-commas': {
		value: '1,572',
		unit: 'km²',
		measure: 'area',
		source: {
			title: 'Fixture Area Table',
			url: 'https://example.org/area',
			locator: 'Row 4'
		}
	},
	'numeric-unicode-minus': {
		value: '−36',
		unit: '%',
		measure: 'primary forest loss',
		source: {
			title: 'Fixture Release',
			url: 'https://example.org/loss',
			locator: 'Paragraph 2'
		}
	},
	'date-claim': {
		value: '29 April 2025',
		unit: 'date',
		measure: 'event date',
		source: {
			title: 'Fixture Launch',
			url: 'https://example.org/launch',
			locator: 'Headline'
		}
	},
	'dimensions-claim': {
		value: '100 × 60',
		unit: 'km',
		measure: 'scene footprint',
		source: {
			title: 'Fixture Scene',
			url: 'https://example.org/scene',
			locator: 'Caption'
		}
	},
	'uncertainty-claim': {
		value: '870 ± 61',
		unit: 'Pg C',
		measure: 'carbon stock',
		source: {
			title: 'Fixture Stock',
			url: 'https://example.org/stock',
			locator: 'Abstract'
		}
	}
};

describe('claims helper when sources.json is absent', () => {
	it('returns null from claim() and num() for unknown ids', () => {
		expect(claim('non-existent-claim')).toBeNull();
		expect(num('non-existent-claim')).toBeNull();
	});
});

describe('claims helper with fixture map', () => {
	it('returns full Claim object for a verified entry', () => {
		const c = claim('numeric-plain', FIXTURE_SOURCES);
		expect(c).toEqual({
			id: 'numeric-plain',
			value: 409.9,
			unit: 't/ha',
			measure: 'AGB density (TLS estimate)',
			source: {
				title: 'Fixture Paper',
				url: 'https://example.org/paper',
				locator: 'Table 1'
			}
		});
	});

	it('returns null for ids missing from the fixture map', () => {
		expect(claim('missing-id', FIXTURE_SOURCES)).toBeNull();
		expect(num('missing-id', FIXTURE_SOURCES)).toBeNull();
	});

	it('parses numeric values, thousands commas, and Unicode minus', () => {
		expect(num('numeric-plain', FIXTURE_SOURCES)).toBe(409.9);
		expect(num('numeric-commas', FIXTURE_SOURCES)).toBe(1572);
		expect(num('numeric-unicode-minus', FIXTURE_SOURCES)).toBe(-36);
		expect(parseClaimNumber('43,000.5')).toBe(43000.5);
		expect(parseClaimNumber('−0.25')).toBe(-0.25);
	});

	it('throws from num() when a verified claim is not purely numeric', () => {
		expect(() => num('date-claim', FIXTURE_SOURCES)).toThrow(/not numeric/);
		expect(() => num('dimensions-claim', FIXTURE_SOURCES)).toThrow(/not numeric/);
		expect(() => num('uncertainty-claim', FIXTURE_SOURCES)).toThrow(/not numeric/);
		expect(() => parseClaimNumber(Number.NaN)).toThrow(/non-finite/);
	});
});

describe('claimYears / claimYear (P5-05: years on the page come from verified rows)', () => {
	it('reads the years named in each claim the page labels by year', () => {
		expect(claimYears('tropical-primary-loss-2025')).toEqual([2025]);
		expect(claimYears('wytham-agb-allometric')).toEqual([1968]);
		expect(claimYears('eu-sink-2010')).toEqual([2010]);
		expect(claimYears('eu-sink-2030-target')).toEqual([2030]);
		expect(claimYears('eu-sink-2030-projected')).toEqual([2030]);
	});

	it('does not read an EU-27 style count as a year, and is null or TODO when unverified', () => {
		expect(claimYears('eu-sink-2010')).not.toContain(27);
		expect(claimYears('no-such-claim')).toBeNull();
		expect(claimYear('no-such-claim')).toBe('TODO(source)');
		expect(claimYear('tropical-primary-loss-2025')).toBe('2025');
	});
});
