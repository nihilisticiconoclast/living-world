<script lang="ts">
	/**
	 * P2-17: Act II, Europe: "The promise and the planting".
	 * 3,000 tree marks over the EU-27 (one per million trees pledged), 38 of them filled in (one per
	 * million planted), and the EU forest sink as log faces whose areas are proportional to it.
	 * Geometry lives in geo/pledge.ts; every figure comes from claims.csv via sources.json.
	 */
	import { onMount } from 'svelte';
	import { geoPath, type GeoPermissibleObjects } from 'd3-geo';
	import type { Topology, GeometryCollection } from 'topojson-specification';
	import type { FeatureCollection, Geometry } from 'geojson';
	import Fig from '../Fig.svelte';
	import { claim, claimYear, num } from '../../data/claims.ts';
	import sources from '../../data/sources.json';
	import {
		EU27,
		buildPledge,
		europeanEU,
		logRadii,
		nearEurope,
		parseCounts,
		treesPath,
		type PledgeModel
	} from '../../geo/pledge';

	const MAP_W = 1000;
	const MAP_H = 940;
	const SEED = 20261219;
	const GROW_MS = 110;
	const GHOST_MS = 900;

	// Counts from the verified claim: "38 million of 3 billion".
	const pledgeClaim = claim('eu-trees-planted');
	const [plantedTrees, pledgedTrees] = pledgeClaim ? parseCounts(String(pledgeClaim.value)) : [];
	const markCount = pledgedTrees ? Math.round(pledgedTrees / 1e6) : 0;
	const plantedCount = plantedTrees ? Math.round(plantedTrees / 1e6) : 0;

	const sink2010 = num('eu-sink-2010');
	const sinkTarget = num('eu-sink-2030-target');
	const sinkBaU = num('eu-sink-2030-projected');
	// Years from the verified claims' sentences (rule 12: no typed years).
	const yearThen = claimYear('eu-sink-2010');
	const yearTarget = claimYear('eu-sink-2030-target');
	const sinkReady = sink2010 !== null && sinkTarget !== null && sinkBaU !== null;
	const [r2010, rTarget, rBaU] = sinkReady
		? logRadii([sink2010!, sinkTarget!, sinkBaU!], 112)
		: [0, 0, 0];
	const declinePct = sinkReady ? Math.round(100 * (1 - sinkBaU! / sink2010!)) : null;
	const shortPct = sinkReady ? Math.round(100 * (1 - sinkBaU! / sinkTarget!)) : null;

	type SourceEntry = { text?: string; source: { url: string; title: string; locator: string } };
	const S = sources as unknown as Record<string, SourceEntry>;
	const NOTES = [
		'eu-harvest-cut-needed',
		'europe-harvest-share-of-losses',
		'europe-spruce-disturbance-fivefold'
	];

	let model = $state.raw<PledgeModel | null>(null);
	let landPath = $state('');
	let euPath = $state('');
	let ghostPath = $state('');
	let failed = $state(false);
	let reducedMotion = $state(false);
	let started = $state(false);
	let ghostIn = $state(false);
	let shown = $state(0);
	let sectionEl: HTMLElement | undefined = $state();
	let timers: ReturnType<typeof setTimeout>[] = [];

	const markSize = $derived(model ? model.spacing * 0.62 : 0);
	const plantedPts = $derived(model ? model.planted.map((i) => model!.marks[i]) : []);
	const fmt = (n: number) => n.toLocaleString('en-GB');
	const pledgedWords = pledgedTrees
		? pledgedTrees >= 1e9
			? `${fmt(pledgedTrees / 1e9)} billion`
			: `${fmt(pledgedTrees / 1e6)} million`
		: '';

	function clearTimers() {
		for (const t of timers) clearTimeout(t);
		timers = [];
	}

	function play() {
		clearTimers();
		if (reducedMotion) {
			ghostIn = true;
			shown = plantedCount;
			return;
		}
		ghostIn = false;
		shown = 0;
		timers.push(setTimeout(() => (ghostIn = true), 60));
		for (let k = 1; k <= plantedCount; k++) {
			timers.push(setTimeout(() => (shown = k), GHOST_MS + k * GROW_MS));
		}
	}

	async function build() {
		try {
			const [atlas, tc] = await Promise.all([
				import('world-atlas/countries-50m.json'),
				import('topojson-client')
			]);
			// Yield between steps so no single task blocks the page for long.
			const tick = () => new Promise((r) => setTimeout(r, 0));
			const topology = atlas.default as unknown as Topology<{
				countries: GeometryCollection<{ name?: string }>;
				land: GeometryCollection;
			}>;
			const countries = tc.feature(topology, topology.objects.countries) as FeatureCollection<
				Geometry,
				{ name?: string }
			>;
			await tick();
			const eu = europeanEU(countries);
			const m = buildPledge(eu, {
				width: MAP_W,
				height: MAP_H,
				pad: 18,
				count: markCount,
				planted: plantedCount,
				seed: SEED
			});
			await tick();
			const draw = geoPath(
				m.projection.clipExtent([
					[0, 0],
					[MAP_W, MAP_H]
				])
			).digits(1);
			const neighbours = {
				type: 'FeatureCollection' as const,
				features: nearEurope(countries.features.filter((f) => !(String(f.id) in EU27)))
			};
			landPath = draw(neighbours as unknown as GeoPermissibleObjects) ?? '';
			euPath = draw(eu as unknown as GeoPermissibleObjects) ?? '';
			await tick();
			ghostPath = treesPath(m.marks, m.spacing * 0.62);
			model = m;
		} catch (err) {
			console.error('Act II pledge: map failed to load', err);
			failed = true;
		}
	}

	onMount(() => {
		reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		let near: IntersectionObserver | null = null;
		let seen: IntersectionObserver | null = null;
		if (sectionEl && typeof IntersectionObserver === 'function') {
			near = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) {
						near?.disconnect();
						build();
					}
				},
				{ rootMargin: '100% 0px' }
			);
			near.observe(sectionEl);
			seen = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) {
						seen?.disconnect();
						started = true;
					}
				},
				{ threshold: 0.3 }
			);
			seen.observe(sectionEl);
		} else {
			build();
			started = true;
		}
		return () => {
			near?.disconnect();
			seen?.disconnect();
			clearTimers();
		};
	});

	// Start planting once the map exists and the plate is in view.
	let played = false;
	$effect(() => {
		if (model && started && !played) {
			played = true;
			play();
		}
	});
