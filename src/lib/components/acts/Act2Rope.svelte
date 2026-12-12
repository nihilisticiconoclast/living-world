<script lang="ts">
	/**
	 * P2-15: Act II coda, "One rope, two halves".
	 * Every live tree in the Wytham Woods plot is one strand: rising from where it stands, twisted
	 * into one rope, cut in two at the large-tree threshold, and shown end-on in two cut faces.
	 * Geometry lives in geo/rope.ts; every number in the text comes from the data or claims.csv.
	 */
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import Fig from '../Fig.svelte';
	import { claim } from '../../data/claims.ts';
	import { buildRope, extremeShares, type RopeModel, type TreeIn } from '../../geo/rope';

	type Dataset = { plot: { width_m: number; height_m: number }; trees: TreeIn[] };

	let data = $state<Dataset | null>(null);
	let failed = $state(false);
	let plateW = $state(0);
	let reducedMotion = $state(false);
	let armed = $state(false);
	let drawn = $state(false);
	let inView = $state(false);
	let sectionEl: HTMLElement | undefined = $state();
	let litId = $state<string | null>(null);
	let focusGroup = $state<'all' | 'giants' | 'rest'>('all');

	const thresholdClaim = claim('wytham-large-tree-diameter');
	const threshold = thresholdClaim ? Number(thresholdClaim.value) : null;

	const orientation = $derived(plateW > 0 && plateW < 720 ? 'portrait' : 'landscape');

	const model = $derived.by<RopeModel | null>(() => {
		if (!data || threshold === null || plateW === 0) return null;
		return buildRope(data.trees, {
			orientation,
			threshold,
			plotW: data.plot.width_m,
			plotH: data.plot.height_m
		});
	});

	const fmt = (n: number) => n.toLocaleString('en-GB');
	const pct = (x: number) => `${Math.round(x * 100)}%`;

	// "The ten biggest trees hold as much wood as the smallest N put together": N from the data.
	const tenMatch = $derived.by(() => {
		if (!model) return null;
		const vols = model.strands.map((s) => s.volume).sort((a, b) => b - a);
		const top10 = extremeShares(vols, 10, 0).top * model.totals.volume;
		let acc = 0;
		for (let k = 1; k <= vols.length; k++) {
			acc += vols[vols.length - k];
			if (acc >= top10) return k;
		}
		return null;
	});

	const lit = $derived(model && litId ? (model.strands.find((s) => s.id === litId) ?? null) : null);

	const pctPos = (x: number, y: number) =>
		model ? `left:${(100 * x) / model.width}%;top:${(100 * y) / model.height}%` : '';

	function pick(ev: Event) {
		const id = (ev.target as Element | null)?.getAttribute?.('data-id');
		if (id) litId = id;
		else if (ev.type === 'pointerdown') litId = null;
	}

	function setGroup(g: 'all' | 'giants' | 'rest') {
		focusGroup = g;
		litId = null;
	}

	function replay() {
		if (reducedMotion) return;
		drawn = false;
		requestAnimationFrame(() => requestAnimationFrame(() => (drawn = true)));
	}

	onMount(() => {
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		reducedMotion = mq.matches;
		armed = !reducedMotion;

		// Build the plate only when it is within a screen of the viewport, so 815 strands
		// don't weigh on the first page load; draw it in once a quarter of it is visible.
		const load = () =>
			fetch(asset('/data/wytham_trees.json'))
				.then((r) => {
					if (!r.ok) throw new Error(`HTTP ${r.status}`);
					return r.json() as Promise<Dataset>;
				})
				.then((d) => {
					data = d;
				})
				.catch((err: unknown) => {
					console.error('Act II rope: tree data failed to load', err);
					failed = true;
				});

		let near: IntersectionObserver | null = null;
		let seen: IntersectionObserver | null = null;
		if (sectionEl && typeof IntersectionObserver === 'function') {
			near = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) {
						near?.disconnect();
						load();
					}
				},
				{ rootMargin: '100% 0px' }
			);
			near.observe(sectionEl);
			seen = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) {
						seen?.disconnect();
						inView = true;
					}
				},
				{ threshold: 0.25 }
			);
			seen.observe(sectionEl);
		} else {
			load();
			inView = true;
		}
		return () => {
			near?.disconnect();
			seen?.disconnect();
		};
	});

	// Draw in once the strands exist and the plate is in view; the two frames let the strands
	// paint in their undrawn state first, so the transition runs.
	$effect(() => {
		if (model && inView && !drawn) {
			requestAnimationFrame(() => requestAnimationFrame(() => (drawn = true)));
		}
	});
