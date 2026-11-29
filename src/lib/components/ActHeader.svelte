<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A scrollytelling Act's heading. It pins to the top of the screen with the Act's
	 * plate (the plate pins at `top: var(--act-head)` below it), so heading and plate
	 * arrive together and stay in shot. The step bar counts this Act's steps only.
	 */
	interface Props {
		id: string;
		title: string;
		step: number;
		count: number;
		reducedMotion: boolean;
		onGo: (index: number) => void;
		height?: number;
		lastLabel?: string;
		children: Snippet;
	}

	let {
		id,
		title,
		step,
		count,
		reducedMotion,
		onGo,
		height = $bindable(0),
		lastLabel = 'Your turn',
		children
	}: Props = $props();
</script>

<header class="act-header" class:is-static={reducedMotion} bind:clientHeight={height}>
	<div class="act-head-text">
		<h2 {id}>{title}</h2>
		<div class="act-lead">{@render children()}</div>
	</div>
	{#if !reducedMotion}
		<nav class="progress" aria-label={`${title}: steps`}>
			<ol>
				{#each Array.from({ length: count }, (_, i) => i) as i (i)}
					<li>
						<button
							type="button"
							class="progress-dot"
							class:is-active={step === i}
							class:is-done={step > i}
							aria-current={step === i ? 'step' : undefined}
							aria-label={`Go to step ${i + 1} of ${count}`}
							onclick={() => onGo(i)}
						></button>
					</li>
				{/each}
			</ol>
			<span class="progress-text">
				{#if step < count - 1}{step + 1} of {count} · scroll on{:else}{lastLabel}{/if}
			</span>
		</nav>
	{/if}
</header>

<style>
	.act-header {
		position: sticky;
		top: 0;
		z-index: 3;
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1.5rem;
		padding: 1rem 0 0.9rem;
		background: var(--paper-manilla);
		border-bottom: 1px solid var(--rule-engraved);
		margin-bottom: 1rem;
	}

	.act-header.is-static {
		position: static;
	}

	h2 {
		margin-bottom: 0.25em;
	}

	.act-lead :global(p) {
		margin-bottom: 0;
		max-width: 62ch;
	}

	.progress {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.4rem;
	}

	.progress ol {
		display: flex;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.progress-dot {
		width: 1.5rem;
		height: 0.4rem;
		padding: 0;
		background: transparent;
		border: 1px solid var(--border-control);
		border-radius: 0;
		cursor: pointer;
		transition: background-color 300ms ease;
	}

	.progress-dot::after {
		/* a taller, invisible touch target */
		content: '';
		display: block;
		margin: -0.8rem 0;
		height: 2rem;
	}

	.progress-dot.is-done {
		background: color-mix(in srgb, var(--border-control) 45%, transparent);
	}

	.progress-dot.is-active {
		background: var(--ink-sepia);
		border-color: var(--ink-sepia);
	}

	.progress-dot:focus-visible {
		outline: 2px solid var(--accent-moss);
		outline-offset: 2px;
	}

	.progress-text {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: var(--ink-walnut);
	}

	@media (max-width: 767px) {
		.act-header {
			position: static;
			flex-direction: column;
			align-items: flex-start;
		}
	}
</style>
