<script lang="ts">
	import OpeningPlate from '#lib/components/OpeningPlate.svelte';
	import Act2BusScale from '#lib/components/acts/Act2BusScale.svelte';
	import Act3TrueSizeDrag from '#lib/components/acts/Act3TrueSizeDrag.svelte';
	import Fig from '#lib/components/Fig.svelte';
	import { onMount } from 'svelte';

	type TunnelFigureApi = {
		tunnelFigureSVG: (seed: string | null, opts?: { variant?: string }) => string;
		placeDoodle: (el: HTMLElement) => void;
	};

	let mark = $state<HTMLElement>();
	let markFoot = $state<HTMLElement>();
	let doodle = $state<HTMLElement>();

	// The house signature: the fixed mark in masthead and footer, and this page's
	// own seeded doodle in the margin. tunnel-figure.js is linked (deferred) in app.html.
	onMount(() => {
		let tries = 0;
		const mount = () => {
			const tf = (window as unknown as { TunnelFigure?: TunnelFigureApi }).TunnelFigure;
			if (!tf) {
				if (++tries < 40) window.setTimeout(mount, 100);
				return;
			}
			const logo = tf.tunnelFigureSVG(null, { variant: 'mark' });
			if (mark) mark.innerHTML = logo;
			if (markFoot) markFoot.innerHTML = logo;
			if (doodle) {
				doodle.innerHTML = tf.tunnelFigureSVG('living-world/heartwood', { variant: 'doodle' });
				tf.placeDoodle(doodle);
			}
		};
		mount();
	});
</script>

<svelte:head>
	<title>Heartwood · weighing the world's forests from space</title>
	<meta
		name="description"
		content="An illustrated atlas of how much the world's forests weigh, and how a radar satellite is learning to measure it."
	/>
</svelte:head>

<header class="masthead">
	<span class="sig" bind:this={mark}></span>
	<span class="masthead-name">Heartwood</span>
	<span class="masthead-meta">An atlas of forest weight · working draft</span>
</header>

<section class="hero" aria-labelledby="title">
	<div class="hero-text">
		<p class="eyebrow">Weighing the world's forests from space</p>
		<h1 id="title">Heartwood</h1>
		<p class="lede">
			A tree in Borneo stands taller than the Elizabeth Tower. Now a radar satellite
			<Fig id="biomass-orbit-altitude" /> overhead is learning to weigh the forest around it.
		</p>
		<p class="sublede">
			This atlas is about that measurement: how much the world's forests weigh, why we have been getting it
			wrong, and what changes once we can see through the leaves.
		</p>
		<a class="begin" href="#act2-heading">Begin</a>
	</div>

	<div class="hero-plate">
		<OpeningPlate />
	</div>
</section>

<div class="doodle" bind:this={doodle}></div>

<section class="act-wrap">
	<Act2BusScale />
</section>

<section class="act-wrap">
	<Act3TrueSizeDrag />
</section>

<footer class="colophon">
	<span class="sig sig-foot" bind:this={markFoot}></span>
	<p>
		Heartwood is a working draft. Every figure on the page comes from a checked source, linked from its †. The
		opening plate is concept art and will be replaced by final layered artwork.
	</p>
</footer>

<style>
	.masthead {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.9rem clamp(1rem, 3vw, 3rem);
		border-bottom: 1px solid var(--rule-engraved);
	}
	.sig {
		display: block;
		width: 3.25rem;
		line-height: 0;
	}
	.sig :global(svg) {
		width: 100%;
		height: auto;
		display: block;
	}
	.sig-foot {
		flex: none;
		width: 2.5rem;
	}
	.masthead-name {
		font-family: var(--font-serif);
		font-size: 1.2rem;
		font-weight: 560;
	}
	.masthead-meta {
		margin-left: auto;
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: var(--ink-walnut);
	}

	.hero {
		display: grid;
		grid-template-columns: minmax(19rem, 0.85fr) minmax(0, 1.75fr);
		align-items: stretch;
		min-height: calc(100svh - 4rem);
		border-bottom: 1px solid var(--rule-engraved);
	}
	.hero-text {
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: clamp(2rem, 5vw, 5rem) clamp(1.25rem, 3vw, 3.5rem);
	}
	.eyebrow {
		margin: 0 0 1.2rem;
		font-family: var(--font-mono);
		font-size: 0.85rem;
		letter-spacing: 0.04em;
		color: var(--ink-walnut);
	}
	h1 {
		margin: 0 0 1.75rem;
		font-family: var(--font-serif);
		font-size: clamp(3rem, 0.6rem + 4.4vw, 8rem);
		font-weight: 560;
		line-height: 0.92;
		letter-spacing: -0.025em;
		font-variation-settings: 'opsz' 144;
		color: var(--ink-sepia);
	}
	.lede {
		margin: 0 0 1.1rem;
		max-width: 30ch;
		font-family: var(--font-serif);
		font-size: clamp(1.3rem, 1rem + 0.9vw, 1.85rem);
		line-height: 1.3;
		font-weight: 420;
		color: var(--ink-sepia);
	}
	.sublede {
		max-width: 40ch;
		font-size: 1.05rem;
		color: var(--ink-walnut);
	}
	.begin {
		align-self: flex-start;
		margin-top: 1rem;
		padding: 0.75rem 1.4rem;
		font-family: var(--font-sans);
		font-size: 1rem;
		text-decoration: none;
		color: var(--paper-vellum);
		background: var(--accent-sienna);
		border: 1px solid var(--accent-sienna);
		border-radius: 0;
	}
	.begin::after {
		content: '  ↓';
	}
	.begin:hover {
		opacity: 0.92;
		color: var(--paper-vellum);
	}

	.hero-plate {
		display: flex;
		align-items: center;
		background: var(--paper-vellum);
	}
	.hero-plate > :global(*) {
		flex: 1 1 auto;
		min-width: 0;
	}
	:global(sup) {
		line-height: 0;
	}

	.act-wrap {
		padding: clamp(3rem, 7vw, 7rem) clamp(1rem, 3vw, 3rem) 0;
		max-width: 120rem;
		margin-inline: auto;
	}

	.colophon {
		display: flex;
		gap: 1.25rem;
		align-items: flex-start;
		margin-top: clamp(3rem, 6vw, 6rem);
		padding: 1.5rem clamp(1rem, 3vw, 3rem) 3rem;
		border-top: 1px solid var(--rule-engraved);
	}
	.colophon p {
		max-width: 70ch;
		font-size: 0.9rem;
		color: var(--ink-walnut);
	}


	@media (max-width: 600px) {
		.masthead-meta {
			display: none;
		}
	}

	@media (max-width: 960px) {
		.hero {
			grid-template-columns: 1fr;
			min-height: 0;
		}
		.hero-text {
			padding-bottom: 1.5rem;
		}
	}
</style>
