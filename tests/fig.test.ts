import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import Fig from '../src/lib/components/Fig.svelte';
import { claim } from '../src/lib/data/claims.ts';

const ID = 'tropical-primary-loss-2025';

/** The visible text of a rendered <Fig>, without markup or Svelte's hydration comments. */
function figText(props: Record<string, unknown>): string {
	const { body } = render(Fig, { props: props as { id: string } });
	return body
		.replace(/<!--[^>]*-->/g, '')
		.replace(/<[^>]+>/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

describe('<Fig unit>', () => {
	it('shows the claim with its own unit by default', () => {
		const c = claim(ID)!;
		expect(figText({ id: ID })).toBe(`${c.value} ${c.unit}†`);
	});

	it('replaces only the unit text, leaving the number exactly as the claim has it', () => {
		const c = claim(ID)!;
		expect(figText({ id: ID, unit: 'million hectares' })).toBe(
			`${Number(c.value).toLocaleString('en-GB')} million hectares†`
		);
	});

	it('reads "4.3 million hectares" for the 2025 tropical loss on the page', () => {
		expect(figText({ id: ID, unit: 'million hectares' })).toBe('4.3 million hectares†');
	});

	it('still renders TODO(source) for an unknown claim, unit or not', () => {
		expect(figText({ id: 'no-such-claim', unit: 'million hectares' })).toBe('TODO(source)');
	});
});
