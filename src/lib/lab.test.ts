import { describe, expect, it } from 'vitest';
import { describePlate } from './lab.ts';

describe('describePlate', () => {
	it('turns a capitalised filename into a name and address', () => {
		expect(describePlate('SeenFromAbove.svelte')).toEqual({
			name: 'Seen from above',
			address: 'seen-from-above'
		});
	});

	it('keeps a single-word plate name intact', () => {
		expect(describePlate('Oak.svelte')).toEqual({ name: 'Oak', address: 'oak' });
	});

	it('separates letters and digits in both outputs', () => {
		expect(describePlate('Rings8000.svelte')).toEqual({
			name: 'Rings 8000',
			address: 'rings-8000'
		});
	});

	it('uses only the filename from a glob path', () => {
		expect(describePlate('/src/lib/components/lab/SeenFromAbove.svelte')).toEqual({
			name: 'Seen from above',
			address: 'seen-from-above'
		});
	});

	it('turns separators and acronym boundaries into readable words', () => {
		expect(describePlate('GPS_map-2.svelte')).toEqual({
			name: 'Gps map 2',
			address: 'gps-map-2'
		});
	});
});
