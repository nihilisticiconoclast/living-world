<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { asset } from '$app/paths';
	import { logRadii } from '#lib/geo/pledge.ts';

	/**
	 * Two pictures in one frame. First the EU as bare ground, with a pale young tree for every million trees
	 * promised and a green one for every million planted. Then the forests' carbon sink as the end of one great
	 * log, which loses its outer rings. pipeline/pledge.mjs places the trees; pipeline/plates paints the rest.
	 */
	interface Props {
		step: number;
		still?: boolean;
		/** Marks promised and planted: one for every million trees. */
		promised: number;
		planted: number;
		/** The sink then, the target, and where it is heading, in million tonnes of CO2e a year. */
		sink: [then: number, target: number, heading: number];
		years: [then: string, target: string];
		label: string;
	}

	let { step, still = false, promised, planted, sink, years, label }: Props = $props();

	type Marks = { spacing: number; planted: number[][]; promised: number[][] };
	const SHEET = { width: 2760, height: 1560 }; // static/plates/europe.webp
	const BOX = { x: 830, y: 170, width: 1290, height: 1220 }; // the EU on it
	const BEAT = 75; // ms between one planted tree and the next
	const SCATTER = 1500; // ms to set out all the promised ones
	const [LEAFY, FIRS] = [4, 2]; // the painted saplings: four broadleaved, then two firs
	const CELLS = LEAFY + FIRS;

	let width = $state(0);
	let height = $state(0);
	let root = $state<HTMLElement>();
	let marks = $state.raw<Marks | null>(null);
	let close = $state(false);
	let seen = $state(false);

	const wide = $derived(width >= 760 && width > height * 1.1);
	const onMap = $derived(step < 2);
	const map = $derived.by(() => {
		const zoom = wide
			? Math.min((height - 30) / BOX.height, (width * 0.62) / BOX.width)
			: Math.min((width * 1.02) / BOX.width, (height - 40) / BOX.height);
		const x = width * (wide ? 0.585 : 0.5) - (BOX.x + BOX.width / 2) * zoom;
		const y = height * (wide ? 0.51 : 0.54) - (BOX.y + BOX.height / 2) * zoom;
		return { zoom, x, y };
	});
	/** A planted tree is drawn bigger than a promised one, or it could never be found. */
	const treeSize = $derived(Math.max(22, 62 * map.zoom));

	/** Which sapling to draw: firs in the far north, broadleaved trees elsewhere, mixed where they meet. Not data. */
	const kind = (x: number, y: number, i: number) => {
		const mixed = y + 95 * Math.sin(i * 12.9898 + x) * Math.cos(i * 4.137);
		return mixed < 640 ? LEAFY + (i % FIRS) : (i * 7) % LEAFY;
	};

	/** Every promised tree, back row first. Planted ones began as promises too, so all start out pale. */
	const rows = $derived(marks ? [...marks.promised, ...marks.planted].sort((a, b) => a[1] - b[1] || a[0] - b[0]) : []);
	let canvas = $state<HTMLCanvasElement>();
	let pale = $state.raw<HTMLImageElement | null>(null);
	let scattered = false;

	/** Sets the saplings out on the canvas: a few each frame the first time, all at once after that. */
	$effect(() => {
		const [at, sheet, { zoom, x: x0, y: y0 }, go] = [canvas, pale, map, seen || still];
		if (!at || !sheet || !rows.length || !marks || !go || !width) return;
		const sharp = Math.min(3, window.devicePixelRatio || 1);
		at.width = Math.round(width * sharp);
		at.height = Math.round(height * sharp);
		const ctx = at.getContext('2d');
		if (!ctx) return;
		ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
		ctx.imageSmoothingQuality = 'high';
		const cell = sheet.naturalHeight;
		const spacing = marks.spacing * zoom;
		const put = (from: number, to: number) => {
			for (let i = from; i < to; i++) {
				const [x, y] = rows[i];
				const k = kind(x, y, i);
				const s = (spacing * (k < LEAFY ? 1.12 : 1.3) * (1 + 0.12 * Math.sin(i * 7.3))) / 0.86;
				ctx.drawImage(sheet, k * cell, 0, cell, cell, x0 + x * zoom - s / 2, y0 + y * zoom - s * 0.9, s, s);
			}
		};
		if (scattered || still) {
			put(0, rows.length);
			return;
		}
		let done = 0;
		let start = 0;
		let frame = requestAnimationFrame(function more(now) {
			start ||= now;
			const upTo = Math.min(rows.length, Math.ceil(((now - start) / SCATTER) * rows.length));
			put(done, upTo);
			done = upTo;
			if (done < rows.length) frame = requestAnimationFrame(more);
			else scattered = true;
		});
		return () => cancelAnimationFrame(frame);
	});

	onMount(() => {
		if (!root) return;
		const near = new IntersectionObserver(
			(e) => {
				if (!e.some((q) => q.isIntersecting)) return;
				near.disconnect();
				close = true;
				const sheet = new Image();
				sheet.src = asset('plates/promised.webp');
				Promise.all([import('#lib/data/pledge_marks.json'), sheet.decode()])
					.then(([d]) => {
						marks = { spacing: d.spacing, planted: d.planted, promised: d.promised };
						pale = sheet;
					})
					.catch((err: unknown) => console.error('Act II: the promised trees failed to load', err));
			},
			{ rootMargin: '150% 0px' }
		);
		const inView = new IntersectionObserver((e) => e.some((q) => q.isIntersecting) && ((seen = true), inView.disconnect()), { threshold: 0.35 });
		near.observe(root);
		inView.observe(root);
		return () => {
			near.disconnect();
			inView.disconnect();
		};
	});

	// --- Planting, one tree at a time ---
	let count = $state(0);
	$effect(() => {
		const go = step === 1;
		const all = step > 1 || still;
		const ready = !!marks;
		return untrack(() => {
			if (all) {
				count = planted;
				return;
			}
			if (!go || !ready) {
				count = 0;
				return;
			}
			const timer = setInterval(() => {
				count += 1;
				if (count >= planted) clearInterval(timer);
			}, BEAT);
			return () => clearInterval(timer);
		});
	});
	const shown = $derived(still && step === 0 ? 0 : count);

	// --- The log: the area of its face is the sink ---
	const FACE = 0.9774; // the painted log's own radius, as a share of half its picture
	const LIVE = 0.95; // the wood reaches this far under its bark
	const log = $derived.by(() => {
		const big = wide ? Math.min(height * 0.44, width * 0.27) : Math.min(width * 0.44, (height - 128) / 2);
		const [then, target, heading] = logRadii(sink, big);
		return {
			x: width * (wide ? 0.455 : 0.5),
			y: wide ? height * 0.515 : big + 14,
			then,
			target,
			heading,
			half: big / FACE
		};
	});
	const shrunk = $derived(step === 3);
	const share = $derived(shrunk ? log.heading / log.then : 1);
	const clip = $derived(`circle(${(LIVE * share * FACE * 50).toFixed(3)}%)`);
	const whole = (v: number) => v.toLocaleString('en-GB');

	type Tag = { r: number; angle: number; figure: string; words: string; kind: 'then' | 'target' | 'heading'; on: boolean };
	const tags = $derived<Tag[]>([
		{ r: log.then, angle: -44, figure: whole(sink[0]), words: `million tonnes a year, in ${years[0]}`, kind: 'then', on: step >= 2 },
		{ r: log.target, angle: -9, figure: whole(sink[1]), words: `the target for ${years[1]}`, kind: 'target', on: shrunk },
		{ r: log.heading, angle: 28, figure: whole(sink[2]), words: `where it is heading by ${years[1]}`, kind: 'heading', on: shrunk }
	]);
	const spot = (t: Tag) => ({
		x: log.x + t.r * Math.cos((t.angle * Math.PI) / 180),
		y: log.y + t.r * Math.sin((t.angle * Math.PI) / 180)
	});
	const column = $derived(log.x + log.then + Math.max(34, width * 0.045));
