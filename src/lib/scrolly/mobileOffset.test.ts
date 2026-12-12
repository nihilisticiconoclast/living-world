import { describe, expect, it } from 'vitest';
import { mobileOffset, trackMobileOffset } from './mobileOffset';

const stageOf = (height: number) =>
	({ getBoundingClientRect: () => ({ height }) }) as unknown as Element;

describe('mobileOffset', () => {
	it('puts the trigger line just below the plate', () => {
		expect(mobileOffset(stageOf(320), 812)).toBeCloseTo((320 + 28) / 812, 6);
	});
	it('never goes above the middle-ish of the screen or below 90%', () => {
		expect(mobileOffset(stageOf(0), 812)).toBe(0.3);
		expect(mobileOffset(stageOf(2000), 812)).toBe(0.9);
	});
	it('treats a missing stage as no plate', () => {
		expect(mobileOffset(undefined, 800)).toBe(0.3);
	});
});

describe('trackMobileOffset', () => {
	it('refuses an instance without offset()', () => {
		expect(() => trackMobileOffset({}, undefined, 0.5)).toThrow(/offset\(\)/);
	});
});