</script>

{#snippet notesList(model: RopeModel)}
	<ol class="rope-notes">
		<li class="note note-plot" style={pctPos(610, 690)}>
			<b>{fmt(model.totals.count)} live trees</b> in <Fig id="wytham-plot-area" /> of Wytham Woods,
			each a dot where it stands. One strand rises from every tree.
		</li>
		<li class="note note-rope" style={pctPos(835, 120)}>
			<b>Twisted into one rope.</b> The more wood a tree holds, the thicker its strand. Each colour
			winds round as a stripe as wide as its share of the wood.
		</li>
		<li class="note note-split" style={pctPos(830, 420)}>
			<b>Cut at <Fig id="wytham-large-tree-diameter" /> across.</b> Trees wider than that peel off
			{orientation === 'portrait' ? 'to the left' : 'to the top'}; every other tree goes
			{orientation === 'portrait' ? 'right' : 'below'}.
		</li>
	</ol>
{/snippet}

{#snippet tenNote()}
	{#if tenMatch}
		<p class="note note-ten" style={pctPos(1150, 690)}>
			The ten biggest trees alone hold as much wood as the smallest <b>{fmt(tenMatch)}</b> put
			together.
		</p>
	{/if}
{/snippet}

<section
	class="rope"
	class:is-portrait={orientation === 'portrait'}
	class:is-armed={armed}
	class:is-drawn={drawn || reducedMotion}
	aria-labelledby="rope-heading"
	bind:this={sectionEl}
>
	<div class="rope-plate" bind:clientWidth={plateW}>
		<header class="rope-head">
			<p class="rope-eyebrow">Act II · coda</p>
			<h2 id="rope-heading">One rope, two halves</h2>
			<p class="rope-lede">
				Every live tree in the Wytham plot, laser-scanned and drawn as one strand. Twist them into a
				rope, then cut it in two: the giants on one side, everything else on the other.
			</p>
		</header>

		{#if model}
			<div class="rope-stage">
			<svg
				class="rope-svg"
				viewBox={`0 0 ${model.width} ${model.height}`}
				role="group"
				aria-labelledby="rope-svg-title rope-svg-desc"
				onpointerover={pick}
				onpointerdown={pick}
				onpointerleave={() => (litId = null)}
			>
				<title id="rope-svg-title">
					{model.totals.count} live trees in Wytham Woods drawn as strands of one rope, cut into two
					halves
				</title>
				<desc id="rope-svg-desc">
					Each strand rises from its tree's position in the plot. Its width is the tree's share of the
					rope's cross-section, proportional to woody volume. The rope splits into {model.faces[0]
						.count} trees wider than {threshold} centimetres, holding {pct(model.faces[0].share)} of the
					woody volume, and {model.faces[1].count} other trees holding {pct(model.faces[1].share)}.
				</desc>

				<path class="plot-ground" d={model.plotOutline} />
				<path class="plot-grid" d={model.plotGrid} />

				<g
					class="strands"
					data-focus={litId ? 'one' : focusGroup}
					style:--n={model.strands.length}
				>
					{#each model.strands as s (s.id)}
						<path
							class={`strand c${s.cls}`}
							data-id={s.id}
							data-group={s.group}
							d={s.d}
							stroke-width={s.width}
							pathLength="1"
							style:--d={s.delay}
						/>
					{/each}
				</g>

				{#if lit}
					<path class="strand-lit" d={lit.d} stroke-width={Math.max(2.5, lit.width)} />
				{/if}

				<g class="plot-dots" data-focus={litId ? 'one' : focusGroup}>
					{#each model.strands as s (s.id)}
						<circle
							class={`dot c${s.cls}`}
							data-id={s.id}
							data-group={s.group}
							cx={s.plot[0]}
							cy={s.plot[1]}
							r={Math.max(1.5, Math.max(s.face.rx, s.face.ry) * 0.8)}
						/>
					{/each}
				</g>

				<g class="faces" data-focus={litId ? 'one' : focusGroup}>
					{#each model.faces as f (f.group)}
						<ellipse
							class="face-bark"
							cx={f.cx}
							cy={f.cy}
							rx={f.rx + 5}
							ry={f.ry + 5}
						/>
						<ellipse class="face-wood" cx={f.cx} cy={f.cy} rx={f.rx} ry={f.ry} />
					{/each}
					{#each model.strands as s (s.id)}
						<ellipse
							class={`face-dot c${s.cls}`}
							class:is-lit={s.id === litId}
							data-id={s.id}
							data-group={s.group}
							cx={s.face.cx}
							cy={s.face.cy}
							rx={Math.max(0.6, s.face.rx)}
							ry={Math.max(0.6, s.face.ry)}
						/>
					{/each}
				</g>

				{#if orientation === 'portrait'}
					{#each [model.anchors.plot, model.anchors.gather, model.anchors.split] as a, i}
						<g class="marker" transform={`translate(${a[0] + (i === 0 ? 0 : 92)} ${a[1] + (i === 0 ? 34 : 0)})`}>
							<circle r="17" />
							<text text-anchor="middle" dominant-baseline="central">{i + 1}</text>
						</g>
					{/each}
				{/if}
			</svg>

			{#if orientation === 'landscape'}
				{@render notesList(model)}
			{/if}

			{#each model.faces as f (f.group)}
				<div
					class={`face-label face-label-${f.group}`}
					style={orientation === 'portrait'
						? pctPos(f.cx, f.cy + f.ry + 30)
						: pctPos(f.cx + f.rx + 34, f.cy)}
				>
					<span class="face-count">{fmt(f.count)}</span>
					<span class="face-what">{f.group === 'giants' ? 'giants' : 'other trees'}</span>
					<span class="face-share">{pct(f.share)} of the woody volume</span>
				</div>
			{/each}

			{#if orientation === 'landscape'}
				{@render tenNote()}
			{/if}
			</div>
			{#if orientation === 'portrait'}
				{@render notesList(model)}
				{@render tenNote()}
			{/if}
		{:else if failed}
			<p class="rope-status">The tree data could not load.</p>
		{:else}
			<p class="rope-status">Drawing the trees…</p>
		{/if}
	</div>

	{#if model}
		<div class="rope-controls">
			<div class="rope-buttons" role="group" aria-label="Highlight strands">
				<button
					type="button"
					class="ctrl-btn"
					aria-pressed={focusGroup === 'all' && !litId}
					onclick={() => setGroup('all')}>Every tree</button
				>
				<button
					type="button"
					class="ctrl-btn"
					aria-pressed={focusGroup === 'giants' && !litId}
					onclick={() => setGroup('giants')}>The giants</button
				>
				<button
					type="button"
					class="ctrl-btn"
					aria-pressed={focusGroup === 'rest' && !litId}
					onclick={() => setGroup('rest')}>Everything else</button
				>
				{#if !reducedMotion}
					<button type="button" class="ctrl-btn" onclick={replay}>Replay</button>
				{/if}
			</div>
			<p class="rope-caption" aria-live="polite">
				{#if lit}
					Tree <b>{lit.id}</b>: {lit.dbh.toLocaleString('en-GB', { maximumFractionDigits: 1 })} cm across
					at breast height, {lit.volume.toLocaleString('en-GB', { maximumSignificantDigits: 3 })} m³ of
					wood.
				{:else}
					Point at or tap any strand or dot to follow one tree through the rope.
				{/if}
			</p>
		</div>

		<div class="rope-legend">
			<ul class="key">
				<li><span class="sw c1"></span>Under 20 cm across</li>
				<li><span class="sw c2"></span>20–35 cm</li>
				<li><span class="sw c3"></span>35 cm up to the threshold</li>
				<li><span class="sw c4"></span>Giants, wider than <Fig id="wytham-large-tree-diameter" /></li>
			</ul>
			<p>
				Calders et al. put the giants' share of aboveground biomass at <Fig
					id="wytham-large-tree-biomass-share"
				/>. Here the rope is cut by woody volume measured from the laser scans, so its halves are {pct(
					model.faces[0].share
				)} and {pct(model.faces[1].share)}. Tree positions and the plot are to scale; the fan and rope
				are schematic. Data: Calders et al. (2022), Zenodo 10.5281/zenodo.7307956 (CC BY 4.0).
			</p>
		</div>
	{/if}
</section>

<style>
	.rope {
		position: relative;
	}

	.rope-plate {
		position: relative;
		min-height: 12rem;
	}

	.rope-stage {
		position: relative;
	}

	.rope-head {
		position: absolute;
		top: 0;
		left: 0;
		max-width: min(36rem, 40%);
		z-index: 2;
	}

	.rope-eyebrow {
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		color: var(--accent-sienna);
		margin: 0 0 0.4rem;
	}

	.rope-head h2 {
		font-family: var(--font-serif);
		font-size: clamp(2rem, 1.2rem + 2.6vw, 4rem);
		line-height: 1.02;
		font-weight: 600;
		color: var(--ink-sepia);
		margin: 0 0 0.75rem;
	}

	.rope-lede {
		font-family: var(--font-serif);
		font-size: clamp(1.05rem, 0.9rem + 0.45vw, 1.35rem);
		line-height: 1.45;
		color: var(--ink-umber);
		margin: 0;
	}

	.rope-svg {
		display: block;
		width: 100%;
		height: auto;
		user-select: none;
		touch-action: pan-y;
	}

	.plot-ground {
		fill: var(--paper-vellum);
		stroke: var(--ink-walnut);
		stroke-width: 1.2;
	}

	.plot-grid {
		fill: none;
		stroke: var(--rule-engraved);
		stroke-width: 0.6;
	}

	/* Strands: colour by diameter class, drawn in on first view. */
	.strand {
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
		opacity: 0.78;
		transition: opacity 0.25s ease;
	}

	.strands {
		mix-blend-mode: multiply;
	}

	.c1 {
		stroke: var(--ramp-biomass-3);
		fill: var(--ramp-biomass-3);
	}
	.c2 {
		stroke: var(--ramp-biomass-5);
		fill: var(--ramp-biomass-5);
	}
	.c3 {
		stroke: var(--ramp-change-2);
		fill: var(--ramp-change-2);
	}
	.c4 {
		stroke: var(--ramp-change-1);
		fill: var(--ramp-change-1);
	}
	.strand.c1,
	.strand.c2,
	.strand.c3,
	.strand.c4 {
		fill: none;
	}

	.rope.is-armed .strand {
		stroke-dasharray: 1 1;
		stroke-dashoffset: 1;
	}

	.rope.is-armed.is-drawn .strand {
		stroke-dashoffset: 0;
		transition:
			stroke-dashoffset 2.6s cubic-bezier(0.45, 0.05, 0.25, 1) calc(var(--d) * 0.9s),
			opacity 0.25s ease;
	}

	.rope.is-armed .faces .face-dot {
		opacity: 0;
	}

	.rope.is-armed.is-drawn .faces .face-dot {
		opacity: 1;
		transition: opacity 0.6s ease 2.9s;
	}

	/* Focus: dim everything outside the chosen group or tree. */
	[data-focus='giants'] [data-group='rest'],
	[data-focus='rest'] [data-group='giants'] {
		opacity: 0.1;
	}

	[data-focus='one'] .strand {
		opacity: 0.12;
	}

	[data-focus='one'] .dot,
	[data-focus='one'] .face-dot:not(.is-lit) {
		opacity: 0.3;
	}

	.strand-lit {
		fill: none;
		stroke: var(--ink-sepia);
		stroke-linecap: round;
		stroke-linejoin: round;
		pointer-events: none;
	}

	.dot {
		stroke: var(--paper-vellum);
		stroke-width: 0.5;
		transition: opacity 0.25s ease;
	}

	.face-bark {
		fill: var(--ink-walnut);
	}

	.face-wood {
		fill: var(--paper-cardstock);
		stroke: var(--ink-sepia);
		stroke-width: 1;
	}

	.face-dot {
		stroke: none;
		transition: opacity 0.25s ease;
	}

	.face-dot.is-lit {
		stroke: var(--ink-sepia);
		stroke-width: 1.5;
	}

	.marker circle {
		fill: var(--ink-sepia);
	}

	.marker text {
		fill: var(--paper-vellum);
		font-family: var(--font-mono);
		font-size: 18px;
	}

	/* Notes: positioned over the plate when wide; a numbered list under it when narrow. */
	.rope-notes {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.note {
		position: absolute;
		max-width: 15rem;
		font-family: var(--font-sans);
		font-size: clamp(0.8125rem, 0.72rem + 0.25vw, 0.95rem);
		line-height: 1.4;
		color: var(--ink-umber);
		margin: 0;
	}

	.note b {
		color: var(--ink-sepia);
	}

	.note-ten {
		max-width: 13rem;
		font-family: var(--font-serif);
		font-size: clamp(0.95rem, 0.8rem + 0.4vw, 1.2rem);
		font-style: italic;
		color: var(--ink-sepia);
	}

	.face-label {
		position: absolute;
		transform: translateY(-50%);
		display: flex;
		flex-direction: column;
		line-height: 1.05;
		color: var(--ink-sepia);
	}

	.face-count {
		font-family: var(--font-serif);
		font-size: clamp(1.8rem, 1rem + 2.4vw, 3.4rem);
		font-weight: 600;
	}

	.face-label-giants .face-count {
		color: var(--accent-sienna);
	}

	.face-label-rest .face-count {
		color: var(--accent-moss);
	}

	.face-what {
		font-family: var(--font-serif);
		font-size: clamp(1rem, 0.8rem + 0.5vw, 1.35rem);
	}

	.face-share {
		margin-top: 0.3rem;
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		color: var(--ink-walnut);
	}

	.rope-status {
		font-family: var(--font-serif);
		color: var(--ink-walnut);
		padding: 14rem 0 4rem;
	}

	.rope-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1.5rem;
		margin-top: 0.75rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--rule-engraved);
	}

	.rope-buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.ctrl-btn {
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

	.ctrl-btn[aria-pressed='true'] {
		background: var(--accent-moss);
		color: var(--paper-vellum);
		border-color: var(--accent-moss);
	}

	.ctrl-btn:focus-visible {
		outline: 2px solid var(--accent-sienna);
		outline-offset: 2px;
	}

	.rope-caption {
		flex: 1 1 18rem;
		margin: 0;
		font-family: var(--font-sans);
		font-size: 0.95rem;
		color: var(--ink-umber);
	}

	.rope-legend {
		display: grid;
		grid-template-columns: minmax(0, auto) minmax(0, 1fr);
		gap: 0.75rem 2rem;
		margin-top: 1rem;
		font-family: var(--font-sans);
		font-size: 0.875rem;
		line-height: 1.45;
		color: var(--ink-walnut);
	}

	.rope-legend p {
		margin: 0;
		max-width: 70ch;
	}

	.key {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.3rem;
	}

	.key li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--ink-umber);
	}

	.sw {
		display: inline-block;
		width: 1.6rem;
		height: 0.45rem;
		border-radius: 1px;
	}

	.sw.c1 {
		background: var(--ramp-biomass-3);
	}
	.sw.c2 {
		background: var(--ramp-biomass-5);
	}
	.sw.c3 {
		background: var(--ramp-change-2);
	}
	.sw.c4 {
		background: var(--ramp-change-1);
	}

	/* Narrow: title above, notes as a numbered list below the plate. */
	.rope.is-portrait .rope-head {
		position: static;
		max-width: none;
		margin-bottom: 1rem;
	}

	.rope.is-portrait .rope-notes {
		list-style: decimal;
		padding-left: 1.4rem;
		display: grid;
		gap: 0.6rem;
		margin-top: 1rem;
	}

	.rope.is-portrait .rope-notes .note {
		position: static;
		max-width: none;
	}

	.rope.is-portrait .note-ten {
		position: static;
		max-width: none;
		margin-top: 1rem;
	}

	.rope.is-portrait .face-label {
		transform: translateX(-50%);
		width: 10rem;
		align-items: center;
		text-align: center;
	}

	.rope.is-portrait .rope-legend {
		grid-template-columns: minmax(0, 1fr);
	}

	@media (prefers-reduced-motion: reduce) {
		.strand,
		.dot,
		.face-dot {
			transition: none;
		}
	}
</style>