</script>

<div
	class="pledge"
	class:is-still={still}
	role="img"
	aria-label={label}
	bind:this={root}
	bind:clientWidth={width}
	bind:clientHeight={height}
>
	<noscript><img src={asset('plates/europe-half.webp')} alt="" class="plain" /></noscript>
	{#if width > 0}
		<div class="map" class:is-back={!onMap}>
			<div class="sheet" style:width="{SHEET.width}px" style:height="{SHEET.height}px" style:transform="translate({map.x}px, {map.y}px) scale({map.zoom})">
				{#if close}
					<img
						src={asset('plates/europe.webp')}
						srcset="{asset('plates/europe-half.webp')} 1380w, {asset('plates/europe.webp')} 2760w"
						sizes={wide ? `${Math.round(SHEET.width * map.zoom)}px` : '500px'}
						alt=""
						decoding="async"
					/>
				{/if}
			</div>
			<canvas bind:this={canvas} class:is-faint={step > 0}></canvas>
			<div class="grain" style:background-image="url({asset('plates/grain.webp')})"></div>
			{#if marks}
				{#each marks.planted as [x, y], i (i)}
					<div
						class="tree"
						class:is-in={i < shown}
						style:width="{treeSize}px"
						style:height="{treeSize}px"
						style:left="{map.x + x * map.zoom - treeSize / 2}px"
						style:top="{map.y + y * map.zoom - treeSize * 0.9}px"
						style:background-image="url({asset('plates/planted.webp')})"
						style:background-position="{(100 * kind(x, y, i)) / (CELLS - 1)}% 0"
					></div>
				{/each}
			{/if}
		</div>

		<div class="tally" class:is-off={!onMap} class:is-narrow={!wide}>
			{#if step === 0}
				<b>{whole(promised)}</b>
				<span>{#if wide}young trees, one for<br />every million promised{:else}young trees,<br />one per million<br />promised{/if}</span>
			{:else}
				<b class="is-green">{whole(shown)}</b>
				<span>of them planted</span>
			{/if}
		</div>

		<div class="log" class:is-in={!onMap} style:left="{log.x}px" style:top="{log.y}px" style:--half="{log.half}px">
			{#if close}
				{#snippet face(name: 'wood' | 'bark', extra: string, clipped = false)}
					<img
						class={extra}
						src={asset(`plates/log-${name}.webp`)}
						srcset="{asset(`plates/log-${name}-half.webp`)} 560w, {asset(`plates/log-${name}.webp`)} 1100w"
						sizes="{Math.round(log.half * 2)}px"
						alt=""
						decoding="async"
						style:clip-path={clipped ? clip : undefined}
						style:transform={name === 'bark' && clipped ? `scale(${share})` : undefined}
						style:--clip={clip}
					/>
				{/snippet}
				<div class="was" class:is-ghost={shrunk}>{@render face('wood', '')}{@render face('bark', '')}</div>
				{@render face('wood', 'live', true)}
				<img
					class="live-bark"
					src={asset('plates/log-bark.webp')}
					srcset="{asset('plates/log-bark-half.webp')} 560w, {asset('plates/log-bark.webp')} 1100w"
					sizes="{Math.round(log.half * 2)}px"
					alt=""
					decoding="async"
					style:transform="scale({share})"
				/>
			{/if}
		</div>

		<svg class="rings">
			<circle cx={log.x} cy={log.y} r={log.target} class="target" class:is-off={!shrunk} />
			{#if wide}
				{#each tags as t (t.kind)}
					{@const p = spot(t)}
					<g class="lead lead-{t.kind}" class:is-off={!t.on}>
						<path d="M{p.x} {p.y}H{column - 8}" />
						<circle cx={p.x} cy={p.y} r="3.4" />
					</g>
				{/each}
			{/if}
		</svg>
		{#each tags as t, i (t.kind)}
			<p
				class="tag tag-{t.kind}"
				class:is-off={!t.on}
				class:is-row={!wide}
				style:left="{wide ? column : width * 0.5}px"
				style:top="{wide ? spot(t).y : log.y + log.then + 26 + i * 34}px"
			>
				<b>{t.figure}</b> <span>{t.words}</span>
			</p>
		{/each}
	{/if}
</div>

<style>
	.pledge {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: var(--map-sea-buff);
		border-block: 1.5px solid var(--ink-walnut);
	}

	.plain {
		width: 100%;
		height: auto;
	}

	.map,
	.grain {
		position: absolute;
		inset: 0;
	}

	.grain {
		pointer-events: none;
	}

	.map {
		transition: opacity 700ms ease;
	}

	.map.is-back {
		opacity: 0.13;
	}

	.sheet {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
	}

	.sheet > * {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
	}

	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		transition: opacity 600ms ease;
	}

	/* Promises step back once planting starts. */
	canvas.is-faint {
		opacity: 0.82;
	}

	.tree {
		position: absolute;
		background-size: 600% 100%;
		background-repeat: no-repeat;
		transform: scale(0);
		transform-origin: 50% 90%;
	}

	.tree.is-in {
		transform: none;
		transition: transform 460ms cubic-bezier(0.2, 1.7, 0.4, 1);
	}

	.tally {
		position: absolute;
		left: clamp(1.4rem, 4.2vw, 5rem);
		bottom: 13%;
		display: grid;
		gap: 0.1rem;
		transition: opacity 300ms ease;
	}

	.tally b {
		font: 600 clamp(3.4rem, 1.5rem + 4.6vw, 7rem) / 0.95 var(--font-serif);
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums lining-nums;
		color: var(--ink-sepia);
	}

	.tally b.is-green {
		color: var(--accent-moss);
	}

	.tally span {
		font: italic 500 clamp(1.05rem, 0.85rem + 0.75vw, 1.6rem) / 1.25 var(--font-place);
		color: var(--ink-umber);
	}

	.tally.is-narrow {
		left: 1rem;
		top: 0.8rem;
		bottom: auto;
	}

	.tally.is-narrow b {
		font-size: 2.7rem;
	}

	.tally.is-narrow span {
		font-size: 1rem;
	}

	.is-off {
		opacity: 0 !important;
	}

	/* --- The log --- */
	.log {
		--swing: 1700ms cubic-bezier(0.5, 0, 0.15, 1);
		position: absolute;
		width: 0;
		height: 0;
		opacity: 0;
		transform: scale(0.72);
		transition:
			opacity 420ms ease,
			transform 900ms cubic-bezier(0.2, 0.9, 0.25, 1);
	}

	.log.is-in {
		opacity: 1;
		transform: none;
	}

	.log img {
		position: absolute;
		left: calc(-1 * var(--half));
		top: calc(-1 * var(--half));
		width: calc(2 * var(--half));
		height: calc(2 * var(--half));
		max-width: none;
	}

	.was {
		transition: opacity 900ms ease;
	}

	/* What the log has lost stays behind as a stain on the paper. */
	.was.is-ghost {
		opacity: 0.26;
	}

	.live {
		transition: clip-path var(--swing);
	}

	.live-bark {
		transition: transform var(--swing);
	}

	.rings {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}

	.rings circle,
	.rings path {
		fill: none;
	}

	.target {
		stroke: var(--accent-sienna);
		stroke-width: 2.4;
		stroke-dasharray: 9 7;
		transition: opacity 500ms ease 1300ms;
	}

	.lead,
	.tag {
		transition: opacity 500ms ease 1300ms;
	}

	.lead-then,
	.tag-then {
		transition-delay: 500ms;
	}

	.target.is-off,
	.lead.is-off,
	.tag.is-off {
		transition: opacity 160ms ease;
	}

	.lead path {
		stroke: var(--ink-walnut);
		stroke-width: 1.2;
	}

	.lead circle {
		fill: var(--ink-walnut);
	}

	.lead-target path,
	.lead-heading path {
		stroke: var(--accent-sienna);
	}

	.lead-target circle,
	.lead-heading circle {
		fill: var(--accent-sienna);
	}

	.tag {
		position: absolute;
		display: grid;
		margin: 0;
		transform: translateY(-50%);
		white-space: nowrap;
	}

	.tag b {
		font: 600 clamp(2.4rem, 1.3rem + 2.3vw, 4.4rem) / 1 var(--font-serif);
		letter-spacing: -0.02em;
		font-variant-numeric: lining-nums;
		color: var(--ink-sepia);
	}

	.tag span {
		font: italic 500 clamp(1rem, 0.85rem + 0.55vw, 1.45rem) / 1.25 var(--font-place);
		color: var(--ink-umber);
	}

	.tag-target b,
	.tag-heading b {
		color: var(--accent-sienna);
	}

	.tag.is-row {
		display: block;
		transform: translate(-50%, -50%);
	}

	.tag.is-row b {
		font-size: 1.7rem;
	}

	/* The same dashes as the ring it names. */
	.tag-target.is-row::before {
		content: '';
		display: inline-block;
		width: 1.9rem;
		margin-right: 0.5rem;
		vertical-align: middle;
		border-top: 2.4px dashed var(--accent-sienna);
	}

	.is-still *,
	.is-still {
		transition: none !important;
	}
</style>
