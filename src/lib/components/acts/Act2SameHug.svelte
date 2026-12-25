<script lang="ts">
	/**
	 * P2-19: Act II, "The same hug".
	 * One tree whose 4,136 leaves are real, measured trees, all with the same trunk. Each leaf hangs
	 * at its own tree's true height, from the driest home on the left to the wettest on the right.
	 * Data and branches: pipeline/same_hug.py. Geometry: geo/hug.ts. Every number in the text comes
	 * from data/same_hug.json (written by the pipeline, checked by hug.test.ts) or the tree records.
	 */
	import { onMount, untrack } from 'svelte';
	import { asset } from '$app/paths';
	import '#lib/styles/fonts.css';
	import facts from '../../data/same_hug.json';
	import {
		capital,
		growTree,
		LEAF_SHAPES,
		leavesUpwards,
		metres,
		mix,
		nearestLeaf,
		rampSteps,
		RIB,
		stack,
		thickness,
		thread,
		type HugRecords,
		type HugSheet,
		type HugTree
	} from '../../geo/hug';

	type SheetName = 'wide' | 'mid' | 'narrow';
	type Anchor = 'start' | 'middle' | 'end';
	type Spot = { x: number; y: number; anchor: Anchor; from: [number, number] };
	type Mark = 'tallest' | 'shortest' | 'holm';

	/** Where the words go. Drawing units, tuned to each sheet; leaders find their leaves by index. */
	const WORDS: Record<
		SheetName,
		{
			leaf: number;
			name: number;
			fact: number;
			dims: { left: number; right: number; size: number } | null;
			heights: { x: number; anchor: Anchor; upperFrom: number };
			axisY: number;
			notes: Partial<Record<Mark, Spot>>;
			trunk: [number, number];
			pines: { spain: Spot; poland: Spot };
			brief: boolean;
		}
	> = {
		wide: {
			leaf: 11,
			name: 18,
			fact: 15.5,
			dims: { left: 66, right: 1326, size: 26 },
			heights: { x: 1392, anchor: 'end', upperFrom: 760 },
			axisY: 839,
			notes: {
				tallest: { x: 1148, y: 36, anchor: 'end', from: [1153, 46] },
				shortest: { x: 500, y: 773, anchor: 'end', from: [504, 767] },
				holm: { x: 206, y: 773, anchor: 'middle', from: [206, 755] }
			},
			trunk: [640, 773],
			pines: {
				poland: { x: 762, y: 226, anchor: 'start', from: [751, 212] },
				spain: { x: 768, y: 719, anchor: 'start', from: [763, 712] }
			},
			brief: false
		},
		mid: {
			leaf: 8.2,
			name: 16.5,
			fact: 14,
			dims: { left: 44, right: 704, size: 20 },
			heights: { x: 754, anchor: 'end', upperFrom: 400 },
			axisY: 769,
			notes: {
				tallest: { x: 744, y: 20, anchor: 'end', from: [622, 43] },
				shortest: { x: 270, y: 705, anchor: 'end', from: [274, 699] }
			},
			trunk: [356, 705],
			pines: {
				poland: { x: 404, y: 144, anchor: 'middle', from: [404, 168] },
				spain: { x: 456, y: 666, anchor: 'start', from: [451, 660] }
			},
			brief: true
		},
		narrow: {
			leaf: 5.7,
			name: 15,
			fact: 13.5,
			dims: null,
			heights: { x: 6, anchor: 'start', upperFrom: 0 },
			axisY: 632,
			notes: {
				tallest: { x: 252, y: 19, anchor: 'end', from: [256, 15] },
				shortest: { x: 128, y: 573, anchor: 'end', from: [131, 568] }
			},
			trunk: [192, 573],
			pines: {
				poland: { x: 184, y: 163, anchor: 'end', from: [187, 171] },
				spain: { x: 243, y: 534, anchor: 'start', from: [239, 529] }
			},
			brief: true
		}
	};
	const GROW_MS = 2600;
	const trunkCm = (facts.trunk_cm[0] + facts.trunk_cm[1]) / 2;
	const wythamByHeight = [...facts.wytham].sort((a, b) => a.height_m - b.height_m);
	const [wythamLow, wythamHigh] = [wythamByHeight[0], wythamByHeight[wythamByHeight.length - 1]];
	const wythamCount = ['no', 'one', 'two', 'three', 'four', 'five', 'six'][facts.wytham.length] ?? String(facts.wytham.length);
	/** What the three marks on the climate band say; hug.test.ts pins them to the pipeline's thresholds. */
	const THIRST_WORDS = ['rain meets half the air’s thirst', 'all of it', '1½ times over'];
	/** Leaf shapes in reading order, each shown in the colour of a home it often has. */
	const KEY: [shape: number, stop: number][] = [
		[1, 3],
		[2, 7],
		[4, 2],
		[3, 5],
		[5, 6],
		[6, 6],
		[7, 8],
		[8, 7],
		[9, 5],
		[0, 7]
	];

	let root = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	let wood = $state<HTMLCanvasElement>();
	let foliage = $state<HTMLCanvasElement>();
	let width = $state(0);
	let paintWidth = $state(0); // follows `width` once a resize has settled
	let near = $state(false);
	let inView = $state(false);
	let reducedMotion = $state(false);
	let failed = $state(false);
	let labelled = $state(false);
	let colours = $state.raw<{ ink: string; paper: string; steps: string[] } | null>(null);
	// Big and never changed in place, so kept out of deep proxies (LW-13).
	let records = $state.raw<HugRecords | null>(null);
	let sheet = $state.raw<{ name: SheetName; data: HugSheet } | null>(null);
	let story = $state<'pines' | 'wytham' | 'leaf'>('pines');
	let picked = $state<number | null>(null);

	let grown = false;

	const layout = $derived<SheetName | null>(!width ? null : width < 640 ? 'narrow' : width < 1080 ? 'mid' : 'wide');
	const words = $derived(WORDS[layout ?? 'narrow']);
	// While a resize is fetching another layout's sheet there is no tree, rather than a stretched one.
	const tree = $derived.by<HugTree | null>(() =>
		records && sheet?.name === layout ? growTree(records, sheet.data, words.leaf) : null
	);
	const trunk = $derived(tree ? (tree.sheet.px * trunkCm) / 100 : 0);

	const fmt = (n: number) => n.toLocaleString('en-GB');
	const at = (v: number) => Math.round(v * 10) / 10;
	const height = (i: number) => records!.trees[i][0] / 10;
	const country = (i: number) => records!.countries[records!.trees[i][5]];
	const commonName = (i: number) => {
		const s = records!.trees[i][4];
		return s < 0 ? 'species not recorded' : records!.species[s][1] || records!.species[s][0];
	};

	/** The holm oak of typical height that stands nearest its label. */
	const holmOak = $derived.by(() => {
		const spot = words.notes.holm;
		if (!tree || !records || !spot) return null;
		const oak = records.species.findIndex(([latin]) => latin === 'Quercus ilex');
		const spain = records.countries.indexOf('Spain');
		let best: number | null = null;
		records.trees.forEach((t, i) => {
			if (t[4] !== oak || t[5] !== spain || Math.abs(t[0] / 10 - facts.holm_oaks_spain_typical_m) > 0.3) return;
			if (best === null || Math.abs(tree.leafX[i] - spot.from[0]) < Math.abs(tree.leafX[best] - spot.from[0])) best = i;
		});
		return best as number | null;
	});

	/** Leaves the reader is following, with a place for each label. */
	const followed = $derived.by(() => {
		if (!tree || !records) return [];
		const label = (i: number, name: string, x: number, y: number, anchor: Anchor, from?: [number, number]) => ({
			i,
			name,
			x: at(x),
			y: at(y),
			anchor,
			from,
			...thread(tree, i, trunk)
		});
		if (story === 'leaf' && picked !== null) {
			const i = picked;
			const name = capital(commonName(i));
			const ring = words.leaf * 0.62;
			const below = tree.leafY[i] < words.name * 3.4 || leavesUpwards(tree, i);
			// Half the label's width, a little generous, keeps the name on the page.
			const half = (name.length * (words.name + 2) * 0.54) / 2 + 8;
			const x = Math.max(half, Math.min(tree.sheet.W - half, tree.leafX[i]));
			const y = below ? tree.leafY[i] + ring + words.name * 1.3 : tree.leafY[i] - ring - words.name * 1.62;
			return [label(i, name, x, y, 'middle')];
		}
		if (story === 'wytham') {
			const all = facts.marks.wytham;
			const x = Math.max(...all.map((i) => tree.leafX[i])) + words.leaf + 10;
			const ys = stack(
				all.map((i) => tree.leafY[i]),
				words.name * 1.3
			);
			return all.map((i, k) => label(i, capital(commonName(i)), x, ys[k] + words.name * 0.32, 'start', [x - 5, ys[k]]));
		}
		return (['spain', 'poland'] as const).map((c) => {
			const spot = words.pines[c];
			const i = c === 'spain' ? facts.marks.pine_spain : facts.marks.pine_poland;
			return label(
				i,
				words.brief ? country(i) : `${commonName(i)}, ${country(i)}`,
				spot.x,
				spot.y,
				spot.anchor,
				spot.from
			);
		});
	});

	const typicalLine = $derived.by(() => {
		if (!tree) return null;
		const { ground, px, W, cuts } = tree.sheet;
		const [dry, rest, split] = [ground - facts.dry_typical_m * px, ground - facts.elsewhere_typical_m * px, cuts[0] / 10];
		const [left, right] = [words.dims?.left ?? 0, words.dims?.right ?? W];
		return { dry: at(dry), rest: at(rest), split, left, right, d: `M${left} ${at(dry)}H${split}V${at(rest)}H${right}` };
	});

	function choose(i: number | null) {
		story = i === null ? 'pines' : 'leaf';
		picked = i;
	}

	function tap(ev: MouseEvent) {
		if (!tree || !stage) return;
		const box = stage.getBoundingClientRect();
		const k = box.width / tree.sheet.W;
		choose(nearestLeaf(tree, (ev.clientX - box.left) / k, (ev.clientY - box.top) / k, 26 / k));
	}

	const another = () => records && choose(Math.floor(Math.random() * records.trees.length));

	/* ---------- painting: branches on one canvas, leaves on the one above ---------- */

	// While a window edge is being dragged the browser stretches the picture; repaint when it stops.
	$effect(() => {
		const w = width;
		if (!untrack(() => paintWidth)) {
			paintWidth = w;
			return;
		}
		const id = window.setTimeout(() => (paintWidth = w), 150);
		return () => window.clearTimeout(id);
	});

	/** One colour set per climate step: blade, its darker outline, its pale rib, its paler fill. */
	const inks = $derived.by(() => {
		if (!colours) return [];
		const { ink, paper, steps } = colours;
		return steps.map((c) => ({ blade: c, outline: mix(c, ink, 0.45), rib: mix(c, paper, 0.45), pale: mix(c, paper, 0.66) }));
	});

	$effect(() => {
		const t = tree;
		const [w, f] = [wood, foliage];
		if (!t || !records || !w || !f || !paintWidth || !colours) return;
		const animate = !grown && !reducedMotion;
		if (animate && !inView) return; // wait to be seen, then grow
		const rows = records.trees;
		const dpr = Math.min(t.sheet.W < 640 ? 3 : 2, window.devicePixelRatio || 1); // sharp, without huge canvases
		const s = (paintWidth / t.sheet.W) * dpr;
		const [wc, fc] = [w, f].map((el) => {
			el.width = Math.round(t.sheet.W * s);
			el.height = Math.round(t.sheet.H * s);
			const c = el.getContext('2d')!;
			c.lineCap = c.lineJoin = 'round';
			c.strokeStyle = colours!.ink;
			return c;
		});
		const outlines = LEAF_SHAPES.map((l) => new Path2D(l.d));
		const rib = new Path2D(RIB);
		wc.setTransform(s, 0, 0, s, 0, 0);

		const drawTwig = (i: number) => {
			const p = t.parent[i];
			wc.lineWidth = thickness(t.load[i], t.load[0], trunk);
			wc.beginPath();
			wc.moveTo(t.x[p], t.y[p]);
			wc.lineTo(t.x[i], t.y[i]);
			wc.stroke();
		};
		const drawLeaf = (i: number) => {
			const [size, a, twig] = [t.leafSize[i], t.leafAngle[i], t.hangs[i]];
			const [c, n] = [Math.cos(a) * size, Math.sin(a) * size];
			const [x, y] = [t.leafX[i] - c / 2, t.leafY[i] - n / 2]; // the leaf's middle sits at the tree's height
			wc.lineWidth = 0.34;
			wc.beginPath();
			wc.moveTo(t.x[twig], t.y[twig]);
			wc.lineTo(x, y);
			wc.stroke();
			const [, , step, shape] = rows[i];
			const [look, set, outline] = [LEAF_SHAPES[shape], inks[step], outlines[shape]];
			fc.setTransform(c * s, n * s, -n * s, c * s, x * s, y * s);
			if (look.style === 'line') {
				fc.strokeStyle = set.blade;
				fc.lineWidth = look.line!;
				fc.stroke(outline);
				return;
			}
			fc.fillStyle = look.style === 'ring' ? set.pale : set.blade;
			fc.fill(outline);
			fc.strokeStyle = look.style === 'ring' ? set.blade : set.outline;
			fc.lineWidth = look.style === 'ring' ? 0.11 : 0.035;
			fc.stroke(outline);
			if (look.rib) {
				fc.strokeStyle = set.rib;
				fc.lineWidth = 0.04;
				fc.stroke(rib);
			}
		};

		let [nextTwig, nextLeaf] = [0, 0];
		const growTo = (reach: number) => {
			while (nextTwig < t.twigOrder.length && t.reach[t.twigOrder[nextTwig]] <= reach) drawTwig(t.twigOrder[nextTwig++]);
			while (nextLeaf < t.leaves && t.reach[t.hangs[t.leafOrder[nextLeaf]]] <= reach) drawLeaf(t.leafOrder[nextLeaf++]);
		};
		const finish = () => {
			growTo(Infinity);
			grown = true;
			labelled = true;
		};
		if (!animate) {
			finish();
			return;
		}
		let frame = 0;
		// If frames stop coming (a hidden tab), the finished tree still arrives.
		const guard = window.setTimeout(finish, GROW_MS * 2);
		let [age, last] = [0, performance.now()];
		const tick = (now: number) => {
			// On a desktop screen the rope below is built meanwhile: after a stall, carry on, don't jump.
			age += Math.min(50, now - last);
			last = now;
			const p = Math.min(1, age / GROW_MS);
			growTo(t.longest * (1 - (1 - p) ** 1.7));
			if (p > 0.72) labelled = true;
			if (p < 1) frame = requestAnimationFrame(tick);
			else {
				window.clearTimeout(guard);
				finish();
			}
		};
		frame = requestAnimationFrame(tick);
		return () => {
			cancelAnimationFrame(frame);
			window.clearTimeout(guard);
		};
	});

	/* ---------- loading: near the plate, and only the sheet this screen needs ---------- */

	const get = async <T,>(name: SheetName | 'trees'): Promise<T> => {
		const r = await fetch(asset(`data/same_hug_${name}.json`));
		if (!r.ok) throw new Error(`HTTP ${r.status} for ${name}`);
		return (await r.json()) as T;
	};
	const complain = (err: unknown) => {
		console.error('The same hug: data failed to load', err);
		failed = true;
	};

	$effect(() => {
		if (near && !records) get<HugRecords>('trees').then((d) => (records = d), complain);
	});

	$effect(() => {
		const name = layout;
		if (!near || !name) return;
		let stale = false;
		get<HugSheet>(name).then((data) => {
			if (!stale) sheet = { name, data };
		}, complain);
		return () => {
			stale = true;
		};
	});

	onMount(() => {
		reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const cs = getComputedStyle(root!);
		const token = (name: string) => cs.getPropertyValue(name).trim();
		colours = {
			ink: token('--ink-sepia'),
			paper: token('--paper-vellum'),
			steps: rampSteps(Array.from({ length: 9 }, (_, i) => token(`--ramp-dry-${i + 1}`)))
		};

		if (typeof IntersectionObserver !== 'function') {
			near = inView = true;
			return;
		}
		const nearby = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					near = true;
					nearby.disconnect();
				}
			},
			{ rootMargin: '100% 0px' }
		);
		const seen = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					inView = true;
					seen.disconnect();
				}
			},
			{ threshold: 0.25 }
		);
		nearby.observe(root!);
		seen.observe(stage!);
		return () => {
			nearby.disconnect();
			seen.disconnect();
		};
	});
