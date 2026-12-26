<script lang="ts">
	import { onMount, type Snippet } from 'svelte';

	/**
	 * An Act as a printed plate: the picture above, its caption below, nothing ever in front of the words.
	 * While the reader scrolls, the picture stays put and the caption changes, one moment at a time.
	 *
	 * With reduced motion, or on a screen too short to hold both, the moments are laid out one after
	 * another instead, each with its own picture. Without scripts, the first picture and every caption show.
	 */
	interface Props {
		id: string;
		title: string;
		/** A name for each moment. They label the progress buttons. */
		names: string[];
		step?: number;
		/** Least height the picture can live with, in px. Below it, the moments are laid out in a row. */
		least?: number;
		/** Set the title on the picture as a map cartouche, rather than on the page. */
		cartouche?: boolean;
		picture: Snippet<[step: number, still: boolean]>;
		caption: Snippet<[step: number]>;
		/** Goes under the title: a kicker, or a map's scale. */
		under?: Snippet<[step: number]>;
	}

	let {
		id,
		title,
		names,
		step = $bindable(0),
		least = 210,
		cartouche = false,
		picture,
		caption,
		under
	}: Props = $props();

	let track = $state<HTMLElement>();
	let screen = $state<HTMLElement>();
	let captions = $state<HTMLElement>();
	let head = $state<HTMLElement>();
	let still = $state(false);
	const count = $derived(names.length);

	/** The share of the track the reader has passed, 0 to 1. */
	function progress() {
		if (!track || !screen) return 0;
		const span = track.offsetHeight - screen.offsetHeight;
		return span > 0 ? Math.max(0, Math.min(1, -track.getBoundingClientRect().top / span)) : 0;
	}

	function onScroll() {
		if (still) return;
		const next = Math.min(count - 1, Math.floor(progress() * count));
		if (next !== step) step = next;
	}

	function go(i: number) {
		if (!track || !screen) return;
		if (still) {
			document.getElementById(`${id}-${i + 1}`)?.scrollIntoView({ block: 'start' });
			return;
		}
		const span = track.offsetHeight - screen.offsetHeight;
		window.scrollTo({ top: window.scrollY + track.getBoundingClientRect().top + ((i + 0.5) / count) * span, behavior: 'smooth' });
	}

	onMount(() => {
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
		let frame = 0;
		// The captions share one cell as tall as the tallest, so what is left over is the picture's.
		const judge = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				const words = (captions?.scrollHeight ?? 0) + (window.innerWidth >= 1100 ? 0 : (head?.offsetHeight ?? 0));
				still = calm.matches || (words > 0 && window.innerHeight - words < least);
				onScroll();
			});
		};
		judge();
		void document.fonts?.ready.then(judge);
		calm.addEventListener('change', judge);
		window.addEventListener('resize', judge);
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			calm.removeEventListener('change', judge);
			window.removeEventListener('resize', judge);
			window.removeEventListener('scroll', onScroll);
		};
	});
</script>

