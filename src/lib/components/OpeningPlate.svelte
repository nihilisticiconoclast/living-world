<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import Fig from './Fig.svelte';
	import { claim, num } from '../data/claims.ts';

	/**
	 * The opening cross-section plate: a painted concept plate with live overlays.
	 *
	 * Coordinates are in the plate's own pixel space (VIEW_W × VIEW_H), so every
	 * overlay stays pinned to the painting at any width. Labels are HTML (so they
	 * keep a readable size); marks are SVG.
	 *
	 * The painting is Gemini's full-resolution plate (no baked-in text or marks),
	 * cropped inside its drawn frame. When layered artwork arrives
	 * (tasks/ART-01.md) the overlay coordinates below are what needs re-pinning.
	 */

	const VIEW_W = 2392;
	const VIEW_H = 1258;
	const GROUND_Y = 970; // ground line in the painting
	const MENARA_TOP_Y = 310; // top of the painted emergent crown

	type SpotId = 'height' | 'light' | 'radar' | 'soil';
	type Spot = { id: SpotId; n: number; x: number; y: number; title: string };

	interface Props {
		/** The story on show. Bindable so the page can drive it from scroll position. */
		active?: SpotId;
		/** If set, a click on a story asks the page to go there (e.g. scroll) instead of switching directly. */
		onselect?: (id: SpotId) => void;
	}

	let { active = $bindable('height'), onselect }: Props = $props();

	const spots: Spot[] = [
		{ id: 'height', n: 1, x: 96, y: 730, title: 'Taller than the tower' },
		{ id: 'light', n: 2, x: 420, y: 170, title: 'What sunlight sees' },
		{ id: 'radar', n: 3, x: 1340, y: 420, title: 'What radar sees' },
		{ id: 'soil', n: 4, x: 2160, y: 1070, title: 'What neither sees' }
	];

	let reducedMotion = $state(false);

	// Height overlay, computed from verified figures (rule 12: prose and marks follow data).
	const menara = claim('menara-height') ? num('menara-height') : null;
	const tower = claim('elizabeth-tower-height') ? num('elizabeth-tower-height') : null;
	const pxPerMetre = menara ? (GROUND_Y - MENARA_TOP_Y) / menara : null;
	const towerTopY = pxPerMetre && tower ? GROUND_Y - tower * pxPerMetre : null;
	const taller = menara !== null && tower !== null ? menara > tower : null;
	const ticks = pxPerMetre
		? [0, 25, 50, 75].map((m) => ({ m, y: GROUND_Y - m * pxPerMetre }))
		: [];

	// Radar: a wedge from 30° to 100° below the emitter (SVG angles, y down).
	const EMITTER = { x: 1180, y: 96 };
	const wedge = (() => {
		const r = 1400;
		const a0 = (28 * Math.PI) / 180;
		const a1 = (102 * Math.PI) / 180;
		return [
			`${EMITTER.x},${EMITTER.y}`,
			`${EMITTER.x + r * Math.cos(a0)},${EMITTER.y + r * Math.sin(a0)}`,
			`${EMITTER.x + r * Math.cos((a0 + a1) / 2) * 1.2},${EMITTER.y + r * Math.sin((a0 + a1) / 2) * 1.2}`,
			`${EMITTER.x + r * Math.cos(a1)},${EMITTER.y + r * Math.sin(a1)}`
		].join(' ');
	})();

	const RAYS = [
		{ x: 520, y: 335 },
		{ x: 640, y: 318 },
		{ x: 760, y: 352 },
		{ x: 830, y: 420 }
	];
	// Sunlight comes from the sun (upper left, off the plate), not from the radar satellite:
	// it bounces off the canopy and back up to an optical sensor, off the top of the plate.
	const SUN = { x: 60, y: -80 };
	const REFLECT_DX = 260;

	const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;

	function select(id: SpotId) {
		if (onselect) onselect(id);
		else active = id;
	}

	onMount(() => {
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		reducedMotion = mq.matches;
		const onChange = () => (reducedMotion = mq.matches);
		mq.addEventListener('change', onChange);
		// No timed auto-tour: text that changes on its own under a reader needs a pause control
		// (WCAG 2.2.2). The stories change only by scrolling (pinned hero) or by choosing one.
		return () => mq.removeEventListener('change', onChange);
	});
