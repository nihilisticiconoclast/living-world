<script lang="ts">
	import { claim } from '../data/claims.ts';

	/** The † that links a sentence to the verified claim behind it, for figures worked out from claims. */
	let { ids }: { ids: string | string[] } = $props();
	const sources = $derived((Array.isArray(ids) ? ids : [ids]).map((id) => ({ id, entry: claim(id) })));
</script>

<span class="cite"
	>{#each sources as { id, entry } (id)}{#if entry}<sup
				><a
					href={entry.source.url}
					target="_blank"
					rel="noopener noreferrer"
					title={`${entry.source.title} (${entry.source.locator})`}
					aria-label={`Source: ${entry.source.title}`}>†</a
				></sup
			>{:else}<span class="todo">TODO(source)</span>{/if}{/each}</span
>

<style>
	.cite {
		white-space: nowrap;
	}

	a {
		color: var(--ink-walnut);
		text-decoration: none;
		padding-inline: 0.08em;
	}

	a:hover {
		color: var(--ink-walnut);
		text-decoration: underline;
	}

	.todo {
		color: var(--accent-sienna);
		font-family: var(--font-mono);
	}
</style>
