<script lang="ts">
	import { claim, type Claim } from '../data/claims.ts';

	interface Props {
		id: string;
		format?: (value: number | string) => string;
		/**
		 * Replaces the displayed unit with words a reader knows ("million hectares" for "Mha").
		 * Text only: the number is always the claim's own value, never rescaled here.
		 */
		unit?: string;
	}

	let { id, format, unit }: Props = $props();

	const NON_DISPLAY_UNITS = new Set(['date', 'text', 'rank', 'licence', 'constant', 'ratio']);

	function formatValue(entry: Claim): string {
		const base = format
			? format(entry.value)
			: typeof entry.value === 'number'
				? entry.value.toLocaleString('en-GB')
				: entry.value;

		if (unit) {
			return `${base}\u00a0${unit}`;
		}
		if (!entry.unit || NON_DISPLAY_UNITS.has(entry.unit)) {
			return base;
		}
		return entry.unit === '%' ? `${base}%` : `${base}\u00a0${entry.unit}`;
	}

	const entry = $derived(claim(id));
</script>

{#if entry}
	<span class="fig" data-claim-id={id}>
		{formatValue(entry)}<sup class="fig-ref"
			><a
				href={entry.source.url}
				target="_blank"
				rel="noopener noreferrer"
				title={`${entry.source.title} (${entry.source.locator})`}
				aria-label={`Source: ${entry.source.title}`}>†</a
			></sup
		>
	</span>
{:else}
	<span class="fig-todo" data-claim-id={id}>TODO(source)</span>
{/if}

<style>
	.fig-ref a {
		color: var(--ink-walnut);
		text-decoration: none;
		padding-inline-start: 0.1em;
	}

	.fig-ref a:hover {
		text-decoration: underline;
	}

	.fig-todo {
		color: var(--accent-sienna);
		font-family: var(--font-mono);
	}
</style>
