<script lang="ts">
	import OpeningPlate from '#lib/components/OpeningPlate.svelte';
	import Act2Balance from '#lib/components/acts/Act2Balance.svelte';
	import Act3Home from '#lib/components/acts/Act3Home.svelte';
	import Act2SameHug from '#lib/components/acts/Act2SameHug.svelte';
	import Act2Rope from '#lib/components/acts/Act2Rope.svelte';
	import Act2Pledge from '#lib/components/acts/Act2Pledge.svelte';
	import Fig from '#lib/components/Fig.svelte';
	import { onMount } from 'svelte';

	type TunnelFigureApi = {
		tunnelFigureSVG: (seed: string | null, opts?: { variant?: string }) => string;
		placeDoodle: (el: HTMLElement) => void;
	};

	type SpotId = 'height' | 'light' | 'radar' | 'soil';
	const STORIES: SpotId[] = ['height', 'light', 'radar', 'soil'];

	let heroActive = $state<SpotId>('height');
	/** What stays put while the reader scrolls through the four stories: the whole opening, the plate alone, or nothing. */
	let pin = $state<'hero' | 'plate' | null>(null);
	let plateFits = $state(true);
	let heroTrack = $state<HTMLElement>();
	let plateTrack = $state<HTMLElement>();
	const holding = $derived(pin === 'plate' && !plateFits ? null : pin);
	let reducedMotion = $state(false);

	let mark = $state<HTMLElement>();
	let markFoot = $state<HTMLElement>();
	let doodle = $state<HTMLElement>();

	// The opening is pinned while the reader scrolls through its four stories; each story gets an
	// equal share of the track's extra height. A wide screen holds the title and the plate
	// together, a phone the plate alone. Never with reduced motion: then the stories are buttons.
	function trackSpan() {
		const track = holding === 'plate' ? plateTrack : heroTrack;
		if (!track) return null;
		const held = track.querySelector<HTMLElement>(holding === 'plate' ? '.plate' : '.hero');
		return { top: track.getBoundingClientRect().top + window.scrollY, span: track.offsetHeight - (held?.offsetHeight ?? window.innerHeight) };
	}

	function onScroll() {
		if (!holding) return;
		const t = trackSpan();
		if (!t || t.span <= 0) return;
		const p = Math.min(0.9999, Math.max(0, (window.scrollY - t.top) / t.span));
		heroActive = STORIES[Math.floor(p * STORIES.length)];
	}

	function goToStory(id: SpotId) {
		const t = trackSpan();
		if (!holding || !t) {
			heroActive = id;
			return;
		}
		const i = STORIES.indexOf(id);
		window.scrollTo({ top: t.top + ((i + 0.5) / STORIES.length) * t.span, behavior: 'smooth' });
	}

	function skipAhead(ev: MouseEvent) {
		ev.preventDefault();
		document
			.getElementById('act2-heading')
			?.closest('section')
			?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
	}

	onMount(() => {
		const heroQuery = window.matchMedia(
			'(min-width: 961px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)'
		);
		const plateQuery = window.matchMedia(
			'(max-width: 960px) and (min-height: 520px) and (max-aspect-ratio: 1/1) and (prefers-reduced-motion: no-preference)'
		);
		const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
		const sync = () => {
			pin = heroQuery.matches ? 'hero' : plateQuery.matches ? 'plate' : null;
			reducedMotion = motionQuery.matches;
			onScroll();
		};
		sync();
		let frame = 0;
		const schedule = () => {
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				onScroll();
			});
		};
		heroQuery.addEventListener('change', sync);
		plateQuery.addEventListener('change', sync);
		motionQuery.addEventListener('change', sync);
		window.addEventListener('scroll', schedule, { passive: true });
		window.addEventListener('resize', schedule);
		return () => {
			heroQuery.removeEventListener('change', sync);
			plateQuery.removeEventListener('change', sync);
			motionQuery.removeEventListener('change', sync);
			window.removeEventListener('scroll', schedule);
			window.removeEventListener('resize', schedule);
			if (frame) cancelAnimationFrame(frame);
		};
	});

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
	<span class="sig" aria-hidden="true" bind:this={mark}></span>
	<span class="masthead-name">Heartwood</span>
	<span class="masthead-meta">An atlas of forest weight · working draft</span>
</header>

<main>
<div class="hero-track" class:is-pinned={holding === 'hero'} data-track={holding === 'hero' ? 'opening' : undefined} bind:this={heroTrack}>
<section class="hero" aria-labelledby="title" data-held={holding === 'hero' ? '' : undefined}>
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
		<p class="hero-hint">Scroll to read the plate, one story at a time</p>
		<a class="begin" href="#act2-heading" onclick={skipAhead}>Skip to the atlas</a>
	</div>

	<div class="hero-plate" class:is-track={holding === 'plate'} data-track={holding === 'plate' ? 'opening' : undefined} bind:this={plateTrack}>
		<OpeningPlate bind:active={heroActive} bind:fits={plateFits} onselect={goToStory} pinned={holding === 'plate'} />
	</div>
