<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import Fig from './Fig.svelte';
	import Station from './markers/Station.svelte';
	import { claim, num } from '../data/claims.ts';
	import marks from '../data/opening_marks.json';

	/**
	 * The opening plate: one painting, told four ways.
	 *
	 * The painting is Gemini's. pipeline/plates/opening.py takes it apart: off its own paper and on to the
	 * page's (--paper-vellum); the leaves that sunlight reaches; and the wood that radar finds. This component only fades between
	 * them and pins marks to the painting. Everything is placed in the painting's own pixels, which start at
	 * x = 0; the margin to the left of that holds the ruler.
	 */
	const [WIDE, HIGH] = marks.size;
	const MARGIN = 122;
	const FULL = WIDE + MARGIN;
	const GROUND = marks.ground;
	const EMITTER = { x: 1180, y: 92 };

	type SpotId = 'height' | 'light' | 'radar' | 'soil';

	interface Props {
		/** The story on show. Bindable so the page can drive it from scroll position. */
		active?: SpotId;
		/** If set, choosing a story asks the page to go there (e.g. scroll) instead of switching directly. */
		onselect?: (id: SpotId) => void;
		/** The page holds the plate still on a phone while the reader scrolls: it fills the screen. */
		pinned?: boolean;
		/** Whether the words leave enough of a screen for the painting. The page unpins the plate if not. */
		fits?: boolean;
	}

	let { active = $bindable('height'), onselect, pinned = false, fits = $bindable(true) }: Props = $props();

	/**
	 * at: where the station stands. look: how much of the picture a phone shows, from left to right. Sunlight and
	 * radar look at the same oaks, so that one turns into the other; the last story stands back.
	 */
	const spots: { id: SpotId; title: string; at: [number, number]; look: [number, number] }[] = [
		{ id: 'height', title: 'Taller than the tower', at: [96, 850], look: [-MARGIN, 880] },
		{ id: 'light', title: 'What sunlight sees', at: [236, 74], look: [900, 1800] },
		{ id: 'radar', title: 'What radar sees', at: [1346, 74], look: [900, 1800] },
		{ id: 'soil', title: 'What neither sees', at: [1890, 1164], look: [-MARGIN, WIDE] }
	];

	// Heights: every mark is computed from the two verified figures.
	const menara = claim('menara-height') ? num('menara-height') : null;
	const tower = claim('elizabeth-tower-height') ? num('elizabeth-tower-height') : null;
	const metre = menara ? (GROUND - marks.menara_top) / menara : 0;
	const up = (m: number) => GROUND - m * metre;
	const rungs = metre ? Array.from({ length: 22 }, (_, i) => i * 5) : [];
	const gap = menara !== null && tower !== null ? menara - tower : null;

	// Carbon: a hundred dots for each forest.
	const forests = Object.entries(marks.dots) as [string, Record<'trees' | 'ground' | 'soil', number[][]>][];

	/** Some rays are seen glancing off, and one is followed all the way back up to a camera. */
	const glances = marks.rays.filter((_, i) => i % 2 === 1);
	const back = marks.rays.reduce((a, b) => (Math.abs(b[2] - 1350) < Math.abs(a[2] - 1350) ? b : a));
	const camera = { x: back[2] + 0.42 * (back[3] - 74), y: 74 };

	const left = (x: number) => `${(((x + MARGIN) / FULL) * 100).toFixed(3)}%`;
	const top = (y: number) => `${((y / HIGH) * 100).toFixed(3)}%`;

	let room = $state({ w: 0, h: 0 });
	let words = $state<HTMLElement>();
	let ready = $state(false);

	/** On a phone the painting is as tall as its window and far wider, and the view moves to each story in turn. */
	const view = $derived.by(() => {
		const k = room.h / HIGH;
		if (!room.w || FULL * k <= room.w * 1.08) return null;
		const [from, to] = spots.find((s) => s.id === active)!.look;
		const zoom = Math.min(1, room.w / ((to - from) * k));
		const x = room.w / 2 - ((from + to) / 2 + MARGIN) * k * zoom;
		return { x: Math.min(0, Math.max(room.w - FULL * k * zoom, x)), y: (room.h - HIGH * k * zoom) * 0.45, zoom };
	});
	const far = $derived(view !== null && view.zoom < 0.7);

	function select(id: SpotId) {
		if (onselect) onselect(id);
		else active = id;
	}

	onMount(() => {
		// The two hidden layers wait until the painting itself has arrived.
		const start = () => (ready = true);
		if (document.readyState === 'complete') start();
		else window.addEventListener('load', start, { once: true });
		const judge = () => (fits = (words?.offsetHeight ?? 0) + 190 < window.innerHeight);
		const watch = new ResizeObserver(judge);
		if (words) watch.observe(words);
		window.addEventListener('resize', judge);
		return () => {
			watch.disconnect();
			window.removeEventListener('load', start);
			window.removeEventListener('resize', judge);
		};
	});
