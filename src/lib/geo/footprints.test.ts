import { geoArea, geoEqualEarth, geoMercator } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import {
	assertValidWinding,
	disc,
	localAreaScale,
	moveTo,
	rect,
	trueAreaKm2,
	type FootprintFeature,
	type LonLat
} from './footprints';

// Fixture constant for unit tests (not a page figure).
const TEST_EARTH_RADIUS_KM = 6371;
const HEMISPHERE_SR = 2 * Math.PI;

function relativeError(actual: number, expected: number): number {
	return Math.abs(actual - expected) / Math.abs(expected);
}

describe('disc() and rect() spherical area and winding', () => {
	const testAreasKm2 = [6_000, 43_000, 500_000];

	for (const targetArea of testAreasKm2) {
		it(`builds a 64-vertex disc within 0.1% of ${targetArea.toLocaleString('en-GB')} km²`, () => {
			const feature = disc([-63, -8], targetArea, TEST_EARTH_RADIUS_KM);
			expect(feature.geometry.coordinates[0]).toHaveLength(65);
			expect(geoArea(feature)).toBeLessThan(HEMISPHERE_SR);

			const computed = trueAreaKm2(feature, TEST_EARTH_RADIUS_KM);
			expect(relativeError(computed, targetArea)).toBeLessThan(0.001);
		});
	}

	it('builds a 16-vertices-per-side equal-area rectangle within 0.1% of target area', () => {
		const feature = rect([-60, 2], 100, 60, TEST_EARTH_RADIUS_KM);
		expect(feature.geometry.coordinates[0]).toHaveLength(65);
		expect(geoArea(feature)).toBeLessThan(HEMISPHERE_SR);

		const computed = trueAreaKm2(feature, TEST_EARTH_RADIUS_KM);
		expect(relativeError(computed, 6_000)).toBeLessThan(0.001);
	});

	it('throws when a ring has reversed winding (geoArea >= 2π)', () => {
		const valid = disc([0, 0], 43_000, TEST_EARTH_RADIUS_KM);
		const reversed: FootprintFeature = {
			...valid,
			geometry: {
				type: 'Polygon',
				coordinates: [[...valid.geometry.coordinates[0]].reverse()]
			}
		};

		expect(geoArea(reversed)).toBeGreaterThan(HEMISPHERE_SR);
		expect(() => assertValidWinding(reversed)).toThrow(/winding/i);
		expect(() => trueAreaKm2(reversed, TEST_EARTH_RADIUS_KM)).toThrow(/winding/i);
		expect(() => moveTo(reversed, [0, 0], [-1.5, 52.5])).toThrow(/winding/i);
	});
});

describe('moveTo() rigid sphere rotation', () => {
	const origin: LonLat = [-63, -8];
	const britain: LonLat = [-1.5, 52.5];

	it('preserves disc trueAreaKm2 within 0.01% from Amazon (-63, -8) to Britain (-1.5, 52.5)', () => {
		const original = disc(origin, 43_000, TEST_EARTH_RADIUS_KM);
		const moved = moveTo(original, origin, britain);

		expect(geoArea(moved)).toBeLessThan(HEMISPHERE_SR);
		const areaBefore = trueAreaKm2(original, TEST_EARTH_RADIUS_KM);
		const areaAfter = trueAreaKm2(moved, TEST_EARTH_RADIUS_KM);
		expect(relativeError(areaAfter, areaBefore)).toBeLessThan(0.0001);
	});

	it('preserves rect trueAreaKm2 within 0.01% from Amazon (-63, -8) to Britain (-1.5, 52.5)', () => {
		const original = rect(origin, 100, 60, TEST_EARTH_RADIUS_KM);
		const moved = moveTo(original, origin, britain);

		expect(geoArea(moved)).toBeLessThan(HEMISPHERE_SR);
		const areaBefore = trueAreaKm2(original, TEST_EARTH_RADIUS_KM);
		const areaAfter = trueAreaKm2(moved, TEST_EARTH_RADIUS_KM);
		expect(relativeError(areaAfter, areaBefore)).toBeLessThan(0.0001);
	});

	it('handles antimeridian crossing at (179.5, 0) within 0.01% area error and geoArea < 2π', () => {
		const original = disc([0, 0], 43_000, TEST_EARTH_RADIUS_KM);
		const moved = moveTo(original, [0, 0], [179.5, 0]);

		expect(geoArea(moved)).toBeLessThan(HEMISPHERE_SR);
		const areaBefore = trueAreaKm2(original, TEST_EARTH_RADIUS_KM);
		const areaAfter = trueAreaKm2(moved, TEST_EARTH_RADIUS_KM);
		expect(relativeError(areaAfter, areaBefore)).toBeLessThan(0.0001);
	});
});

describe('localAreaScale()', () => {
	it('matches Mercator 1/cos²(51.5°) ≈ 2.58 within 1%', () => {
		const projection = geoMercator();
		const k = localAreaScale(projection, [0, 51.5], TEST_EARTH_RADIUS_KM);
		const expected = 1 / Math.cos((51.5 * Math.PI) / 180) ** 2;
		expect(relativeError(k, expected)).toBeLessThan(0.01);
	});

	it('returns ≈ 1 within 1% for Equal Earth at (0, 51.5) and (100, -40)', () => {
		const projection = geoEqualEarth();
		const kLondon = localAreaScale(projection, [0, 51.5], TEST_EARTH_RADIUS_KM);
		const kSouth = localAreaScale(projection, [100, -40], TEST_EARTH_RADIUS_KM);

		expect(relativeError(kLondon, 1)).toBeLessThan(0.01);
		expect(relativeError(kSouth, 1)).toBeLessThan(0.01);
	});
});