</script>

<figure class="plate" class:still={reducedMotion} data-active={active}>
	<div class="plate-art">
		<img
			src={asset('/plates/cross-section.webp')}
			srcset={`${asset('/plates/cross-section-1200.webp')} 1200w, ${asset('/plates/cross-section-1600.webp')} 1600w, ${asset('/plates/cross-section.webp')} ${VIEW_W}w`}
			sizes="(max-width: 960px) 100vw, 70vw"
			fetchpriority="high"
			decoding="async"
			width={VIEW_W}
			height={VIEW_H}
			alt="A painted cross-section of three forests on one ground line: tropical rainforest beside the Elizabeth Tower, temperate oaks, and boreal spruce over dark soil. A satellite overhead sends light and radar down into the trees."
		/>

		<svg class="overlay" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} aria-hidden="true">
			<defs>
				<clipPath id="radar-wedge"><polygon points={wedge} /></clipPath>
				<pattern id="soil-hatch" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
					<line x1="0" y1="0" x2="0" y2="18" class="hatch-line" />
				</pattern>
			</defs>

			<!-- 1 · height: scale rule and comparison lines, computed from the verified heights -->
			<g class="layer layer-height">
				{#if pxPerMetre}
					<line class="scale-rule" x1="18" y1={GROUND_Y} x2="18" y2={GROUND_Y - 110 * pxPerMetre} />
					{#each ticks as t (t.m)}
						<line class="scale-tick" x1="18" y1={t.y} x2={t.m % 50 === 0 ? 40 : 30} y2={t.y} />
						<text class="scale-text" x="46" y={t.y + 9}>{t.m === 75 ? '75 m' : t.m}</text>
					{/each}
					<line class="compare-line menara" x1="18" y1={MENARA_TOP_Y} x2="640" y2={MENARA_TOP_Y} pathLength="1" />
					{#if towerTopY}
						<line class="compare-line tower" x1="18" y1={towerTopY} x2="160" y2={towerTopY} pathLength="1" />
					{/if}
				{/if}
			</g>

			<!-- 2 · light: sunlight stops at the canopy -->
			<g class="layer layer-light">
				{#each RAYS as r, i (i)}
					<line class="ray" x1={SUN.x + i * 70} y1={SUN.y} x2={r.x} y2={r.y} />
					<line class="ray ray-out" x1={r.x} y1={r.y} x2={r.x + REFLECT_DX} y2={-40} />
					<circle class="bounce" cx={r.x} cy={r.y} r="6">
						{#if !reducedMotion}
							<animate attributeName="r" values="3;30" dur="2.4s" begin={`${i * 0.5}s`} repeatCount="indefinite" />
							<animate attributeName="opacity" values="0.9;0" dur="2.4s" begin={`${i * 0.5}s`} repeatCount="indefinite" />
						{/if}
					</circle>
				{/each}
			</g>

			<!-- 3 · radar: pulses pass the leaves and light up the wood -->
			<g class="layer layer-radar">
				<g clip-path="url(#radar-wedge)">
					{#if reducedMotion}
						{#each [260, 520, 780] as r (r)}
							<circle class="pulse" cx={EMITTER.x} cy={EMITTER.y} {r} />
						{/each}
					{:else}
						{#each [0, 1, 2, 3] as i (i)}
							<circle class="pulse" cx={EMITTER.x} cy={EMITTER.y} r="30">
								<animate attributeName="r" values="30;950" dur="3.6s" begin={`${i * 0.9}s`} repeatCount="indefinite" />
								<animate attributeName="opacity" values="0;0.95;0.8;0" keyTimes="0;0.15;0.75;1" dur="3.6s" begin={`${i * 0.9}s`} repeatCount="indefinite" />
							</circle>
						{/each}
					{/if}
				</g>
				<path class="wood" d="M 1552 962 L 1552 770 Q 1530 700 1460 640" pathLength="1" />
				<path class="wood" d="M 1554 765 Q 1590 690 1660 625" pathLength="1" />
				<path class="wood" d="M 1550 830 Q 1500 800 1440 790" pathLength="1" />
			</g>

			<!-- 4 · soil: the carbon no satellite reaches -->
			<g class="layer layer-soil">
				<polygon
					class="soil"
					points="1700,976 2392,976 2392,1162 2250,1152 2100,1132 1950,1096 1820,1042"
				/>
			</g>
		</svg>

		<!-- Labels: HTML so they stay legible at every width -->
		<div class="labels" aria-hidden="true">
			<span class="label biome" style:left={pct(470, VIEW_W)} style:top={pct(1205, VIEW_H)}>Tropical rainforest</span>
			<span class="label biome" style:left={pct(1310, VIEW_W)} style:top={pct(1205, VIEW_H)}>Temperate woodland</span>
			<span class="label biome" style:left={pct(2110, VIEW_W)} style:top={pct(1205, VIEW_H)}>Boreal forest</span>

			<span class="label for-height left" style:left={pct(690, VIEW_W)} style:top={pct(290, VIEW_H)}>Menara</span>
			<span class="label for-height" style:left={pct(185, VIEW_W)} style:top={pct(262, VIEW_H)}>Elizabeth Tower</span>
			<span class="label for-light" style:left={pct(260, VIEW_W)} style:top={pct(120, VIEW_H)}>Sunlight</span>
			<span class="label for-radar left" style:left={pct(1560, VIEW_W)} style:top={pct(300, VIEW_H)}>P-band radar</span>
			<span class="label for-radar left" style:left={pct(1650, VIEW_W)} style:top={pct(905, VIEW_H)}>Live wood</span>
			<span class="label for-soil left" style:left={pct(1690, VIEW_W)} style:top={pct(1150, VIEW_H)}>Soil carbon</span>
		</div>

		<div class="hotspots">
			{#each spots as s (s.id)}
				<button
					type="button"
					class="hotspot"
					class:is-active={active === s.id}
					style:left={pct(s.x, VIEW_W)}
					style:top={pct(s.y, VIEW_H)}
					aria-pressed={active === s.id}
					aria-label={`${s.n}. ${s.title}`}
					onclick={() => select(s.id)}>{s.n}</button
				>
			{/each}
		</div>
	</div>

	<div class="story">
		<div class="tabs" role="group" aria-label="Stories in the plate">
			{#each spots as s (s.id)}
				<button
					type="button"
					class="tab"
					class:is-active={active === s.id}
					aria-pressed={active === s.id}
					onclick={() => select(s.id)}><span class="tab-n">{s.n}</span>{s.title}</button
				>
			{/each}
		</div>

		<div class="story-text" aria-live="polite">
			{#if active === 'height'}
				<p>
					Menara, a yellow meranti in Sabah's Danum Valley, is <Fig id="menara-height" />{#if taller !== null}, {taller ? 'taller than' : 'not quite as tall as'}{/if}
					the Elizabeth Tower at <Fig id="elizabeth-tower-height" />. Climbers checked it with a tape measure.
					Weighing it is another matter: nobody can lift a tree onto a scale.
				</p>
			{:else if active === 'light'}
				<p>
					Most Earth-watching satellites work like a camera. Sunlight bounces off the top of the canopy and
					back up to the sensor. That shows where the forest is and how green it looks, but almost nothing
					about how much wood stands under the leaves.
				</p>
			{:else if active === 'radar'}
				<p>
					Biomass brings its own light: a radar at <Fig id="biomass-frequency" />, with a wavelength of about
					<Fig id="biomass-wavelength" />. Waves that long slip past leaves and twigs and echo off trunks and
					big branches, which is where a forest keeps its weight. It works from <Fig id="biomass-orbit-altitude" />
					up, by day or night, through cloud.
				</p>
			{:else}
				<p>
					A lot of a forest's carbon is underground, out of reach of any satellite. Boreal forests keep
					<Fig id="boreal-carbon-soil-share" /> of theirs in the soil. The tropics are the other way round:
					<Fig id="tropical-carbon-biomass-share" /> is in living trees. There, the carbon is standing up, waiting
					to be weighed.
				</p>
			{/if}
		</div>
	</div>

	<figcaption class="caption">
		Painted plate. The painting is roughly to scale; the scale rule and height lines are drawn exactly from the
		cited heights. † marks link to sources.
	</figcaption>
</figure>

<style>
	.plate {
		margin: 0;
		background: var(--paper-vellum);
		border-left: 1px solid var(--rule-engraved);
		padding: clamp(1rem, 2.4vw, 2.25rem) clamp(1rem, 2.4vw, 2.25rem) clamp(1rem, 2vw, 1.75rem);
	}

	.plate-art {
		position: relative;
		/* Fit the whole plate, its stories and caption on one screen when the hero is pinned. */
		width: min(100%, calc((100svh - 23rem) * 1.9));
		margin-inline: auto;
		aspect-ratio: 2392 / 1258;
	}

	.plate-art img {
		/* Feather the painting's paper edge into the plate, so no rectangle shows. */
		mask-image:
			linear-gradient(to right, transparent, black 1.2%, black 98.8%, transparent),
			linear-gradient(to bottom, transparent, black 2.5%, black 97.5%, transparent);
		mask-composite: intersect;
	}

	.plate-art img,
	.overlay {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}

	/* ── layers: the active story is full strength, the others recede ───── */
	.layer {
		opacity: 0.28;
		transition: opacity 600ms cubic-bezier(0.2, 0, 0, 1);
	}
	.plate[data-active='height'] .layer-height,
	.plate[data-active='light'] .layer-light,
	.plate[data-active='radar'] .layer-radar,
	.plate[data-active='soil'] .layer-soil {
		opacity: 1;
	}
	.layer-height {
		opacity: 0;
	}

	.scale-rule,
	.scale-tick {
		stroke: var(--ink-umber);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	.scale-text {
		font-family: var(--font-mono);
		font-size: 24px;
		fill: var(--ink-walnut);
	}
	.compare-line {
		stroke: var(--accent-sienna);
		stroke-width: 1.25;
		stroke-dasharray: 0.012 0.008;
		vector-effect: non-scaling-stroke;
	}
	.compare-line.tower {
		stroke: var(--ink-umber);
	}

	.ray {
		stroke: var(--incident);
		stroke-width: 1.5;
		stroke-dasharray: 5 5;
		vector-effect: non-scaling-stroke;
		animation: march 1.2s linear infinite;
	}
	.bounce {
		fill: none;
		stroke: var(--incident);
		stroke-width: 1.25;
		vector-effect: non-scaling-stroke;
	}
	.ray-out {
		stroke-opacity: 0.55;
		animation-direction: reverse;
	}
	@keyframes march {
		to {
			stroke-dashoffset: -10;
		}
	}

	.pulse {
		fill: none;
		stroke: var(--accent-radar);
		stroke-width: 2.5;
		vector-effect: non-scaling-stroke;
	}
	.wood {
		fill: none;
		stroke: var(--accent-radar);
		stroke-width: 3;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		animation: wood 3.6s cubic-bezier(0.2, 0, 0, 1) infinite;
	}
	@keyframes wood {
		0%,
		38% {
			stroke-dashoffset: 1;
			opacity: 0;
		}
		52% {
			opacity: 1;
		}
		70% {
			stroke-dashoffset: 0;
			opacity: 1;
		}
		100% {
			stroke-dashoffset: 0;
			opacity: 0;
		}
	}

	.soil {
		fill: url(#soil-hatch);
		stroke: var(--paper-manilla);
		stroke-width: 1;
		stroke-dasharray: 3 3;
		vector-effect: non-scaling-stroke;
		animation: breathe 4.8s ease-in-out infinite;
	}
	:global(.hatch-line) {
		stroke: var(--paper-manilla);
		stroke-width: 3.5;
	}
	@keyframes breathe {
		0%,
		100% {
			opacity: 0.35;
		}
		50% {
			opacity: 0.9;
		}
	}

	/* ── labels ──────────────────────────────────────────────────────────── */
	.labels {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.label {
		position: absolute;
		transform: translate(-50%, -50%);
		white-space: nowrap;
		font-family: var(--font-mono);
		font-size: clamp(0.72rem, 0.5rem + 0.5vw, 1rem);
		letter-spacing: 0.06em;
		font-variant-caps: all-small-caps;
		color: var(--ink-umber);
		transition: opacity 600ms cubic-bezier(0.2, 0, 0, 1);
	}
	.label.left {
		transform: translate(0, -50%);
	}
	.label.biome {
		font-family: var(--font-serif);
		font-variant-caps: normal;
		letter-spacing: 0.01em;
		font-size: clamp(0.85rem, 0.6rem + 0.62vw, 1.2rem);
		color: var(--ink-walnut);
	}
	.label.for-height,
	.label.for-light,
	.label.for-radar,
	.label.for-soil {
		opacity: 0.35;
	}
	.plate[data-active='height'] .for-height,
	.plate[data-active='light'] .for-light,
	.plate[data-active='radar'] .for-radar,
	.plate[data-active='soil'] .for-soil {
		opacity: 1;
	}

	/* ── hotspots and tabs ───────────────────────────────────────────────── */
	.hotspots {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.hotspot {
		position: absolute;
		transform: translate(-50%, -50%);
		pointer-events: auto;
		width: 2rem;
		height: 2rem;
		padding: 0;
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: var(--ink-umber);
		background: var(--paper-manilla);
		border: 1px solid var(--border-control);
		border-radius: 0;
		cursor: pointer;
		transition:
			background-color 200ms ease,
			color 200ms ease;
	}
	.hotspot::after {
		/* a larger, invisible touch target */
		content: '';
		position: absolute;
		inset: -0.6rem;
	}
	.hotspot:hover,
	.hotspot.is-active {
		background: var(--ink-umber);
		color: var(--paper-manilla);
	}
	.hotspot:focus-visible,
	.tab:focus-visible {
		outline: 2px solid var(--border-control);
		outline-offset: 3px;
	}

	.story {
		display: grid;
		grid-template-columns: minmax(14rem, 0.9fr) 2fr;
		gap: clamp(1rem, 3vw, 3rem);
		margin-top: clamp(1rem, 2vw, 1.75rem);
		padding-top: clamp(0.9rem, 1.6vw, 1.25rem);
		border-top: 1px solid var(--rule-engraved);
	}
	.tabs {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.tab {
		display: flex;
		align-items: baseline;
		gap: 0.7rem;
		min-height: 44px;
		padding: 0.35rem 0;
		font-family: var(--font-sans);
		font-size: 0.98rem;
		text-align: left;
		color: var(--ink-walnut);
		background: none;
		border: 0;
		border-bottom: 1px solid transparent;
		cursor: pointer;
	}
	.tab:hover {
		color: var(--ink-umber);
	}
	.tab.is-active {
		color: var(--ink-sepia);
		border-bottom-color: var(--ink-sepia);
	}
	.tab-n {
		font-family: var(--font-mono);
		font-size: 0.8rem;
	}
	.story-text p {
		margin: 0;
		max-width: 60ch;
		font-size: clamp(1.05rem, 0.95rem + 0.35vw, 1.3rem);
		line-height: 1.55;
		color: var(--ink-umber);
		animation: fade-in 500ms cubic-bezier(0.2, 0, 0, 1);
	}
	@keyframes fade-in {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}

	.caption {
		margin-top: 1rem;
		font-family: var(--font-mono);
		font-size: 0.75rem;
		line-height: 1.5;
		color: var(--ink-walnut);
		max-width: 80ch;
	}

	@media (max-width: 720px) {
		.plate {
			border-left: 0;
			padding-inline: 0.75rem;
		}
		.label.biome {
			width: 24%;
			white-space: normal;
			text-align: center;
			font-size: 0.68rem;
			line-height: 1.15;
		}
		.label:not(.biome),
		.scale-text {
			display: none;
		}
		.hotspot {
			width: 1.6rem;
			height: 1.6rem;
			font-size: 0.75rem;
		}
		.story {
			grid-template-columns: 1fr;
		}
		.tabs {
			flex-direction: row;
			flex-wrap: wrap;
			gap: 0 1rem;
		}
	}

	/* Reduced motion: nothing loops; every layer shows its finished state. */
	.plate.still .ray,
	.plate.still .soil,
	.plate.still .story-text p {
		animation: none;
	}
	.plate.still .wood {
		animation: none;
		stroke-dashoffset: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.ray,
		.soil,
		.story-text p {
			animation: none;
		}
		.wood {
			animation: none;
			stroke-dashoffset: 0;
		}
		.layer,
		.label {
			transition: none;
		}
	}
</style>