</script>

<section
	class="pledge"
	class:is-ghost-in={ghostIn}
	aria-labelledby="pledge-heading"
	bind:this={sectionEl}
>
	<header class="pledge-head">
		<p class="pledge-eyebrow">Act II · Europe</p>
		<h2 id="pledge-heading">The promise and the planting</h2>
		<p class="pledge-lede">
			The EU has pledged {pledgedWords} new trees. Here is that promise as {fmt(markCount)} marks,
			one for every million trees, spread evenly over the EU's land. Watch how many fill in.
		</p>
	</header>

	<div class="pledge-grid">
		<div class="counter" aria-live="polite">
			<span class="counter-n">{fmt(shown)} million</span>
			<span class="counter-of">planted, of {pledgedWords} promised</span>
			{#if pledgeClaim}
				<p class="counter-src">
					{S['eu-trees-planted']?.text}<sup class="ref"
						><a
							href={pledgeClaim.source.url}
							target="_blank"
							rel="noopener noreferrer"
							aria-label={`Source: ${pledgeClaim.source.title}`}>†</a
						></sup
					>.
				</p>
			{/if}
			{#if !reducedMotion && model}
				<button type="button" class="ctrl-btn" onclick={play}>Plant again</button>
			{/if}
		</div>

		<figure class="pledge-map">
			{#if model}
				<svg
					viewBox={`0 0 ${MAP_W} ${MAP_H}`}
					role="img"
					aria-labelledby="pledge-map-title pledge-map-desc"
				>
					<title id="pledge-map-title">
						{fmt(markCount)} tree marks across the EU, {fmt(plantedCount)} of them filled in
					</title>
					<desc id="pledge-map-desc">
						A map of the {Object.keys(EU27).length} EU countries in an equal-area projection, covered evenly with {fmt(
							markCount
						)} small outlined trees, one per million trees pledged. {fmt(plantedCount)} are filled in, one
						per million trees planted when the study was published.
					</desc>
					<rect class="sea" x="0" y="0" width={MAP_W} height={MAP_H} />
					<path class="land" d={landPath} />
					<path class="eu" d={euPath} />
					<path class="ghosts" d={ghostPath} stroke-width={Math.max(0.5, markSize * 0.12)} />
					<rect class="neatline" x="0.75" y="0.75" width={MAP_W - 1.5} height={MAP_H - 1.5} />
					<g class="planted">
						{#each plantedPts as p, k (k)}
							<g transform={`translate(${p.x} ${p.y})`}>
								<circle class="halo" class:is-in={k < shown} cy={-markSize * 0.5} r={markSize * 1.5} />
								<circle class="pulse" class:is-in={k < shown} cy={-markSize * 0.5} r={markSize * 2.2} />
								<path
									class="tree"
									class:is-in={k < shown}
									d={treesPath([{ x: 0, y: 0 }], markSize * 2.6)}
								/>
							</g>
						{/each}
					</g>
				</svg>
			{:else if failed}
				<p class="pledge-status">The map could not load.</p>
			{:else}
				<p class="pledge-status">Drawing the map…</p>
			{/if}
			<figcaption>
				EU-27 in Lambert azimuthal equal-area, so evenly spaced marks are evenly spread on the
				ground. Overseas regions are left out. Each mark is a million trees; the filled marks are
				placed at random: their count is real, their positions are not. Map: Natural Earth 1:50m.
			</figcaption>
		</figure>

		<div class="pledge-side">
			{#if sinkReady}
				<div class="sink">
					<h3>The forest carbon sink, as cut logs</h3>
					<svg viewBox="0 0 560 300" role="img" aria-labelledby="sink-title">
						<title id="sink-title">
							EU forest carbon sink: {sink2010} in {yearThen}; {yearTarget} target {sinkTarget}; projected {sinkBaU}
							on the current course; million tonnes of CO2 equivalent a year
						</title>
						<defs>
							<pattern
								id="sink-hatch"
								width="7"
								height="7"
								patternUnits="userSpaceOnUse"
								patternTransform="rotate(45)"
							>
								<line x1="0" y1="0" x2="0" y2="7" class="hatch-line" />
							</pattern>
						</defs>
						<!-- 2010 -->
						<g transform="translate(140 140)">
							<circle class="bark" r={r2010 + 6} />
							<circle class="wood" r={r2010} />
							{#each [0.25, 0.45, 0.62, 0.78, 0.9] as f (f)}
								<circle class="ring" r={r2010 * f} />
							{/each}
						</g>
						<!-- 2030: target ring, shortfall, business-as-usual log -->
						<g transform="translate(410 140)">
							<circle class="gap" r={rTarget} />
							<circle class="target" r={rTarget} />
							<circle class="bark" r={rBaU + 5} />
							<circle class="wood" r={rBaU} />
							{#each [0.3, 0.55, 0.78] as f (f)}
								<circle class="ring" r={rBaU * f} />
							{/each}
						</g>
						<path class="arrow" d={`M${140 + r2010 + 14} 140 L${410 - rTarget - 12} 140`} />
						<path class="arrow-head" d={`M${410 - rTarget - 12} 140 l-9 -5 v10 z`} />
					</svg>
					<div class="sink-labels">
						<p><b>{yearThen}</b><Fig id="eu-sink-2010" unit="Mt CO₂e a year" /></p>
						<p>
							<b>{yearTarget}</b>target <Fig id="eu-sink-2030-target" unit="Mt" /> (dashed ring); on the current
							course <Fig id="eu-sink-2030-projected" unit="Mt" />
						</p>
					</div>
					<p class="sink-note">
						A fall of <b>{declinePct}%</b> from {yearThen}, and <b>{shortPct}%</b> short of the target (hatched).
						Log areas are proportional to the sink.
					</p>
				</div>
			{/if}

			<ul class="notes">
				{#each NOTES as id (id)}
					{#if S[id]?.text}
						<li>
							{S[id].text}<sup class="ref"
								><a
									href={S[id].source.url}
									target="_blank"
									rel="noopener noreferrer"
									aria-label={`Source: ${S[id].source.title}`}>†</a
								></sup
							>.
						</li>
					{/if}
				{/each}
			</ul>
		</div>
	</div>
</section>

<style>
	.pledge-head {
		max-width: 52rem;
		margin-bottom: 1.25rem;
	}

	.pledge-eyebrow {
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		color: var(--accent-sienna);
		margin: 0 0 0.4rem;
	}

	.pledge-head h2 {
		font-family: var(--font-serif);
		font-size: clamp(2rem, 1.2rem + 2.6vw, 4rem);
		line-height: 1.02;
		font-weight: 600;
		color: var(--ink-sepia);
		margin: 0 0 0.75rem;
	}

	.pledge-lede {
		font-family: var(--font-serif);
		font-size: clamp(1.05rem, 0.9rem + 0.45vw, 1.35rem);
		line-height: 1.45;
		color: var(--ink-umber);
		margin: 0;
	}

	.pledge-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.65fr) minmax(18rem, 1fr);
		grid-template-areas:
			'map counter'
			'map side';
		grid-template-rows: auto 1fr;
		gap: 0 3rem;
		align-items: start;
	}

	.pledge-map {
		grid-area: map;
	}

	.counter {
		grid-area: counter;
	}

	.pledge-side {
		grid-area: side;
	}

	.pledge-map {
		margin: 0 0 1.5rem;
	}

	.pledge-map svg {
		display: block;
		width: 100%;
		height: auto;
	}

	.sea {
		fill: var(--paper-manilla);
	}

	.neatline {
		fill: none;
		stroke: var(--ink-walnut);
		stroke-width: 1.5;
	}

	.halo {
		fill: var(--ramp-biomass-3);
		opacity: 0;
		transition: opacity 0.4s ease;
	}

	.halo.is-in {
		opacity: 0.55;
	}

	.land {
		fill: var(--paper-cardstock);
		stroke: var(--rule-engraved);
		stroke-width: 0.6;
	}

	.eu {
		fill: var(--paper-vellum);
		stroke: var(--ink-walnut);
		stroke-width: 0.7;
		stroke-linejoin: round;
	}

	.ghosts {
		fill: none;
		stroke: var(--ink-walnut);
		opacity: 0;
		transition: opacity 0.9s ease;
	}

	.pledge.is-ghost-in .ghosts {
		opacity: 0.55;
	}

	.planted .tree {
		fill: var(--accent-moss);
		stroke: var(--paper-vellum);
		stroke-width: 0.8;
		transform: scale(0);
		transform-box: fill-box;
		transform-origin: 50% 100%;
	}

	.planted .tree.is-in {
		transform: scale(1);
		transition: transform 0.45s cubic-bezier(0.2, 1.7, 0.4, 1);
	}

	.pulse {
		transform-box: fill-box;
		transform-origin: 50% 50%;
		fill: none;
		stroke: var(--accent-moss);
		stroke-width: 1.5;
		opacity: 0;
	}

	.pulse.is-in {
		animation: pulse 1.1s ease-out 1;
	}

	@keyframes pulse {
		from {
			opacity: 0.9;
			transform: scale(0.3);
		}
		to {
			opacity: 0;
			transform: scale(1.6);
		}
	}

	figcaption {
		margin-top: 0.6rem;
		font-family: var(--font-sans);
		font-size: 0.8125rem;
		line-height: 1.45;
		color: var(--ink-walnut);
		max-width: 70ch;
	}

	.pledge-status {
		font-family: var(--font-serif);
		color: var(--ink-walnut);
		padding: 10rem 0;
	}

	.counter {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		padding-bottom: 1.25rem;
		border-bottom: 1px solid var(--rule-engraved);
	}

	.counter-n {
		font-family: var(--font-serif);
		font-size: clamp(2.6rem, 1.6rem + 3vw, 4.6rem);
		font-weight: 600;
		line-height: 1;
		color: var(--accent-moss);
		font-variant-numeric: tabular-nums;
	}

	.counter-of {
		font-family: var(--font-serif);
		font-size: clamp(1.05rem, 0.9rem + 0.5vw, 1.4rem);
		color: var(--ink-sepia);
	}

	.counter-src {
		margin: 0.6rem 0 0.4rem;
		font-family: var(--font-sans);
		font-size: 0.875rem;
		color: var(--ink-umber);
	}

	.sink {
		padding: 1.25rem 0;
		border-bottom: 1px solid var(--rule-engraved);
	}

	.sink h3 {
		font-family: var(--font-serif);
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--ink-sepia);
		margin: 0 0 0.5rem;
	}

	.sink svg {
		display: block;
		width: 100%;
		max-width: 34rem;
		height: auto;
	}

	.bark {
		fill: var(--ink-walnut);
	}

	.wood {
		fill: var(--ramp-change-2);
	}

	.ring {
		fill: none;
		stroke: var(--ramp-change-1);
		stroke-width: 1;
		opacity: 0.45;
	}

	.target {
		fill: none;
		stroke: var(--accent-sienna);
		stroke-width: 2;
		stroke-dasharray: 6 5;
	}

	.gap {
		fill: url(#sink-hatch);
	}

	.hatch-line {
		stroke: var(--accent-sienna);
		stroke-width: 1.6;
		opacity: 0.8;
	}

	.arrow {
		stroke: var(--ink-walnut);
		stroke-width: 1.5;
	}

	.arrow-head {
		fill: var(--ink-walnut);
	}

	.sink-labels {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
		font-family: var(--font-sans);
		font-size: 0.9rem;
		color: var(--ink-umber);
	}

	.sink-labels p {
		margin: 0;
	}

	.sink-labels b {
		display: block;
		font-family: var(--font-serif);
		font-size: 1.15rem;
		color: var(--ink-sepia);
	}

	.sink-note {
		margin: 0.75rem 0 0;
		font-family: var(--font-serif);
		font-size: 1.05rem;
		line-height: 1.45;
		color: var(--ink-sepia);
	}

	.notes {
		list-style: none;
		margin: 1.25rem 0 0;
		padding: 0;
		display: grid;
		gap: 0.75rem;
		font-family: var(--font-sans);
		font-size: 0.925rem;
		line-height: 1.45;
		color: var(--ink-umber);
	}

	.notes li {
		padding-left: 0.9rem;
		border-left: 2px solid var(--ramp-change-2);
	}

	.ref a {
		color: var(--ink-walnut);
		text-decoration: none;
		padding-inline-start: 0.1em;
	}

	.ctrl-btn {
		align-self: flex-start;
		margin-top: 0.5rem;
		min-height: 44px;
		padding: 0.4rem 0.9rem;
		font-family: var(--font-sans);
		font-size: 0.9rem;
		color: var(--ink-sepia);
		background: var(--paper-vellum);
		border: 1px solid var(--border-control);
		border-radius: 2px;
		cursor: pointer;
	}

	.ctrl-btn:focus-visible {
		outline: 2px solid var(--accent-sienna);
		outline-offset: 2px;
	}

	@media (max-width: 900px) {
		.pledge-grid {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'counter' 'map' 'side';
			grid-template-rows: auto;
		}

		/* The counter sits just above the map, so both are in view while the trees are planted. */
		.counter {
			border-bottom: 0;
			padding-bottom: 0.75rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ghosts,
		.halo,
		.planted .tree.is-in {
			transition: none;
		}
		.pulse.is-in {
			animation: none;
		}
	}
</style>