</script>

{#snippet story(id: SpotId)}
	{#if id === 'height'}
		<p>
			Menara, a yellow meranti in Sabah's Danum Valley, is <Fig id="menara-height" />{#if gap !== null}, {gap > 0
					? 'taller than'
					: 'not quite as tall as'}{/if}
			the Elizabeth Tower at <Fig id="elizabeth-tower-height" />. Climbers checked it with a tape measure. Weighing it
			is another matter: nobody can lift a tree onto a scale.
		</p>
	{:else if id === 'light'}
		<p>
			Most Earth-watching satellites work like a camera. Sunlight bounces off the top of the canopy and back up to the
			sensor. That shows where the forest is and how green it looks, but almost nothing about how much wood stands under
			the leaves.
		</p>
	{:else if id === 'radar'}
		<p>
			Biomass brings its own light: a radar at <Fig id="biomass-frequency" />, with a wavelength of about
			<Fig id="biomass-wavelength" />. Waves that long slip past leaves and twigs and echo off trunks and big branches,
			which is where a forest keeps its weight. It works from <Fig id="biomass-orbit-altitude" /> up, by day or night,
			through cloud.
		</p>
	{:else}
		<p>
			A lot of a forest's carbon is underground, out of reach of any satellite. Boreal forests keep
			<Fig id="boreal-carbon-soil-share" /> of theirs in the soil. The tropics are the other way round:
			<Fig id="tropical-carbon-biomass-share" /> is in living trees. There, the carbon is standing up, waiting to be
			weighed.
		</p>
	{/if}
{/snippet}

<figure class="plate" class:is-pinned={pinned} data-active={active} data-held={pinned ? '' : undefined}>
	<div class="fit">
	<div class="window" data-picture bind:clientWidth={room.w} bind:clientHeight={room.h}>
		<div
			class="art"
			class:is-far={far}
			style:--margin={left(0)}
			style:--zoom={view?.zoom ?? 1}
			style:transform={view ? `translate(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px) scale(${view.zoom.toFixed(4)})` : undefined}
		>
			<img
				class="painting"
				src={asset('plates/opening.webp')}
				srcset="{asset('plates/opening-1200.webp')} 1200w, {asset('plates/opening-1600.webp')} 1600w, {asset(
					'plates/opening.webp'
				)} {WIDE}w"
				sizes="(max-width: 960px) 110vh, 64vw"
				fetchpriority="high"
				decoding="async"
				width={WIDE}
				height={HIGH}
				alt="A painted cross-section of three forests on one ground line: tropical rainforest beside the Elizabeth Tower, temperate oaks, and boreal spruce over dark soil. A satellite passes overhead."
			/>
			{#each spots as s (s.id)}<div class="veil veil-{s.id}" class:is-on={active === s.id}></div>{/each}
			{#if ready}
				<img class="seen seen-light" src={asset('plates/opening-sunlit.webp')} alt="" fetchpriority="low" decoding="async" />
				<img class="seen seen-radar" src={asset('plates/opening-wood.webp')} alt="" fetchpriority="low" decoding="async" />
			{/if}

			<svg class="overlay" viewBox="{-MARGIN} 0 {FULL} {HIGH}" aria-hidden="true">
				<!-- 1 · height: a ruler, and the two tops carried across to it -->
				<g class="layer" class:is-on={active === 'height'}>
					{#if metre}
						<path class="ruler" d="M-6 {GROUND}V{up(105)}M-13 {GROUND}V{up(105)}" />
						{#each rungs as m (m)}
							<path class="ruler" d="M-13 {up(m)}h{m % 25 === 0 ? -20 : m % 10 === 0 ? -13 : -8}" />
						{/each}
						{#if menara && tower}
							<path class="top is-tree" pathLength="1" d="M-6 {up(menara)}H586" />
							<path class="top is-tower" pathLength="1" d="M-6 {up(tower)}H248" />
							<path class="gap" d="M236 {up(menara)}V{up(tower)}" />
						{/if}
					{/if}
				</g>

				<!-- 2 · light: rays that stop where the leaves begin -->
				<g class="layer layer-light" class:is-on={active === 'light'}>
					{#each marks.rays as [x0, y0, x, y], i (i)}
						<line class="ray" pathLength="1" x1={x0} y1={y0} x2={x} y2={y} style:--i={i} />
						<circle class="glint" cx={x} cy={y} r="7" style:--i={i} />
					{/each}
					{#each glances as [, , x, y], i (i)}
						<path class="bounce" d="M{x + 8} {y - 16}l34 -74" style:--i={i * 2 + 1} />
					{/each}
					<path class="return" pathLength="1" d="M{back[2] + 6} {back[3] - 14}L{camera.x} {camera.y}" />
					<path class="arrow" d="M{camera.x + 4} {camera.y - 18}l-20 20l24 11z" />
				</g>

				<!-- 3 · radar: waves pass the leaves, and the wood sends them back -->
				<g class="layer layer-radar" class:is-on={active === 'radar'}>
					<clipPath id="opening-beam">
						<path d="M{EMITTER.x} {EMITTER.y + 14}L-60 {GROUND}V{GROUND + 6}H{WIDE}V{GROUND - 220}Z" />
					</clipPath>
					<g clip-path="url(#opening-beam)">
						{#each [0, 1, 2, 3, 4, 5] as i (i)}
							<circle class="wave" cx={EMITTER.x} cy={EMITTER.y} r="1240" style:--i={i} />
						{/each}
					</g>
					{#each [[620, 640], [1570, 760], [2142, 800]] as [x, y], i (i)}
						<g style:transform="translate({x}px, {y}px)">
							{#each [0, 1, 2] as j (j)}
								<path class="reply" d="M-150 -86A173 173 0 0 1 150 -86" style:--i={i * 0.6 + j * 0.42} />
							{/each}
						</g>
					{/each}
				</g>

				<!-- 4 · soil: where each hundredth of a forest's carbon is kept -->
				<g class="layer layer-soil" class:is-on={active === 'soil'}>
					{#each forests as [forest, pools] (forest)}
						{#each ['soil', 'ground', 'trees'] as const as pool (pool)}
							{#each pools[pool] as [x, y], i (i)}
								<circle class="dot is-{pool}" cx={x} cy={y} r={far ? 17 : 10.5} style:--i={Math.round((i / pools[pool].length) * 50)} />
							{/each}
						{/each}
					{/each}
				</g>

				<!-- leader lines -->
				<g class="layer" class:is-on={active === 'light' || active === 'radar'}>
					<path class="leader" d="M1010 402L1068 520" />
					<path class="leader" d="M1572 1090V930" />
				</g>
			</svg>

			<!-- Labels are HTML, so they keep a readable size at any width. The words say it all again. -->
			<div class="labels" aria-hidden="true">
				{#each [['Tropical rainforest', 470], ['Temperate woodland', 1250], ['Boreal forest', 2140]] as const as [name, x] (name)}
					<span class="label biome" class:is-stacked={far} style:left={left(x)} style:top={top(far ? 1440 : 1212)}>{name}</span>
				{/each}

				{#if menara && tower && gap !== null}
					{#each [0, 25, 50, 75, 100] as m (m)}
						<span class="label rung" class:is-on={active === 'height'} style:left={left(-38)} style:top={top(up(m))}>{m}</span>
					{/each}
					<span class="label is-high" class:is-on={active === 'height'} style:left={left(612)} style:top={top(up(menara) - 14)}
						><i>Menara</i> <b>{menara.toLocaleString('en-GB')} m</b></span
					>
					<span class="label is-high" class:is-on={active === 'height'} style:left={left(112)} style:top={top(up(menara) - 14)}
						><i>Elizabeth Tower</i> <b>{tower.toLocaleString('en-GB')} m</b></span
					>
					<span class="label from-left small" class:is-on={active === 'height'} style:left={left(258)} style:top={top(up(tower) + 7)}
						>{Math.abs(gap).toLocaleString('en-GB', { maximumFractionDigits: 1 })} m</span
					>
				{/if}

				<span class="label from-left" class:is-on={active === 'light'} style:left={left(camera.x + 30)} style:top={top(74)}
					><i>back to a camera</i></span
				>
				<span class="label from-left two" class:is-on={active === 'light'} style:left={left(926)} style:top={top(340)}
					><b>Leaves</b> <i>are all a camera sees</i></span
				>
				<span class="label from-right" class:is-on={active === 'light'} style:left={left(1604)} style:top={top(1124)}
					><b>Wood</b> <i>stays out of sight</i></span
				>

				<span class="label from-left two" class:is-on={active === 'radar'} style:left={left(1412)} style:top={top(82)}
					><b>Biomass</b> <i>sends down radar</i></span
				>
				<span class="label from-left two" class:is-on={active === 'radar'} style:left={left(926)} style:top={top(340)}
					><b>Leaves</b> <i>let it through</i></span
				>
				<span class="label from-right" class:is-on={active === 'radar'} style:left={left(1604)} style:top={top(1124)}
					><b>Wood</b> <i>sends it back</i></span
				>

				<span class="label count is-trees" class:is-on={active === 'soil'} style:left={left(far ? 560 : 480)} style:top={top(far ? 170 : marks.menara_top - 50)}
					><b>{marks.dots.tropical.trees.length}</b> <i>in living trees</i></span
				>
				<span class="label count is-soil" class:is-on={active === 'soil'} style:left={left(470)} style:top={top(far ? 1168 : 1104)}
					><b>{marks.dots.tropical.soil.length}</b> <i>in the soil</i></span
				>
				<span class="label count is-trees from-right" class:is-on={active === 'soil'} style:left={left(2370)} style:top={top(far ? 400 : 470)}
					><b>{marks.dots.boreal.trees.length}</b> <i>in living trees</i></span
				>
				<span class="label count is-soil from-right" class:is-on={active === 'soil'} style:left={left(1784)} style:top={top(far ? 1210 : 1118)}
					><b>{marks.dots.boreal.soil.length}</b> <i>in the soil</i></span
				>
				<span class="label key" class:is-on={active === 'soil'} style:left={left(far ? WIDE / 2 - 60 : 1376)} style:top={top(far ? -130 : 250)}
					><i>Each dot is a hundredth of that forest's carbon.</i>
					<i>On the ground line: dead wood and litter.</i></span
				>
			</div>

			<div class="stations">
				{#each spots as s, i (s.id)}
					<div style:left={left(s.at[0])} style:top={top(s.at[1])}>
						<Station n={i + 1} on={active === s.id} label="{i + 1}. {s.title}" onclick={() => select(s.id)} />
					</div>
				{/each}
			</div>
		</div>
	</div>
	</div>

	<div class="story" bind:this={words}>
		<div class="tabs" role="group" aria-label="Stories in the plate">
			{#each spots as s, i (s.id)}
				<button type="button" class="tab" class:is-on={active === s.id} aria-pressed={active === s.id} onclick={() => select(s.id)}
					><span class="tab-n">{i + 1}</span><span class="tab-name">{s.title}</span></button
				>
			{/each}
		</div>

		<div class="texts">
			{#each spots as s (s.id)}
				<div class="text" class:is-on={active === s.id} data-caption>
					<strong class="text-name">{s.title}</strong>
					{@render story(s.id)}
				</div>
			{/each}
		</div>
	</div>

	<figcaption class="caption">
		Menara and the tower are drawn to one scale, from their measured heights; the oaks and spruces are not. Each † links
		to a source.
	</figcaption>
</figure>

<style>
	.plate {
		--sheet: var(--paper-vellum);
		--ease: cubic-bezier(0.45, 0.05, 0.2, 1);
		position: relative;
		margin: 0;
		padding: clamp(0.8rem, 1.6vw, 1.6rem) clamp(1rem, 2.2vw, 2.1rem) clamp(0.9rem, 1.6vw, 1.5rem);
		background: var(--sheet);
	}

	.fit {
		display: contents;
	}

	.window {
		position: relative;
		width: 100%;
		margin-inline: auto;
		aspect-ratio: 2514 / 1258;
	}

	.art {
		position: absolute;
		inset: 0;
		background: var(--sheet);
		transform-origin: 0 0;
		transition: transform 1300ms var(--ease);
	}

	.painting,
	.seen {
		position: absolute;
		top: 0;
		left: var(--margin);
		width: calc(100% - var(--margin));
		height: 100%;
	}

	.overlay,
	.labels,
	.stations,
	.veil {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.overlay {
		overflow: visible;
	}

	/* ── a veil of paper over all but the story ──────────────────────────── */
	.veil {
		background: var(--sheet);
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 900ms ease,
			visibility 0s 900ms;
	}

	.veil.is-on {
		visibility: visible;
		transition: opacity 900ms ease;
	}

	.veil-height {
		/* The sky needs no veil, and without one it stays perfectly even. */
		mask-image: linear-gradient(to right, transparent 37%, black 45%), linear-gradient(to bottom, transparent 28%, black 31%);
		mask-composite: intersect;
	}

	.veil-height.is-on {
		opacity: 0.42;
	}

	.veil-light.is-on {
		opacity: 0.66;
	}

	.veil-radar {
		mask-image: radial-gradient(ellipse 7% 12% at 51.3% 5%, transparent 78%, black);
	}

	.veil-radar.is-on {
		opacity: 0.7;
	}

	.veil-soil {
		mask-image: linear-gradient(
			to right,
			color-mix(in srgb, black 60%, transparent) 35%,
			black 42%,
			black 70%,
			color-mix(in srgb, black 50%, transparent) 78%
		);
	}

	.veil-soil.is-on {
		opacity: 0.84;
	}

	/* ── what each kind of light finds ───────────────────────────────────── */
	@property --reach {
		syntax: '<percentage>';
		inherits: false;
		initial-value: 0%;
	}

	.seen {
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 600ms ease,
			visibility 0s 600ms,
			--reach 0s 600ms;
	}

	/* Sunlight comes over the picture from the left, radar out from the satellite. */
	.seen-light {
		mask-image: linear-gradient(115deg, black calc(var(--reach) - 14%), transparent var(--reach));
	}

	.seen-radar {
		mask-image: radial-gradient(
			ellipse var(--reach) calc(var(--reach) * 1.9014) at 49.33% 7.3%,
			black 84%,
			transparent
		);
	}

	[data-active='light'] .seen-light,
	[data-active='radar'] .seen-radar {
		--reach: 120%;
		opacity: 1;
		visibility: visible;
		transition:
			opacity 300ms ease 200ms,
			--reach 2100ms cubic-bezier(0.3, 0.1, 0.5, 1) 300ms;
	}

	/* ── marks ───────────────────────────────────────────────────────────── */
	/* Hidden as well as faded: the browser goes on painting what is only transparent. */
	.layer {
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 450ms ease,
			visibility 0s 450ms;
	}

	.layer.is-on {
		opacity: 1;
		visibility: visible;
		transition: opacity 700ms ease 250ms;
	}

	.overlay path,
	.overlay line,
	.overlay circle {
		vector-effect: non-scaling-stroke;
	}

	.ruler,
	.gap,
	.leader {
		fill: none;
		stroke: var(--ink-walnut);
		stroke-width: 1;
	}

	.leader {
		stroke: var(--ink-umber);
	}

	.top {
		fill: none;
		stroke: var(--accent-sienna);
		stroke-width: 1.4;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
	}

	.top.is-tower {
		stroke: var(--ink-umber);
	}

	.is-on .top {
		stroke-dashoffset: 0;
		transition: stroke-dashoffset 1100ms ease 500ms;
	}

	.gap {
		stroke: var(--accent-sienna);
		stroke-width: 1.4;
	}

	.ray,
	.bounce,
	.return {
		fill: none;
		stroke: var(--ramp-dry-3);
		stroke-width: 1.2;
	}

	.ray {
		stroke-width: 1;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
	}

	.is-on .ray {
		stroke-dashoffset: 0;
		transition: stroke-dashoffset 700ms ease-in calc(250ms + var(--i) * 34ms);
	}

	.glint {
		fill: var(--paper-vellum);
		stroke: var(--ramp-dry-2);
		stroke-width: 1.2;
		opacity: 0;
	}

	.is-on .glint {
		opacity: 1;
		transition: opacity 200ms ease calc(900ms + var(--i) * 34ms);
	}

	.bounce {
		stroke-dasharray: 3 3;
		opacity: 0;
	}

	.is-on .bounce {
		animation: bounce 2600ms ease-out calc(1300ms + var(--i) * 60ms) infinite;
	}

	@keyframes bounce {
		0% {
			opacity: 0;
			transform: translate(-7px, 15px);
		}
		25% {
			opacity: 0.9;
		}
		80%,
		100% {
			opacity: 0;
			transform: translate(22px, -48px);
		}
	}

	.return {
		stroke: var(--accent-moss);
		stroke-width: 1.6;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
	}

	.is-on .return {
		stroke-dashoffset: 0;
		transition: stroke-dashoffset 900ms ease 1500ms;
	}

	.arrow {
		fill: var(--accent-moss);
		opacity: 0;
	}

	.is-on .arrow {
		opacity: 1;
		transition: opacity 300ms ease 2300ms;
	}

	.wave {
		fill: none;
		stroke: var(--ramp-dry-2);
		stroke-width: 1.8;
		transform-box: view-box;
		transform-origin: 1180px 92px;
		opacity: 0;
	}

	.is-on .wave {
		animation: wave 5400ms linear calc(var(--i) * 900ms) infinite;
	}

	@keyframes wave {
		0% {
			opacity: 0;
			transform: scale(0.05);
		}
		6% {
			opacity: 0.95;
		}
		62% {
			opacity: 0.55;
		}
		92%,
		100% {
			opacity: 0;
			transform: scale(1);
		}
	}

	.reply {
		fill: none;
		stroke: var(--ramp-dry-1);
		stroke-width: 1.6;
		opacity: 0;
	}

	.is-on .reply {
		animation: reply 3600ms ease-out calc(1900ms + var(--i) * 1000ms) infinite;
	}

	@keyframes reply {
		0% {
			opacity: 0;
			transform: scale(0.2);
		}
		18% {
			opacity: 0.9;
		}
		70%,
		100% {
			opacity: 0;
			transform: scale(1.5) translateY(-60px);
		}
	}

	.dot {
		stroke: var(--paper-vellum);
		stroke-width: 1.2;
		transform-box: fill-box;
		transform-origin: center;
		transform: scale(0);
	}

	.is-on .dot {
		transform: none;
		transition: transform 420ms cubic-bezier(0.3, 1.5, 0.6, 1) calc(400ms + var(--i) * 26ms);
	}

	.dot.is-trees {
		fill: var(--accent-moss);
	}

	.dot.is-ground {
		fill: var(--ramp-dry-3);
		stroke: var(--ink-umber);
	}

	.dot.is-soil {
		fill: var(--paper-vellum);
		stroke: var(--ink-sepia);
	}

	/* ── labels ──────────────────────────────────────────────────────────── */
	.labels,
	.stations {
		pointer-events: none;
	}

	.label {
		position: absolute;
		scale: calc(1 / var(--zoom));
		translate: -50% -50%;
		opacity: 0;
		visibility: hidden;
		white-space: nowrap;
		font: 500 clamp(0.94rem, 0.7rem + 0.42vw, 1.3rem) / 1.12 var(--font-place);
		color: var(--ink-umber);
		/* a little bare paper round the letters, where rays or waves pass behind them */
		text-shadow:
			0 0 3px var(--sheet),
			0 0 3px var(--sheet),
			0 0 6px var(--sheet),
			0 0 6px var(--sheet);
		transition:
			opacity 350ms ease,
			visibility 0s 350ms,
			scale 1300ms var(--ease);
	}

	.label.is-on {
		opacity: 1;
		visibility: visible;
		transition:
			opacity 600ms ease 700ms,
			scale 1300ms var(--ease);
	}

	.label i {
		font-style: italic;
	}

	.label b {
		font-family: var(--font-serif);
		font-weight: 650;
		font-variant-numeric: lining-nums;
		color: var(--ink-sepia);
	}

	.label.from-left {
		translate: 0 -50%;
		transform-origin: 0 50%;
	}

	.label.from-right {
		translate: -100% -50%;
		transform-origin: 100% 50%;
	}

	.label.is-high {
		translate: -50% -100%;
		display: grid;
		justify-items: center;
	}

	.label.two {
		display: grid;
	}

	.label.is-high b,
	.label.two b {
		font-size: 1.12em;
	}

	.label.biome {
		opacity: 1;
		visibility: visible;
		font-style: italic;
		color: var(--ink-walnut);
	}

	.label.biome.is-stacked {
		width: min-content;
		white-space: normal;
		text-align: center;
	}

	.label.rung {
		translate: -100% -50%;
		font: 400 0.75rem / 1 var(--font-mono);
		color: var(--ink-walnut);
	}

	.label.small {
		font: 650 0.95rem / 1 var(--font-serif);
		font-variant-numeric: lining-nums;
		color: var(--accent-sienna);
	}

	.label.count {
		display: flex;
		align-items: baseline;
		gap: 0.32em;
	}

	.label.count b {
		font-size: 2em;
		line-height: 0.9;
		letter-spacing: -0.02em;
	}

	.label.is-trees b {
		color: var(--accent-moss);
	}

	.label.key {
		display: grid;
		justify-items: center;
		font-size: clamp(0.88rem, 0.7rem + 0.3vw, 1.12rem);
		line-height: 1.3;
	}

	.stations > div {
		position: absolute;
		translate: -50% -50%;
		pointer-events: auto;
	}

	/* ── words ───────────────────────────────────────────────────────────── */
	.story {
		display: grid;
		grid-template-columns: minmax(12rem, 0.62fr) 2fr;
		gap: clamp(1rem, 2.6vw, 2.6rem);
		margin-top: clamp(0.5rem, 1vw, 1rem);
		padding-top: clamp(0.7rem, 1.2vw, 1.1rem);
		border-top: 1px solid var(--rule-engraved);
	}

	.tabs {
		display: flex;
		flex-direction: column;
	}

	.tab {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		min-height: 2.75rem;
		padding: 0.2rem 0;
		font: 400 1rem / 1.2 var(--font-sans);
		text-align: left;
		color: var(--ink-walnut);
		background: none;
		border: 0;
		cursor: pointer;
	}

	.tab-n {
		flex: none;
		min-width: 1.1em;
		font: 600 1.05rem / 1 var(--font-serif);
		font-variant-numeric: lining-nums;
	}

	.tab-name {
		padding-block: 0.2rem;
		border-bottom: 1.5px solid transparent;
	}

	.tab:hover,
	.tab.is-on {
		color: var(--ink-sepia);
	}

	.tab.is-on .tab-name {
		font-weight: 600;
		border-bottom-color: var(--accent-sienna);
	}

	.tab:focus-visible {
		outline: 2px solid var(--ink-sepia);
		outline-offset: 3px;
	}

	.texts {
		display: grid;
		align-items: start;
	}

	.text {
		grid-area: 1 / 1;
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 260ms ease,
			visibility 0s 260ms;
	}

	.text.is-on {
		opacity: 1;
		visibility: visible;
		transition: opacity 400ms ease 160ms;
	}

	.text-name {
		display: none;
	}

	.text p {
		margin: 0;
		max-width: 34em;
		font: 500 clamp(1.12rem, 0.86rem + 0.62vw, 1.5rem) / 1.42 var(--font-serif);
		color: var(--ink-sepia);
		text-wrap: pretty;
	}

	.caption {
		margin-top: 0.8rem;
		font: 400 0.88rem / 1.45 var(--font-sans);
		color: var(--ink-walnut);
		max-width: none;
	}

	/* ── laptops and up: the plate fits one screen ───────────────────────── */
	/* The painting takes whatever room the words leave, up to the full width, and its labels and markers grow and
	   shrink with it (--w is how wide it came out). */
	@media (min-width: 961px) {
		.plate {
			display: flex;
			flex-direction: column;
			max-height: max(100svh, 35rem);
		}

		.fit {
			display: block;
			flex: 0 1 auto;
			width: 100%;
			min-height: 0;
			aspect-ratio: 2514 / 1258;
			container-type: size;
		}

		.window {
			--w: min(100cqw, 100cqh * 1.9984);
			width: var(--w);
		}

		.label {
			font-size: clamp(0.8rem, var(--w) * 0.019, 1.3rem);
		}

		.label.key {
			font-size: clamp(0.78rem, var(--w) * 0.0165, 1.12rem);
		}

		.label.small {
			font-size: clamp(0.72rem, var(--w) * 0.0168, 1.1rem);
		}

		.label.rung {
			font-size: clamp(0.66rem, var(--w) * 0.0132, 0.8rem);
		}

		.stations {
			--station: clamp(1.45rem, var(--w) * 0.0336, 1.9rem);
		}

		.story,
		.caption {
			flex: none;
		}
	}

	/* A short window, as on a small laptop: the stories' names go in a row, so the painting keeps its width. */
	@media (min-width: 961px) and (max-height: 800px) {
		.plate {
			padding-block: 0.7rem;
		}

		.story {
			grid-template-columns: 1fr;
			gap: 0;
			margin-top: 0.4rem;
			padding-top: 0.1rem;
		}

		.tabs {
			flex-direction: row;
			justify-content: space-between;
			gap: 0.6rem;
		}

		.tab {
			gap: 0.45rem;
			font-size: clamp(0.84rem, 0.45rem + 0.6vw, 1rem);
		}

		.text p {
			max-width: none;
			font-size: clamp(1.1rem, min(0.86rem + 0.62vw, 2.9svh), 1.5rem);
			line-height: 1.36;
		}

		.caption {
			margin-top: 0.45rem;
			font-size: 0.82rem;
		}
	}

	/* ── phones and tablets: the painting is held close, and moves ───────── */
	@media (max-width: 960px) {
		.plate {
			border-top: 1.5px solid var(--ink-walnut);
			padding: 0 0 1rem;
		}

		.window {
			width: 100%;
			height: max(56svh, 100vw / 1.98);
			aspect-ratio: auto;
			overflow: clip;
			border-bottom: 1.5px solid var(--ink-walnut);
		}

		.art {
			inset: 0 auto auto 0;
			height: 100%;
			aspect-ratio: 2514 / 1258;
		}

		.plate.is-pinned {
			position: sticky;
			top: 0;
			height: 100svh;
			display: grid;
			grid-template-rows: minmax(0, 1fr) auto;
			padding: 0;
		}

		.plate.is-pinned .window {
			height: auto;
		}

		.plate.is-pinned .caption {
			display: none;
		}

		.stations {
			display: none;
		}

		.story {
			grid-template-columns: 1fr;
			gap: 0.1rem;
			margin: 0;
			padding: 0.35rem 1rem 0.9rem;
			border-top: 0;
		}

		.tabs {
			flex-direction: row;
			gap: 0.2rem;
			margin-left: -0.6rem;
		}

		.tab {
			width: 2.75rem;
			justify-content: center;
		}

		.tab-name {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.tab-n {
			padding: 0.32rem 0.1rem 0.28rem;
			text-align: center;
			min-width: 1.6rem;
			border-bottom: 2px solid transparent;
		}

		.tab.is-on .tab-n {
			border-bottom-color: var(--accent-sienna);
		}

		.text-name {
			display: block;
			margin-bottom: 0.2rem;
			font: 650 1.3rem / 1.15 var(--font-serif);
			color: var(--ink-sepia);
		}

		.text p {
			line-height: 1.38;
		}

		.caption {
			padding-inline: 1rem;
		}
	}

	@media (max-width: 340px) {
		.label {
			font-size: 0.8rem;
		}

		.label.rung {
			font-size: 0.66rem;
		}
	}

	/* Without scripts the plate shows its first story, and all the words. */
	@media (scripting: none) {
		.tabs {
			display: none;
		}

		.texts {
			display: block;
		}

		.text {
			opacity: 1;
			visibility: visible;
			margin-bottom: 1rem;
		}

		.text-name {
			display: block;
		}
	}

	/* Reduced motion: every story shows its finished state, and nothing travels. */
	@media (prefers-reduced-motion: reduce) {
		.art,
		.veil,
		.layer,
		.layer.is-on,
		.label,
		.label.is-on,
		.text,
		.text.is-on,
		.seen,
		[data-active='light'] .seen-light,
		[data-active='radar'] .seen-radar,
		.is-on .top,
		.is-on .ray,
		.is-on .glint,
		.is-on .return,
		.is-on .arrow,
		.is-on .dot {
			transition: none;
		}

		.is-on .bounce,
		.is-on .wave,
		.is-on .reply {
			animation: none;
		}

		.is-on .bounce {
			opacity: 0.7;
		}

		.is-on .wave {
			opacity: 0.6;
			transform: scale(calc(0.12 + var(--i) * 0.13));
		}

		.is-on .reply {
			opacity: 0.6;
		}
	}
</style>
