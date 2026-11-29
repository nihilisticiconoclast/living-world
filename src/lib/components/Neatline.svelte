<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		children: Snippet;
		title?: string;
		source?: string;
		background?: 'vellum' | 'manilla' | 'cardstock';
	}

	let { children, title, source, background = 'vellum' }: Props = $props();
</script>

<div class="neatline" data-bg={background}>
	<figure class="neatline-inner">
		{#if title}
			<header class="neatline-title">{title}</header>
		{/if}
		<div class="neatline-body">
			{@render children()}
		</div>
		{#if source}
			<figcaption class="neatline-source">{source}</figcaption>
		{/if}
	</figure>
</div>

<style>
	.neatline {
		--neatline-bg: var(--paper-vellum);
		margin: 0;
		padding: 3px;
		background: var(--neatline-bg);
		border: 1.5px solid var(--border-control);
		border-radius: 2px;
	}

	.neatline[data-bg='manilla'] {
		--neatline-bg: var(--paper-manilla);
	}

	.neatline[data-bg='cardstock'] {
		--neatline-bg: var(--paper-cardstock);
	}

	.neatline-inner {
		margin: 0;
		border: 0.5px solid var(--rule-engraved);
		border-radius: 1px;
		padding: clamp(0.75rem, 1.5vw, 1.25rem);
		background: var(--neatline-bg);
	}

	.neatline-title {
		font-family: var(--font-serif);
		font-size: clamp(1.125rem, 1.07rem + 0.25vw, 1.25rem);
		font-weight: 600;
		line-height: 1.2;
		color: var(--ink-sepia);
		padding-bottom: 0.5rem;
		margin-bottom: 0.75rem;
		border-bottom: 1px solid var(--rule-engraved);
	}

	.neatline-body {
		width: 100%;
	}

	.neatline-source {
		font-family: var(--font-serif);
		font-size: clamp(0.875rem, 0.857rem + 0.094vw, 0.9375rem);
		font-weight: 400;
		line-height: 1.4;
		color: var(--ink-walnut);
		padding-top: 0.5rem;
		margin-top: 0.75rem;
		border-top: 1px solid var(--rule-engraved);
	}
</style>