</script>

{#snippet hugger()}
	<!-- in metres, standing at the foot of the trunk -->
	<g class="hugger" stroke-linecap="round" stroke-linejoin="round">
		<path class="legs" d="M-.52 -.03L-.45 -.45L-.40 -.86M-.33 -.03L-.36 -.45L-.36 -.86" stroke-width=".15" />
		<path class="shoes" d="M-.56 -.04L-.47 -.04M-.35 -.04L-.24 -.04" stroke-width=".10" />
		<path class="coat" d="M-.50 -.80Q-.55 -1.18 -.43 -1.40Q-.33 -1.47 -.24 -1.38Q-.23 -1.05 -.27 -.78Z" stroke-width=".05" />
		<path class="seam" d="M-.38 -1.31Q-.10 -1.16 .19 -1.24" stroke-width=".17" />
		<path class="sleeve" d="M-.38 -1.31Q-.10 -1.16 .19 -1.24" stroke-width=".125" />
		<circle class="skin" cx=".235" cy="-1.25" r=".055" />
		<circle class="skin" cx="-.318" cy="-1.585" r=".118" />
		<path class="hair" d="M-.30 -1.71A.13 .13 0 0 0 -.42 -1.50Q-.36 -1.56 -.33 -1.64Z" stroke-width=".05" />
	</g>
{/snippet}

{#snippet leafMark(shape: number)}
	{@const look = LEAF_SHAPES[shape]}
	<path class={`leaf leaf-${look.style}`} d={look.d} stroke-width={look.line ?? (look.style === 'ring' ? 0.11 : 0.03)} />
	{#if look.rib}<path class="leaf-rib" d={RIB} stroke-width=".03" />{/if}
{/snippet}

{#snippet number(x: number, y: number, size: number, value: number, anchor: Anchor)}
	<text class="num" {x} {y} font-size={size} text-anchor={anchor}>{metres(value)}<tspan dx={at(size * 0.22)}>m</tspan></text>
{/snippet}

{#snippet note(mark: Mark, leaf: number | null, name: string, fact: string)}
	{@const spot = words.notes[mark]}
	{#if tree && spot && leaf !== null}
		{@const [dx, dy] = [tree.leafX[leaf] - spot.from[0], tree.leafY[leaf] - spot.from[1]]}
		{@const [far, ring] = [Math.hypot(dx, dy), words.leaf * 0.62]}
		{@const end = { x2: at(tree.leafX[leaf] - (dx / far) * ring), y2: at(tree.leafY[leaf] - (dy / far) * ring) }}
		<line class="leader-edge" x1={spot.from[0]} y1={spot.from[1]} {...end} />
		<line class="leader" x1={spot.from[0]} y1={spot.from[1]} {...end} />
		<circle class="leader" cx={at(tree.leafX[leaf])} cy={at(tree.leafY[leaf])} r={ring} />
		<text class="place" x={spot.x} y={spot.y} font-size={words.name} text-anchor={spot.anchor}>{name}</text>
		<text x={spot.x} y={spot.y + words.name * 1.08} font-size={words.fact} text-anchor={spot.anchor}>{fact}</text>
	{/if}
{/snippet}

<section class="hug" aria-labelledby="hug-heading" bind:this={root}>
	<div class="hug-sheet" bind:clientWidth={width}>
		<header class="hug-head">
			<p class="hug-eyebrow">Act II · the tape measure</p>
			<h2 id="hug-heading">The same hug</h2>
			<p class="hug-lede">
				Each leaf is a real tree that somebody measured, hung at its true height. All {fmt(facts.trees)} have the
				same trunk: about {trunkCm}&nbsp;cm across, a good hug. Yet they stand anywhere from
				{metres(facts.shortest_m)} to {metres(facts.tallest_m)}&nbsp;metres tall, so a tape measure alone can’t
				weigh a forest.
			</p>
		</header>

		<!-- The picture is for pointing at; the buttons below do the same job from a keyboard. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
		<div
			class="hug-stage"
			role="img"
			aria-label={`One tree whose ${fmt(facts.trees)} leaves are real trees, all with a trunk about ${trunkCm} centimetres across. Leaves from dry places hang low on the left, typically ${metres(facts.dry_typical_m)} metres up. Leaves from everywhere wetter hang high on the right, typically ${metres(facts.elsewhere_typical_m)} metres up.`}
			bind:this={stage}
			onclick={tap}
		>
			<canvas class="hug-wood" class:is-away={!tree} bind:this={wood}></canvas>
			<canvas class="hug-leaves" class:is-away={!tree} bind:this={foliage}></canvas>
			{#if tree && typicalLine && records}
				{@const s = tree.sheet}
				{@const line = typicalLine}
				<svg class="hug-ink" class:is-shown={labelled} viewBox={`0 0 ${s.W} ${s.H}`} aria-hidden="true">
					<!-- heights -->
					{#each [10, 20, 30, 40, 50] as m (m)}
						{@const y = at(s.ground - m * s.px)}
						<line
							class="rule"
							x1={m >= 40 ? words.heights.upperFrom : words.dims ? s.x0 - 8 : 0}
							x2={words.dims ? words.heights.x : s.W}
							y1={y}
							y2={y}
						/>
						{#if words.dims || m > 10}
							<text x={words.heights.x} y={y - 5} font-size={words.fact} text-anchor={words.heights.anchor}>{m} m</text>
						{/if}
					{/each}

					<!-- the typical height: dry places, then everywhere else -->
					<path class="typical-edge" d={line.d} />
					<path class="typical" d={line.d} />
					{#if words.dims}
						{@const d = words.dims}
						{#each [{ x: line.left, y: line.dry, value: facts.dry_typical_m, cx: line.left - d.size * 0.15, said: ['typical in', 'dry places'] }, { x: line.right, y: line.rest, value: facts.elsewhere_typical_m, cx: line.right + d.size * 0.62, said: ['typical', 'elsewhere'] }] as e (e.x)}
							<path
								class="dim"
								d={`M${e.x} ${s.ground - 2}V${e.y}M${e.x - 5} ${e.y + 9}L${e.x} ${e.y + 1}L${e.x + 5} ${e.y + 9}M${e.x - 5} ${s.ground - 10}L${e.x} ${s.ground - 2}L${e.x + 5} ${s.ground - 10}`}
							/>
							{@render number(e.cx, e.y - 10, d.size, e.value, 'middle')}
							<text x={e.cx} y={e.y - 10 - d.size - words.fact * 1.16} font-size={words.fact} text-anchor="middle">{e.said[0]}</text>
							<text x={e.cx} y={e.y - 10 - d.size} font-size={words.fact} text-anchor="middle">{e.said[1]}</text>
						{/each}
					{/if}

					<!-- the ground, and under it the climate of the leaves above -->
					<line class="ground" x1={words.dims ? line.left - 30 : 0} x2={words.dims ? line.right + 48 : s.W} y1={s.ground} y2={s.ground} />
					{#each s.strip as [step, end], k (step)}
						{@const start = k ? s.strip[k - 1][1] / 10 : s.x0}
						<rect x={start} y={s.ground + 6} width={at(end / 10 - start + 0.4)} height={words.dims ? 11 : 9} fill={colours?.steps[step]} />
					{/each}
					{#if words.dims}
						{#each s.cuts as cut, k (cut)}
							<line class="tick" x1={cut / 10} x2={cut / 10} y1={s.ground + 4} y2={s.ground + 24} />
							<text x={cut / 10} y={words.axisY} font-size={words.fact} text-anchor="middle">{THIRST_WORDS[k]}</text>
						{/each}
						{#if layout === 'wide'}
							<text class="place" x={s.x0 - 8} y={s.ground + 17} font-size={words.fact} text-anchor="end">driest places</text>
							<text class="place" x={s.x1 + 8} y={s.ground + 17} font-size={words.fact}>wettest places</text>
						{:else}
							<text class="place" x={s.x0} y={words.axisY + 18} font-size={words.fact + 1}>driest places</text>
							<text class="place" x={s.x1} y={words.axisY + 18} font-size={words.fact + 1} text-anchor="end">wettest places</text>
						{/if}
					{:else}
						<line class="tick" x1={line.split} x2={line.split} y1={s.ground + 4} y2={s.ground + 22} />
						{#each [{ x: s.x0, said: 'Dry places', value: facts.dry_typical_m }, { x: line.split + 8, said: 'Everywhere wetter', value: facts.elsewhere_typical_m }] as e (e.said)}
							<text x={e.x} y={words.axisY} font-size={words.fact}>{e.said}</text>
							{@render number(e.x, words.axisY + 22, 19, e.value, 'start')}
							<text x={e.x} y={words.axisY + 39} font-size={words.fact}>typical height</text>
						{/each}
					{/if}

					<!-- callouts step aside while the reader follows one tree -->
					{#if story === 'pines'}
						{@render note('tallest', facts.marks.tallest, `The tallest, ${metres(facts.tallest_m)} m`, `${country(facts.marks.tallest)}; ${commonName(facts.marks.tallest)}`)}
						{@render note(
							'shortest',
							facts.marks.shortest,
							`${words.dims ? 'The shortest' : 'Shortest'}, ${metres(facts.shortest_m)} m`,
							words.dims
								? `a ${commonName(facts.marks.shortest)} in ${country(facts.marks.shortest)}`
								: `${commonName(facts.marks.shortest)}, ${country(facts.marks.shortest)}`
						)}
						{@render note('holm', holmOak, 'Holm oaks, Spain', `typically ${metres(facts.holm_oaks_spain_typical_m)} m`)}
					{/if}
					<text class="place" x={words.trunk[0]} y={words.trunk[1]} font-size={words.name}>The shared trunk</text>
					<text x={words.trunk[0]} y={words.trunk[1] + words.name * 1.08} font-size={words.fact}>
						and its hugger, to {words.dims ? 'the same ' : ''}scale
					</text>

					<!-- the route from a leaf home to the trunk -->
					{#each followed as f (f.i)}
						<path class="thread-edge" d={f.edge} />
					{/each}
					{#each followed as f (f.i)}
						<path class="thread" d={f.line} stroke-width={at(trunk * 0.37)} />
					{/each}
					{#each followed as f (f.i)}
						{@const [x, y] = [at(tree.leafX[f.i]), at(tree.leafY[f.i])]}
						{#if f.from}
							<line class="route-leader-edge" x1={f.from[0]} y1={at(f.from[1])} x2={x} y2={y} />
							<line class="route-leader" x1={f.from[0]} y1={at(f.from[1])} x2={x} y2={y} />
						{/if}
						<circle class="bead" cx={x} cy={y} r={at(Math.max(story === 'wytham' ? 4.4 : 6, words.leaf * (story === 'wytham' ? 0.44 : 0.62)))} />
					{/each}
					{#each followed as f (f.i)}
						{#if story === 'wytham'}
							<text class="place" x={f.x} y={f.y} font-size={words.name}
								>{f.name}<tspan class="num" font-size={words.fact} dx={words.fact * 0.5}>{metres(height(f.i))}</tspan><tspan
									class="num"
									font-size={words.fact}
									dx={at(words.fact * 0.22)}>m</tspan
								></text
							>
						{:else}
							<text class="place" x={f.x} y={f.y} font-size={words.name + (story === 'leaf' ? 2 : 0)} text-anchor={f.anchor}>{f.name}</text>
							{@render number(f.x, at(f.y + words.name * 1.14), words.fact + 1, height(f.i), f.anchor)}
						{/if}
					{/each}

					<g transform={`translate(${at(tree.x[0] + 0.02 * s.px)} ${s.ground}) scale(${s.px})`}>{@render hugger()}</g>
				</svg>
			{:else if failed}
				<p class="hug-status">The tree data could not load.</p>
			{/if}
		</div>

		<div class="hug-lower">
			<div class="hug-card">
				{#if story === 'leaf' && picked !== null && records}
					{@const t = records.trees[picked]}
					<svg class="hug-art" viewBox="0 0 76 92" aria-hidden="true" style={`--leaf:${colours?.steps[t[2]]}`}>
						<g transform="translate(6 74) rotate(-48) scale(78)" stroke-linecap="round" stroke-linejoin="round">{@render leafMark(t[3])}</g>
					</svg>
				{:else}
					<svg class="hug-art" viewBox="0 0 76 92" aria-hidden="true">
						<g transform="translate(46 88) scale(47)">
							<path class="art-trunk" d="M-.2 0L-.185 -1.9L.185 -1.9L.2 0Z" />
							<path class="art-bark" d="M-.1 -.05L-.09 -1.85M.03 -.05L.03 -1.85M.12 -.05L.11 -1.85" stroke-width=".018" />
							{@render hugger()}
						</g>
					</svg>
				{/if}
				<div>
					<div class="hug-story" aria-live="polite">
						{#if story === 'leaf' && picked !== null && records}
							{@const t = records.trees[picked]}
							{@const latin = t[4] < 0 ? '' : records.species[t[4]][0]}
							<h3>{capital(commonName(picked))}</h3>
							<p>
								{latin && latin !== commonName(picked) ? `${latin}. ` : ''}{country(picked)}. {metres(t[0] / 10)}&nbsp;m tall
								with a crown {metres(t[1] / 10)}&nbsp;m wide, on a trunk {metres(t[6] / 10)}&nbsp;cm across.
							</p>
						{:else if story === 'wytham'}
							<h3>{capital(wythamCount)} from Wytham Woods</h3>
							<p>
								{capital(wythamCount)} of these leaves grew in Wytham Woods, the wood you have just weighed. Same wood,
								same weather, same trunk. The {wythamLow.tree} stands {metres(wythamLow.height_m)}&nbsp;m tall, the
								{wythamHigh.tree} {metres(wythamHigh.height_m)}&nbsp;m.
							</p>
						{:else}
							<h3>Two Scots pines, one trunk</h3>
							<p>
								Follow the red threads. Both are the same species with the same trunk, and each is the middle-height
								one from its country. The one in Poland stands {metres(facts.pines_m.poland)}&nbsp;m, the one in Spain
								{metres(facts.pines_m.spain)}&nbsp;m. Tap any leaf to meet its tree.
							</p>
						{/if}
					</div>
					<div class="hug-buttons" role="group" aria-label="Follow a tree to the trunk">
						<button type="button" class="ctrl-btn" aria-pressed={story === 'pines'} onclick={() => choose(null)}>Two Scots pines</button>
						<button
							type="button"
							class="ctrl-btn"
							aria-pressed={story === 'wytham'}
							onclick={() => {
								story = 'wytham';
								picked = null;
							}}>{capital(wythamCount)} from Wytham Woods</button
						>
						<button type="button" class="ctrl-btn" onclick={another}>Another tree</button>
					</div>
				</div>
			</div>

			<div class="hug-key">
				<p>
					The leaf shape says what kind of tree it is, and a bigger leaf means a wider crown. The colour says how wet
					its home is: in the dry places, rain meets less than half the air’s thirst.
				</p>
				<ul>
					{#each KEY as [shape, stop] (shape)}
						<li>
							<svg viewBox="0 0 46 30" aria-hidden="true" style={`--leaf:var(--ramp-dry-${stop})`}>
								<g transform="translate(2 15) scale(42)" stroke-linecap="round" stroke-linejoin="round">{@render leafMark(shape)}</g>
							</svg>
							<div>{LEAF_SHAPES[shape].name}<span>{fmt(facts.leaf_shapes[shape])}</span></div>
						</li>
					{/each}
				</ul>
			</div>
		</div>

		<footer class="hug-source">
			<p>
				Trees: <a href="https://doi.org/10.5281/zenodo.6637599" target="_blank" rel="noopener noreferrer">Tallo database</a> (Jucker
				et al., 2022, CC BY 4.0): every tree with a trunk {facts.trunk_cm[0]} to {facts.trunk_cm[1]}&nbsp;cm across, its
				height and crown both measured and neither flagged as an outlier. The air’s thirst is the water the local
				climate could evaporate in a year, from the Global Aridity Index v2 (Trabucco and Zomer).
			</p>
			<p>
				This isn’t a random sample. More than a third of these trees are in Spain, and crowding, pruning and grazing
				shape trees as well as rain. A tree with several stems counts as one trunk of the same total area. The faint
				stripes low on the left are real too: people round heights to the nearest half metre. The branches only join
				the leaves up; they carry no data.
			</p>
		</footer>
	</div>
</section>

<style>
	/* A sheet of vellum across the whole page: the plate, then what it means, then where it came from. */
	.hug {
		--hug-route: var(--route, var(--accent-sienna));
		background: var(--paper-vellum);
		border-block: 1px solid var(--rule-engraved);
	}

	.hug-sheet {
		container-type: inline-size;
		position: relative;
		max-width: 110rem;
		margin-inline: auto;
	}

	.hug-head {
		padding: 1.75rem 1.1rem 0;
		max-width: 38rem;
	}

	.hug-eyebrow {
		margin: 0 0 0.35rem;
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		color: var(--accent-sienna);
	}

	.hug-head h2 {
		margin: 0 0 0.3em;
		font-size: 3rem;
		line-height: 1;
		letter-spacing: -0.015em;
	}

	.hug-lede {
		margin: 0;
		font-size: 1.0625rem;
		line-height: 1.5;
		color: var(--ink-sepia);
		text-wrap: pretty;
	}

	.hug-stage {
		position: relative;
		width: 100%;
		aspect-ratio: 390 / 690;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}

	.hug-stage canvas,
	.hug-ink {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
	}

	.hug-stage .is-away {
		visibility: hidden;
	}

	.hug-ink {
		overflow: visible;
		pointer-events: none;
		opacity: 0;
		transition: opacity 400ms cubic-bezier(0.2, 0, 0, 1);
	}

	.hug-ink.is-shown {
		opacity: 1;
	}

	.hug-status {
		position: absolute;
		inset: 40% 1rem auto;
		text-align: center;
	}

	/* Words on the picture: facts in the sans, names in the true italic, heights in the mono. */
	.hug-ink text {
		font-family: var(--font-sans);
		fill: var(--ink-walnut);
		paint-order: stroke;
		stroke: var(--paper-vellum);
		stroke-width: 5px;
		stroke-linejoin: round;
	}

	.hug-ink .place {
		font-family: var(--font-place);
		font-style: italic;
		font-weight: 500;
		fill: var(--ink-sepia);
	}

	.hug-ink .num {
		font-family: var(--font-mono);
		font-style: normal;
		font-weight: 600;
		fill: var(--ink-sepia);
	}

	.rule {
		stroke: var(--rule-engraved);
		stroke-width: 0.9;
	}

	.typical-edge {
		fill: none;
		stroke: var(--paper-vellum);
		stroke-width: 5;
		stroke-opacity: 0.9;
	}

	.typical {
		fill: none;
		stroke: var(--ink-sepia);
		stroke-width: 1.9;
		stroke-dasharray: 8 4.5;
	}

	.dim,
	.tick {
		fill: none;
		stroke: var(--ink-sepia);
		stroke-width: 1.4;
	}

	.ground {
		stroke: var(--ink-sepia);
		stroke-width: 1.8;
	}

	.leader {
		fill: none;
		stroke: var(--ink-sepia);
		stroke-width: 1.1;
	}

	.leader-edge {
		stroke: var(--paper-vellum);
		stroke-width: 3.6;
	}

	.thread,
	.thread-edge {
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.thread-edge {
		stroke: var(--paper-vellum);
		stroke-width: 5;
	}

	.thread {
		stroke: var(--hug-route);
	}

	.route-leader-edge {
		stroke: var(--paper-vellum);
		stroke-width: 4;
	}

	.route-leader {
		stroke: var(--hug-route);
		stroke-width: 1.2;
	}

	.bead {
		fill: var(--paper-vellum);
		stroke: var(--hug-route);
		stroke-width: 2.3;
	}

	/* The hugger. */
	.hugger path {
		fill: none;
	}
	.hugger .legs {
		stroke: var(--accent-moss);
	}
	.hugger .shoes {
		stroke: var(--ink-sepia);
	}
	.hugger .coat {
		fill: var(--hug-route);
		stroke: var(--hug-route);
	}
	.hugger .seam {
		stroke: var(--accent-sienna);
	}
	.hugger .sleeve {
		stroke: var(--hug-route);
	}
	.hugger .skin {
		fill: var(--ramp-change-2);
	}
	.hugger .hair {
		fill: var(--ink-sepia);
		stroke: var(--ink-sepia);
	}

	.art-trunk {
		fill: var(--ink-sepia);
	}
	.art-bark {
		fill: none;
		stroke: var(--ink-walnut);
	}

	/* Leaf outlines in the key and the card; --leaf is the colour of its home. */
	.leaf-fill {
		fill: var(--leaf);
		stroke: color-mix(in oklab, var(--leaf) 66%, var(--ink-sepia));
	}
	.leaf-line {
		fill: none;
		stroke: var(--leaf);
	}
	.leaf-ring {
		fill: color-mix(in oklab, var(--leaf) 38%, var(--paper-vellum));
		stroke: var(--leaf);
	}
	.leaf-rib {
		fill: none;
		stroke: color-mix(in oklab, var(--leaf) 58%, var(--paper-vellum));
	}

	.hug-card {
		display: grid;
		grid-template-columns: 76px minmax(0, 1fr);
		gap: 0 1rem;
		align-items: start;
		padding: 1.25rem 1.1rem 1.5rem;
		border-top: 1px solid var(--rule-engraved);
	}

	.hug-art {
		width: 100%;
		height: auto;
		overflow: visible;
	}

	.hug-card h3 {
		margin: 0;
		font-family: var(--font-place);
		font-style: italic;
		font-weight: 500;
		font-size: 1.25rem;
		line-height: 1.15;
		color: var(--ink-sepia);
	}

	.hug-story p {
		margin: 0.35em 0 0;
		font-size: 1rem;
		line-height: 1.5;
		color: var(--ink-umber);
		text-wrap: pretty;
	}

	.hug-buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.9rem;
	}

	.ctrl-btn {
		min-height: 44px;
		padding: 0.4rem 0.9rem;
		font-family: var(--font-sans);
		font-size: 0.9rem;
		font-weight: 500;
		color: var(--ink-sepia);
		background: transparent;
		border: 1px solid var(--border-control);
		border-radius: 2px;
		cursor: pointer;
	}

	.ctrl-btn[aria-pressed='true'] {
		color: var(--paper-vellum);
		background: var(--accent-moss);
		border-color: var(--accent-moss);
	}

	.hug-key {
		padding: 1.25rem 1.1rem 0.75rem;
		border-top: 1px solid var(--rule-engraved);
	}

	.hug-key p {
		margin: 0 0 0.9rem;
		max-width: none;
		font-size: 1rem;
		text-wrap: pretty;
	}

	.hug-key ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.9rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.hug-key li {
		display: grid;
		grid-template-columns: 46px minmax(0, 1fr);
		gap: 0.6rem;
		align-items: center;
		font-size: 0.95rem;
		line-height: 1.25;
		color: var(--ink-sepia);
	}

	.hug-key li span {
		display: block;
		font-size: 0.875rem;
		color: var(--ink-walnut);
	}

	.hug-key svg {
		width: 46px;
		height: 30px;
		overflow: visible;
	}

	.hug-source {
		padding: 1rem 1.1rem 2rem;
		border-top: 1px solid var(--rule-engraved);
	}

	.hug-source p {
		margin: 0 0 0.7em;
		max-width: 78ch;
		font-size: 0.9rem;
		line-height: 1.5;
		color: var(--ink-walnut);
		text-wrap: pretty;
		break-inside: avoid;
	}

	.hug-source a {
		color: inherit;
	}

	@container (min-width: 640px) {
		.hug-head {
			position: absolute;
			z-index: 2;
			left: 3.1cqw;
			top: 2.6cqw;
			width: 44cqw;
			max-width: none;
			padding: 0;
		}

		.hug-head h2 {
			margin-bottom: 0.2em;
			font-size: clamp(2.1rem, 5.6cqw, 3.75rem);
		}

		.hug-lede {
			font-size: clamp(0.9rem, 2cqw, 1.2rem);
			line-height: 1.38;
		}

		.hug-stage {
			aspect-ratio: 760 / 806;
			margin-top: 1.35rem; /* keeps the last line of the introduction off the leaves */
		}

		.hug-card,
		.hug-key,
		.hug-source {
			padding-inline: 3.1cqw;
		}

		.hug-card h3 {
			font-size: 1.45rem;
		}

		.hug-key ul {
			grid-template-columns: repeat(5, minmax(0, 1fr));
			gap: 1.1rem 0.9rem;
		}

		.hug-key li {
			grid-template-columns: minmax(0, 1fr);
			align-content: start;
			gap: 0.35rem;
		}
	}

	@container (min-width: 1080px) {
		.hug-head {
			left: 2.9cqw;
			top: 2cqw;
			width: 44cqw;
		}

		.hug-head h2 {
			font-size: clamp(3.6rem, 5.7cqw, 6.2rem);
		}

		.hug-lede {
			font-size: clamp(0.96rem, 1.34cqw, 1.45rem);
			line-height: 1.42;
			max-width: 33em;
		}

		.hug-stage {
			aspect-ratio: 1400 / 872;
		}

		.hug-lower {
			display: grid;
			grid-template-columns: 40cqw minmax(0, 1fr);
			border-top: 1px solid var(--rule-engraved);
		}

		.hug-card,
		.hug-key {
			border-top: 0;
			padding-block: 1.6rem 1.9rem;
		}

		.hug-card {
			grid-template-columns: 96px minmax(0, 1fr);
			column-gap: 1.4rem;
			border-right: 1px solid var(--rule-engraved);
		}

		.hug-source {
			columns: 2;
			column-gap: 4cqw;
			padding-top: 1.3rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.hug-ink {
			transition: none;
		}
	}
</style>
