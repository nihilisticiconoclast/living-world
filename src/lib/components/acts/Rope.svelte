<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import facts from '#lib/data/wytham_wood.json';
	import { ropeInSlices, threadAt, type RopeModel, type Strand, type TreeIn } from '#lib/geo/rope.ts';

	/**
	 * One rope spun from the painted Wytham wood. pipeline/plates paints it, from the layout in geo/rope.ts; this
	 * component lets it grow out of the wood, names its two halves, and finds the thread under a pointer.
	 */
	interface Props {
		step: number;
		still?: boolean;
		/** Trees wider than this, in cm, are giants. */
		threshold: number;
		label: string;
	}

	let { step, still = false, threshold, label }: Props = $props();

	// The two painted ropes, in their own drawing units. `grow` is how far along the sheet, in percent, each
	// moment has got: to the right on the wide one, upwards on the tall one.
	const SHAPES = {
		wide: { width: 1600, height: 800, grow: [57, 75, 118], giants: [1342, 188], rest: [1342, 524], rx: 35, ry: 62 },
		tall: { width: 800, height: 940, grow: [53, 71, 118], giants: [196, 140], rest: [604, 140], rx: 60, ry: 34 }
	} as const;

	let width = $state(0);
	let height = $state(0);
	let root = $state<HTMLElement>();
	let close = $state(false);
	let seen = $state(false);
	let trees = $state.raw<TreeIn[] | null>(null);

	const shape = $derived(width > 0 && height > width * 0.66 ? 'tall' : 'wide');
	const art = $derived(SHAPES[shape]);
	/** A very small phone: the words over the cut ends must fit on one line. */
	const tiny = $derived(shape === 'tall' && height < 300);
	/** The tall rope wears its words on top, so on a short screen it shrinks to leave them room. */
	const crown = $derived(shape === 'tall' ? (tiny ? 32 : 62) : 0);
	const bare = $derived(shape === 'tall' ? art.giants[1] - art.ry - 14 : 0);
	const scale = $derived(Math.min(width / art.width, height / art.height, (height - crown) / (art.height - bare)));
	const box = $derived({
		x: (width - art.width * scale) / 2,
		y: Math.max((height - art.height * scale) / 2, crown - bare * scale)
	});
	const reach = $derived(seen || still ? art.grow[Math.min(step, 2)] : 0);
	const few = $derived(step === 3);

	/** Where every thread runs, for whoever touches one. The picture doesn't wait for it. */
	let model = $state.raw<RopeModel | null>(null);
	const drawable = $derived(trees && width > 0 ? trees : null);
	$effect(() => {
		model = null;
		if (!drawable) return;
		const work = ropeInSlices(drawable, { orientation: shape, threshold });
		let timer = 0;
		const next = () => {
			const { done, value } = work.next();
			if (done) model = value;
			else timer = window.setTimeout(next);
		};
		timer = window.setTimeout(next);
		return () => clearTimeout(timer);
	});

	onMount(() => {
		if (!root) return;
		const near = new IntersectionObserver(
			(e) => {
				if (!e.some((q) => q.isIntersecting)) return;
				near.disconnect();
				close = true;
				fetch(asset('data/wytham_trees.json'))
					.then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
					.then((d: { trees: TreeIn[] }) => (trees = d.trees))
					// The painted rope still tells its story; only touching a thread needs the data.
					.catch((err: unknown) => console.error('Act II rope: tree data failed to load', err));
			},
			{ rootMargin: '150% 0px' }
		);
		const inView = new IntersectionObserver((e) => e.some((q) => q.isIntersecting) && ((seen = true), inView.disconnect()), { threshold: 0.4 });
		near.observe(root);
		inView.observe(root);
		return () => {
			near.disconnect();
			inView.disconnect();
		};
	});

	// --- One thread at a time ---
	let chosen = $state<string | null>(null);
	const lit = $derived(model?.strands.find((s) => s.id === chosen) ?? null);
	/** Threads can be touched once they are on the page, from the first moment on. */
	const ready = $derived(!!model && (seen || still));
	let down: [number, number] = [-99, -99];

	function find(e: PointerEvent, slack: number) {
		if (!model || !root || !ready) return null;
		const r = root.getBoundingClientRect();
		const at: [number, number] = [(e.clientX - r.left - box.x) / scale, (e.clientY - r.top - box.y) / scale];
		// Not beyond where the rope has grown to.
		if ((shape === 'wide' ? at[0] / art.width : 1 - at[1] / art.height) * 100 > reach) return null;
		return threadAt(model, at, slack / scale);
	}
	function hover(e: PointerEvent) {
		if (e.pointerType === 'mouse') chosen = find(e, 6)?.id ?? null;
	}
	function tap(e: PointerEvent) {
		if (e.pointerType === 'mouse' || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return;
		chosen = find(e, 18)?.id ?? null;
	}
	$effect(() => {
		void step;
		chosen = null;
	});

	/** For readers without a pointer: walks through the trees, a giant and a small one by turns. */
	let turn = 0;
	function another() {
		if (!model) return;
		const bySize = [...model.strands].sort((a, b) => b.volume - a.volume);
		const hop = (turn * 17) % 40;
		chosen = bySize[turn % 2 ? bySize.length - 200 - hop * 9 : hop].id;
		turn += 1;
	}

	/** The outline of a thread: as wide as the painted one, plus a little. */
	function ribbon(m: RopeModel, s: Strand, extra: number): string {
		const n = s.depth.length;
		const [left, right]: string[][] = [[], []];
		for (let k = 0; k < n; k++) {
			const [i, j] = [Math.max(0, k - 1) * 2, Math.min(n - 1, k + 1) * 2];
			const [dx, dy] = [s.points[j] - s.points[i], s.points[j + 1] - s.points[i + 1]];
			const d = Math.hypot(dx, dy) || 1;
			const h = (s.width * m.taper[k]) / 2 + extra;
			const [x, y] = [s.points[k * 2], s.points[k * 2 + 1]];
			left.push(`${(x - (dy / d) * h).toFixed(1)} ${(y + (dx / d) * h).toFixed(1)}`);
			right.unshift(`${(x + (dy / d) * h).toFixed(1)} ${(y - (dx / d) * h).toFixed(1)}`);
		}
		return `M${left.join('L')}L${right.join('L')}Z`;
	}

	/** How many of the smallest trees it takes to match this one. */
	const worth = $derived.by(() => {
		if (!lit || !model) return 0;
		let sum = 0;
		let n = 0;
		for (const v of model.strands.map((s) => s.volume).sort((a, b) => a - b)) {
			if (sum + v > lit.volume) break;
			sum += v;
			n += 1;
		}
		return n;
	});
	const whole = (v: number) => Math.round(v).toLocaleString('en-GB');
	const cubic = (v: number) => v.toLocaleString('en-GB', { maximumSignificantDigits: v < 1 ? 1 : 2 });

	const names = $derived(
		few
			? { giants: [facts.few.biggest, 'biggest trees'], between: 'hold as much wood as the', rest: [facts.few.smallest, 'smallest'] }
			: { giants: [facts.giants, 'giants'], between: 'half the wood each', rest: [facts.trees - facts.giants, 'other trees'] }
	);
</script>

<div
	class="rope is-{shape}"
	class:is-still={still}
	class:is-tiny={tiny}
	style:--unit="{scale}px"
	bind:this={root}
	bind:clientWidth={width}
	bind:clientHeight={height}
>
	<noscript><img src={asset('plates/rope-wide.webp')} alt="" class="plain" /></noscript>
	{#if width > 0}
		<!-- svelte-ignore a11y_no_static_element_interactions (pointing at a thread is a shortcut; the button below does the same) -->
		<div
			class="art"
			style:left="{box.x}px"
			style:top="{box.y}px"
			style:width="{art.width * scale}px"
			style:height="{art.height * scale}px"
			onpointermove={hover}
			onpointerleave={(e) => e.pointerType === 'mouse' && (chosen = null)}
			onpointerdown={(e) => (down = [e.clientX, e.clientY])}
			onpointerup={tap}
		>
			<div
				class="grown"
				role="img"
				aria-label={label}
			>
				{#if close}
					<img src={asset(`plates/rope-${shape}.webp`)} alt="" decoding="async" />
					<img src={asset(`plates/rope-${shape}-few.webp`)} alt="" decoding="async" class="few" class:is-on={few} />
				{/if}
				<div class="paper" style:transform={shape === 'wide' ? `translateX(${reach - 13}%)` : `translateY(${13 - reach}%)`}></div>
			</div>
			{#if lit && model}
				<svg viewBox="0 0 {art.width} {art.height}" aria-hidden="true">
					<path d={ribbon(model, lit, 5 / scale)} class="halo" />
					<path d={ribbon(model, lit, 1.6 / scale)} class="edge" />
					<path d={ribbon(model, lit, 0.4 / scale)} class="body is-{lit.group}" />
					<ellipse cx={lit.face.cx} cy={lit.face.cy} rx={lit.face.rx + 3 / scale} ry={lit.face.ry + 3 / scale} class="edge" />
					<ellipse cx={lit.face.cx} cy={lit.face.cy} rx={lit.face.rx + 1 / scale} ry={lit.face.ry + 1 / scale} class="body is-{lit.group}" />
				</svg>
			{/if}
		</div>
		<div class="grain" style:background-image="url({asset('plates/grain.webp')})"></div>

		{#each ['giants', 'rest'] as const as half (half)}
			<p
				class="half is-{half}"
				class:is-off={step < 2}
				style:left="{box.x + (art[half][0] + (shape === 'wide' ? art.rx + 26 : 0)) * scale}px"
				style:top="{box.y + (art[half][1] - (shape === 'wide' ? 0 : art.ry + 14)) * scale}px"
			>
				<b>{whole(names[half][0] as number)}</b> <span>{names[half][1]}</span>
			</p>
		{/each}
		<p
			class="between"
			class:is-off={step < 2}
			style:left="{box.x + (shape === 'wide' ? art.giants[0] + art.rx + 26 : art.width / 2) * scale}px"
			style:top="{box.y + (shape === 'wide' ? (art.giants[1] + art.rest[1]) / 2 : art.giants[1] + 24) * scale}px"
		>
			{names.between}
		</p>

		<div class="meet" class:is-off={!lit} aria-live="polite">
			{#if lit}
				<b>Tree {lit.id}</b>
				<span>{whole(lit.dbh)} cm across, {cubic(lit.volume)} m³ of wood{worth > 1 ? `: as much as the ${whole(worth)} smallest trees together` : ''}</span>
			{/if}
		</div>
		{#if few && model}
			<button type="button" class="another" onclick={another}>{lit ? 'Another tree' : 'Meet a tree'}</button>
		{/if}
	{/if}
</div>

<style>
	.rope {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: var(--map-sea-buff);
		border-block: 1.5px solid var(--ink-walnut);
		user-select: none;
		-webkit-user-select: none;
	}

	.plain {
		width: 100%;
		height: auto;
	}

	.art,
	.grown,
	.grown img,
	.art svg,
	.grain {
		position: absolute;
	}

	.grown,
	.grown img,
	.art svg,
	.grain {
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.grain,
	.art svg,
	.half,
	.between,
	.meet {
		pointer-events: none;
	}

	/* The rope grows out of the wood: a sheet of bare paper, thin at its near edge, is drawn off it. Moving a sheet
	   costs the browser almost nothing. Masking the picture instead made it paint the whole rope again every frame. */
	.paper {
		position: absolute;
		inset: 0;
		background: linear-gradient(to right, transparent, var(--map-sea-buff) 13%);
		will-change: transform;
		transition: transform 2200ms cubic-bezier(0.45, 0.05, 0.25, 1);
	}

	.is-tall .paper {
		background: linear-gradient(to top, transparent, var(--map-sea-buff) 13%);
	}

	.few {
		opacity: 0;
		transition: opacity 700ms ease;
	}

	.few.is-on {
		opacity: 1;
	}

	.halo {
		fill: var(--paper-vellum);
		opacity: 0.85;
	}

	.edge {
		fill: var(--ink-sepia);
	}

	.body {
		fill: var(--ramp-biomass-4);
	}

	.body.is-giants {
		fill: var(--ramp-dry-2);
	}

	.half {
		position: absolute;
		display: grid;
		margin: 0;
		transform: translateY(-50%);
		white-space: nowrap;
		transition: opacity 500ms ease 1300ms;
	}

	.half b {
		font: 600 clamp(2.6rem, 1.3rem + 2.7vw, 5rem) / 0.95 var(--font-serif);
		letter-spacing: -0.02em;
		font-variant-numeric: lining-nums;
	}

	.half span,
	.between {
		font: italic 500 clamp(1.05rem, 0.85rem + 0.62vw, 1.55rem) / 1.2 var(--font-place);
		color: var(--ink-umber);
	}

	.half.is-giants b {
		color: var(--accent-sienna);
	}

	.half.is-rest b {
		color: var(--accent-moss);
	}

	.between {
		position: absolute;
		margin: 0;
		width: 6.6em;
		transform: translateY(-50%);
		color: var(--ink-walnut);
		transition: opacity 500ms ease 1600ms;
	}

	.is-tall .half {
		justify-items: center;
		text-align: center;
		transform: translate(-50%, -100%);
	}

	.is-tall .half b {
		font-size: clamp(1.9rem, calc(74 * var(--unit)), 3.2rem);
	}

	.is-tiny .half {
		display: block;
	}

	.is-tiny .half b {
		font-size: 1.4rem;
	}

	.is-tiny .half span {
		font-size: 0.88rem;
	}

	.is-tiny .between {
		display: none;
	}

	.is-tall .between {
		width: 5.4em;
		font-size: clamp(0.95rem, 4vw, 1.4rem);
		transform: translate(-50%, -50%);
		text-align: center;
	}

	.is-off {
		opacity: 0;
		transition: opacity 160ms ease !important;
	}

	.meet {
		position: absolute;
		right: clamp(1rem, 4.5vw, 5rem);
		bottom: clamp(3.4rem, 9%, 6rem);
		display: grid;
		gap: 0.1rem;
		width: min(27rem, 40%);
		min-height: 4.6rem;
		align-content: end;
		text-align: right;
		transition: opacity 160ms ease;
	}

	.meet b {
		font: italic 600 1.5rem / 1.2 var(--font-place);
		color: var(--accent-sienna);
	}

	.meet span {
		font: 500 1rem / 1.35 var(--font-sans);
		color: var(--ink-sepia);
	}

	.another {
		position: absolute;
		right: clamp(1rem, 4.5vw, 5rem);
		bottom: 0.8rem;
		min-height: 2.75rem;
		padding: 0 1rem;
		font: 500 0.95rem / 1 var(--font-sans);
		color: var(--ink-sepia);
		background: var(--paper-vellum);
		border: 1.2px solid var(--border-control);
		cursor: pointer;
	}

	.is-tall .meet {
		left: 0.9rem;
		right: auto;
		top: 36%;
		bottom: auto;
		width: 37%;
		text-align: left;
		align-content: start;
	}

	.is-tall .meet b {
		font-size: 1.15rem;
	}

	.is-tall .meet span {
		font-size: 0.88rem;
	}

	.is-tall .another {
		right: 0.9rem;
		top: 38%;
		bottom: auto;
	}

	.is-still *,
	.is-still {
		transition: none !important;
	}
</style>