{#snippet heading()}
	<header class="head" class:is-cartouche={cartouche} bind:this={head}>
		<h2 {id}>{title}</h2>
		{#if under}{@render under(still ? 0 : step)}{/if}
	</header>
{/snippet}

<!-- data-track, -held, -picture and -caption are what scripts/browser.mjs finds a plate by. -->
<div class="track" class:is-still={still} style:--count={count} data-track={still ? undefined : id.replace('-heading', '')} bind:this={track}>
	{#if still}
		<div class="still-head">{@render heading()}</div>
		{#each names as name, i (name)}
			<figure class="moment" id="{id}-{i + 1}" data-step={i}>
				<div class="picture">{@render picture(i, true)}</div>
				<figcaption class="words">{@render caption(i)}</figcaption>
			</figure>
		{/each}
	{:else}
		<div class="screen" data-held bind:this={screen}>
			{@render heading()}
			<div class="picture" data-picture>{@render picture(step, false)}</div>
			<div class="foot">
				<nav aria-label="{title}: moments">
					{#each names as name, i (name)}
						<button
							type="button"
							class:is-on={step === i}
							class:is-done={step > i}
							aria-current={step === i ? 'step' : undefined}
							aria-label="{i + 1} of {count}: {name}"
							onclick={() => go(i)}
						></button>
					{/each}
				</nav>
				<div class="captions" bind:this={captions}>
					{#each names as name, i (name)}
						<div class="words" class:is-on={step === i} data-step={i} data-caption>{@render caption(i)}</div>
					{/each}
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.track:not(.is-still) {
		height: calc(100svh + var(--count) * 78svh);
	}

	.screen {
		position: sticky;
		top: 0;
		height: 100svh;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		overflow: clip;
	}

	.picture {
		position: relative;
		min-width: 0;
		min-height: 0;
	}

	.head {
		padding: 1.1rem clamp(1rem, 3vw, 2.75rem) 0;
		z-index: 2;
	}

	h2 {
		margin: 0;
		font-size: clamp(1.6rem, min(1.05rem + 2vw, 5.8svh), 2.75rem);
		text-wrap: balance;
		line-height: 1.04;
		letter-spacing: -0.012em;
	}

	.foot {
		padding: 0.35rem clamp(1rem, 5vw, 5rem) clamp(1rem, 3.2svh, 2.2rem);
	}

	nav {
		display: flex;
		gap: 0.1rem;
		margin-bottom: 0.15rem;
		margin-left: -0.35rem;
	}

	nav button {
		/* 44 px of touch around a thin bar */
		width: 2.75rem;
		height: 2.75rem;
		padding: 0 0.35rem;
		margin: -0.55rem 0;
		background: none;
		border: 0;
		cursor: pointer;
	}

	nav button::before {
		content: '';
		display: block;
		height: 5px;
		border: 1px solid var(--border-control);
		transition: background-color 300ms ease;
	}

	nav button.is-done::before {
		background: color-mix(in srgb, var(--border-control) 45%, transparent);
	}

	nav button.is-on::before {
		background: var(--ink-sepia);
		border-color: var(--ink-sepia);
	}

	.captions {
		display: grid;
	}

	.captions .words {
		grid-area: 1 / 1;
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 260ms ease,
			visibility 0s 260ms;
	}

	.captions .words.is-on {
		opacity: 1;
		visibility: visible;
		transition: opacity 380ms ease 140ms;
	}

	.words :global(p) {
		margin: 0;
		max-width: 44em;
		font-family: var(--font-serif);
		font-size: clamp(1.14rem, 0.95rem + 0.75vw, 1.62rem);
		font-weight: 500;
		line-height: 1.4;
		text-wrap: pretty;
	}

	.words :global(strong) {
		font-weight: 700;
		color: var(--accent-sienna);
	}

	.words :global(p.note) {
		margin-top: 0.5rem;
		font-family: var(--font-sans);
		font-size: 0.9rem;
		font-weight: 400;
		line-height: 1.45;
		color: var(--ink-walnut);
		max-width: 60em;
	}

	@media (min-width: 760px) {
		.foot {
			display: grid;
			justify-items: center;
			text-align: center;
		}

		nav {
			margin-left: 0;
		}

		.captions .words {
			display: grid;
			justify-items: center;
		}

		.words :global(p) {
			text-wrap: balance;
		}
	}

	/* Room beside the picture's middle: the title moves onto the picture's empty corner. */
	@media (min-width: 1100px) {
		.screen {
			grid-template-rows: minmax(0, 1fr) auto;
		}

		.screen .head {
			position: absolute;
			top: 0;
			left: 0;
			max-width: 46%;
			pointer-events: none;
		}
	}

	/* On a map, the title sits in a cartouche: a ruled paper panel, as on an atlas sheet. */
	@media (min-width: 1100px) {
		.screen .head.is-cartouche {
			top: 1.5rem;
			left: clamp(1rem, 2vw, 1.6rem);
			max-width: 44%;
			padding: 0.85rem 1.5rem 0.95rem;
			background: var(--paper-manilla);
			border: 1.5px solid var(--ink-walnut);
			outline: 1px solid var(--ink-walnut);
			outline-offset: -6px;
		}

		.screen .head.is-cartouche h2 {
			font-size: clamp(1.5rem, min(0.9rem + 1.55vw, 4.3svh), 2.5rem);
		}
	}

	.is-still .moment {
		margin: 0;
		padding-bottom: 2.5rem;
	}

	.is-still .picture {
		height: clamp(260px, 52vw, 640px);
	}

	.is-still .moment .words {
		padding: 0.75rem clamp(1rem, 5vw, 5rem) 0;
	}

	@media (scripting: none) {
		.track:not(.is-still) {
			height: auto;
		}

		.screen {
			position: static;
			height: auto;
			overflow: visible;
		}

		.screen .picture {
			height: clamp(260px, 52vw, 640px);
		}

		.captions .words {
			grid-area: auto;
			opacity: 1;
			visibility: visible;
			margin-bottom: 1rem;
		}

		nav {
			display: none;
		}
	}
</style>