</section>
</div>

<div class="doodle" aria-hidden="true" bind:this={doodle}></div>

<Act2Balance />

<section class="act-wrap act-wrap-full">
	<Act2SameHug />
</section>

<Act2Rope />

<Act2Pledge />

<Act3Home />

</main>

<footer class="colophon">
	<span class="sig sig-foot" aria-hidden="true" bind:this={markFoot}></span>
	<p>
		Heartwood is a working draft. Every figure on the page comes from a checked source, linked from its †.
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
		/* The mark is drawn by a script that arrives late. Its place is kept, so nothing moves when it does. */
		aspect-ratio: 1;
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

	.hero-hint {
		display: none;
		margin: 0.5rem 0 0;
		text-wrap: balance;
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: var(--ink-walnut);
	}

	.hero-hint::after {
		content: ' ↓';
		display: inline-block;
		animation: hero-nudge 1.6s ease-in-out infinite;
	}

	@keyframes hero-nudge {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(5px);
		}
	}

	.hero {
		display: grid;
		grid-template-columns: minmax(19rem, 0.85fr) minmax(0, 1.75fr);
		align-items: stretch;
		min-height: calc(100svh - 4rem);
		border-bottom: 1px solid var(--rule-engraved);
	}

	/* Pinned: the track is taller than the screen, the opening sticks while the reader scrolls through it, and how far
	   they have got chooses the story. The same test as heroQuery above, but made here, so the page has its full
	   height before any script has run. */
	@media (min-width: 961px) and (min-height: 560px) and (prefers-reduced-motion: no-preference) and (scripting: enabled) {
		.hero-track {
			height: calc(100svh + 4 * 55svh);
		}

		.hero {
			position: sticky;
			top: 0;
			height: 100svh;
			min-height: 0;
		}

		.hero-hint {
			display: block;
		}
	}

	.hero-text {
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: clamp(1.5rem, min(5vw, 7svh), 5rem) clamp(1.25rem, 3vw, 3.5rem);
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
		text-wrap: pretty;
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
		/* The house red (--route) with paper text is 4.16:1, so the label is large and bold:
		   at >= 18.66 px bold it counts as large text, where WCAG AA needs 3:1. */
		font-size: 1.2rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--paper-vellum);
		background: var(--route, var(--accent-sienna));
		border: 1px solid var(--route, var(--accent-sienna));
		border-radius: 0;
	}
	.begin::after {
		content: '  ↓';
	}
	.begin:hover {
		opacity: 0.92;
		color: var(--paper-vellum);
	}

	/* A short window, as on a small laptop: everything beside the plate still fits. */
	@media (min-width: 961px) and (max-height: 800px) {
		.hero-text {
			padding-block: 1rem;
		}
		.eyebrow {
			margin-bottom: 0.7rem;
			font-size: 0.8rem;
		}
		h1 {
			margin-bottom: 2.2svh;
			font-size: clamp(2.6rem, min(0.6rem + 4.4vw, 10svh), 5rem);
		}
		.lede {
			margin-bottom: 0.8rem;
			font-size: clamp(1.15rem, min(1rem + 0.9vw, 3.5svh), 1.85rem);
		}
		.sublede {
			margin-bottom: 0.4rem;
			font-size: clamp(0.92rem, 2.5svh, 1.05rem);
			line-height: 1.5;
		}
		.hero-hint {
			margin-top: 0.2rem;
			font-size: 0.78rem;
		}
		.begin {
			margin-top: 0.7rem;
			padding: 0.45rem 1.1rem;
		}
	}

	.hero-plate {
		display: flex;
		align-items: center;
		background: var(--paper-vellum);
	}
	@media (min-width: 961px) {
		.hero-plate {
			border-left: 1px solid var(--rule-engraved);
		}
	}
	.hero-plate > :global(*) {
		flex: 1 1 auto;
		min-width: 0;
	}
	/* On a phone the plate alone sticks, one screen tall, while its four stories go by. */
	.hero-plate.is-track {
		display: block;
		height: calc(100svh + 4 * 62svh);
	}
	:global(sup) {
		line-height: 0;
	}

	.act-wrap {
		padding: clamp(3rem, 7vw, 7rem) clamp(1rem, 3vw, 3rem) 0;
		max-width: 120rem;
		margin-inline: auto;
	}
	/* A plate on its own sheet of paper, from edge to edge. */
	.act-wrap-full {
		max-width: none;
		padding-inline: 0;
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

	/* The house doodle lives in the page margins; below this width there are none, and it
	   would sit behind the headline. */
	@media (max-width: 960px) {
		:global(.doodle) {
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
