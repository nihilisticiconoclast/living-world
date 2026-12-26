<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { asset } from '$app/paths';
	import places from '#lib/data/places.json';
	import clearing from '#lib/data/clearing.json';
	import reliefs from '#lib/data/reliefs.json';
	import { whenNear } from '#lib/near.ts';
	import {
		align,
		follow,
		homeScale,
		isTall,
		lay,
		layWorld,
		localScale,
		nameTowns,
		onPage,
		project,
		regionScale,
		townsWithin,
		type LonLat,
		type Place,
		type SheetName,
		type TownLabel,
		type View,
		type XY
	} from '#lib/geo/sheets.ts';

	/**
	 * A year's loss as one hole, and three painted maps to lay it on. pipeline/plates paints the maps, the
	 * hole and the radar pictures; this component lays the maps, flies between them, and lets the reader
	 * drag the hole in the last moment.
	 */
	interface Props {
		step: number;
		still?: boolean;
		/** Radius of the hole along the ground, in km. */
		km: number;
		/** One radar picture's sides, in km, and how many of them the hole holds. */
		print: [number, number];
		prints: number;
		/** Where the hole starts in the tropics, and where it lands at home. */
		tropics: LonLat;
		home: LonLat;
		/** Where the reader has put it, and on which map, in the last moment. */
		place: LonLat;
		/** The towns under it there, biggest first. */
		under: string[];
		/** Towns the caption names at home, so the map must too. */
		named: string[];
		sheet: 'home' | 'mercator';
		label: string;
	}

	let { step, still = false, km, print, prints, tropics, home, place = $bindable(), under, named, sheet = $bindable(), label }: Props = $props();

	const PRINTED = places.printed as Place[];
	const FLIGHT = 1400;
	const DIVE = 2100; // from the whole world down to England, or back
	const BASE = 150; // the hole is laid out at this radius, then scaled

	let width = $state(0);
	let height = $state(0);
	let root = $state<HTMLElement>();
	const wide = $derived(width >= 760);
	const tall = $derived(isTall(width, height));
	const tiny = $derived(height < 300);
	const last = $derived(step === 4);

	// --- Where each moment looks ---
	const middle = $derived<XY>([width * (width >= 1100 ? 0.54 : 0.5), height * (wide ? 0.55 : 0.52)]);
	const near = $derived(homeScale(width, height));
	const far = $derived(regionScale(width, height));
	const region = $derived(follow(sheet, width, height, far));
	const held = $derived(region.lie(place));
	const view = $derived<View>(
		step === 0
			? layWorld(width, height)
			: step === 2
				? lay('mercator', home, middle, near)
				: last
					? held.view
					: lay('home', home, middle, near)
	);
	// Dragging slides the map but changes neither of these, so nothing that hangs on them is worked out again.
	const laidSheet = $derived(view.sheet);
	const laidZoom = $derived(view.zoom);
	const spot = $derived<LonLat>(step === 0 ? tropics : last ? place : home);
	const at = $derived<XY>(last ? held.at : onPage(view, spot));
	const radius = $derived(km * localScale(view, spot[1]));
	/** The size it would be drawn on this map at the equator, where Mercator stretches nothing. */
	const trueRadius = $derived(km * (last ? far : near));

	/** On the world map the hole is a dot, so it is shown again through a lens. */
	const lens = $derived(
		!tall
			? { x: width * 0.125, y: height * 0.665, r: Math.min(height * 0.19, width * 0.085) }
			: tiny
				? { x: width * 0.16, y: height * 0.8, r: height * 0.17 }
				: { x: width * 0.27, y: height - Math.min(width * 0.17, height * 0.13) - 52, r: Math.min(width * 0.17, height * 0.13) }
	);
	const world = $derived(layWorld(width, height));
	const dot = $derived({ at: onPage(world, tropics), r: km * localScale(world, tropics[1]) });
	const holeAt = $derived<XY>(step === 0 ? [lens.x, lens.y] : at);
	const holeR = $derived(step === 0 ? lens.r : radius);
	/** The two lines that join a small circle to a big one, along their edges. */
	const cone = $derived.by(() => {
		const [x, y] = dot.at;
		const [dx, dy] = [lens.x - x, lens.y - y];
		const lean = Math.acos((dot.r - lens.r) / Math.hypot(dx, dy));
		const a = Math.atan2(dy, dx);
		return [a + lean, a - lean]
			.map((t) => `M${x + dot.r * Math.cos(t)} ${y + dot.r * Math.sin(t)}L${lens.x + lens.r * Math.cos(t)} ${lens.y + lens.r * Math.sin(t)}`)
			.join('');
	});

	// --- The maps' own lines, fetched when the plate comes near ---
	type Lines = Record<SheetName, Record<'coast' | 'borders' | 'grid', string[]>>;
	let lines = $state.raw<Lines | null>(null);
	/** The maps' paint, too, waits until the plate is near; then all three load, so none is missing in mid-flight. */
	let close = $state(false);
	onMount(() =>
		whenNear(root, () => {
			close = true;
			fetch(asset('data/atlas_outlines.json'))
				.then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
				.then((d: Lines) => (lines = d))
				// Without them the painted maps still show; only the inked coast is missing.
				.catch((e: unknown) => console.error('Act III map lines failed to load', e));
		})
	);

	const SHEETS: SheetName[] = ['world', 'home', 'mercator'];
	/** One page pixel, in each sheet's own pixels, at the zoom that sheet is shown at: the maps' pens stay fine. */
	const pen = $derived.by(() => {
		const zoomFor = (s: SheetName) => (s === laidSheet ? laidZoom : s === 'world' ? 1 : ((last ? far : near) * 6371) / reliefs[s].scale);
		return Object.fromEntries(SHEETS.map((s) => [s, 1 / zoomFor(s)])) as Record<SheetName, number>;
	});

	// --- Flying from one map to the next ---
	// Every map is laid so that one place, the pin, keeps the same spot and the same scale on all of them.
	// So a flight is one zoom, however many maps it passes through, and the land never jumps.
	type Flight = { pin: LonLat; to: View; at: [XY, XY]; scale: [number, number]; hole: [XY, XY]; r: [number, number]; ms: number; start: number };
	const css = (v: View) => `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`;
	const holeCss = ([x, y]: XY, r: number) => `translate(${x}px, ${y}px) scale(${r / BASE})`;
	const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
	const between = ([a, b]: [XY, XY], e: number): XY => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
	const grow = ([a, b]: [number, number], e: number) => a * (b / a) ** e;

	const sheetEls: Partial<Record<SheetName, HTMLElement>> = {};
	let holeEl = $state<HTMLElement>();
	let leaving = $state<SheetName | null>(null);
	let flying = $state(false);
	/** Whether the map before this one was the whole world, which takes longer to leave. */
	let dived = $state(false);
	let lastStep = untrack(() => step);
	$effect.pre(() => {
		dived = lastStep === 0 || step === 0;
		lastStep = step;
	});
	let flight: Flight | null = null;
	let playing: Animation[] = [];
	let landed = 0;

	/** Where a sheet lies part-way through a flight. */
	const pose = (f: Flight, s: SheetName, e: number): View => align(s, f.pin, between(f.at, e), grow(f.scale, e));

	function land() {
		clearTimeout(landed);
		for (const a of playing) a.cancel();
		playing = [];
		leaving = null;
		flying = false;
		flight = null;
	}

	type Stand = { view: View; hole: XY; r: number };
	function fly(from: Stand, to: Stand) {
		// Caught in mid-air by the next moment: carry on from here, not from where the last flight was going.
		if (flight) {
			const e = ease(Math.min(1, (performance.now() - flight.start) / flight.ms));
			from = { view: pose(flight, flight.to.sheet, e), hole: between(flight.hole, e), r: grow(flight.r, e) };
		}
		land();
		const [a, b] = [from.view, to.view];
		const dive = a.sheet === 'world' || b.sheet === 'world';
		const pin = dive || !last ? home : place;
		const f: Flight = {
			pin,
			to: b,
			at: [onPage(a, pin), onPage(b, pin)],
			scale: [localScale(a, pin[1]), localScale(b, pin[1])],
			hole: [from.hole, to.hole],
			r: [from.r, to.r],
			ms: dive && a.sheet !== b.sheet ? DIVE : FLIGHT,
			start: performance.now()
		};
		flight = f;
		const beats = Array.from({ length: 25 }, (_, i) => i / 24);
		const play = (el: HTMLElement | undefined | null, frames: Keyframe[]) => {
			if (el) playing.push(el.animate(frames, { duration: f.ms, fill: 'both' }));
		};
		const move = (s: SheetName, most = Infinity) =>
			play(
				sheetEls[s],
				beats.map((t) => {
					const v = pose(f, s, ease(t));
					// The world sheet is out of sight long before its paint would turn to blocks.
					return { offset: t, transform: css(v.zoom > most ? align(s, pin, onPage(v, pin), localScale(v, pin[1]) * (most / v.zoom)) : v) };
				})
			);
		const show = (s: SheetName, stops: [at: number, opacity: number][], part = '') => {
			const inward = b.sheet !== 'world';
			const frames = stops.map(([at, opacity]) => ({ offset: inward ? at : 1 - at, opacity })).sort((p, q) => p.offset - q.offset);
			for (const el of part ? (sheetEls[s]?.querySelectorAll<HTMLElement>(part) ?? []) : [sheetEls[s]]) play(el, frames);
		};
		move(b.sheet, b.sheet === 'world' ? 14 * b.zoom : Infinity);
		if (a.sheet !== b.sheet) {
			leaving = a.sheet;
			move(a.sheet, a.sheet === 'world' ? 14 * a.zoom : Infinity);
			if (dive) {
				const closer = a.sheet === 'world' ? b.sheet : a.sheet;
				show('world', [[0, 1], [0.56, 1], [0.7, 0], [1, 0]]);
				show('world', [[0, 1], [0.16, 1], [0.36, 0], [1, 0]], 'svg');
				show(closer, [[0, 0], [0.12, 0], [0.32, 1], [1, 1]]);
			} else {
				show(b.sheet, [[0, 0], [0.12, 0], [0.55, 1], [1, 1]]);
				show(a.sheet, [[0, 1], [0.5, 1], [0.8, 0], [1, 0]]);
			}
		}
		play(holeEl, beats.map((t) => ({ offset: t, transform: holeCss(between(f.hole, ease(t)), grow(f.r, ease(t))) })));
		flying = true;
		landed = window.setTimeout(land, f.ms);
	}

	const scene = $derived(`${step} ${last ? sheet : ''}`);
	let stood: { key: string; size: string; stand: Stand } | null = null;
	$effect(() => {
		const now = { key: scene, size: `${width} ${height}`, stand: { view, hole: holeAt, r: holeR } };
		untrack(() => {
			const was = stood;
			stood = now;
			if (!was || still || !width || !was.stand.view.zoom) return;
			if (was.key !== now.key && was.size === now.size) fly(was.stand, now.stand);
			else if (was.size !== now.size) land();
		});
	});
	onMount(() => land);

	// --- Names on the map ---
	type Name = [text: string, lon: number, lat: number];
	const FORESTS: Name[] = [
		['Amazon', -61, 0.6],
		['Congo Basin', 22, 1],
		['Borneo', 114, 3.4],
		['New Guinea', 141, -2.6]
	];
	const SEAS: Record<SheetName, Name[]> = {
		world: [
			['Atlantic Ocean', -43, 26],
			['Pacific Ocean', -138, 14],
			['Indian Ocean', 80, -24]
		],
		home: [
			['North Sea', 3.7, 55.7],
			['Irish Sea', -4.75, 53.75],
			['English Channel', -2.1, 50.1],
			['Celtic Sea', -7, 50.6],
			['Atlantic Ocean', -13.5, 52],
			['Bay of Biscay', -4.4, 45.4],
			['Mediterranean Sea', 5.2, 40.2],
			['Baltic Sea', 19.2, 56.4],
			['Norwegian Sea', 2, 64.4],
			['Adriatic Sea', 15.4, 42.9],
			['Tyrrhenian Sea', 12, 40],
			['Black Sea', 33.4, 43.4]
		],
		mercator: []
	};
	SEAS.mercator = SEAS.home;
	const LANDS: Name[] = [
		['Ireland', -8, 53.1],
		['Wales', -3.8, 52.4],
		['Scotland', -4.3, 56.9],
		['France', 2.6, 46.6],
		['Netherlands', 5.8, 52.5],
		['Belgium', 4.7, 50.5],
		['Germany', 10.3, 51],
		['Denmark', 9.2, 56.2],
		['Norway', 9, 61],
		['Sweden', 15.2, 60.6],
		['Finland', 25.5, 62.5],
		['Spain', -3.8, 40],
		['Portugal', -8, 40.6],
		['Italy', 12.4, 43.2],
		['Switzerland', 8.1, 46.8],
		['Austria', 14.6, 47.5],
		['Czechia', 15.5, 49.7],
		['Poland', 19.4, 52.2],
		['Hungary', 19.4, 47],
		['Romania', 25, 45.8],
		['Bulgaria', 25.2, 42.7],
		['Serbia', 20.9, 44],
		['Croatia', 16.4, 45.6],
		['Greece', 22, 39.4],
		['Ukraine', 29.6, 49.2],
		['Belarus', 28, 53.3],
		['Lithuania', 23.8, 55.4],
		['Latvia', 25.2, 56.9],
		['Estonia', 25.8, 58.7],
		['Algeria', 3, 35.4],
		['Tunisia', 9.6, 35.6]
	];

	/** Names are measured in the page's own lists of fonts, so they fit whichever the reader has, and again as more arrive. */
	let pencil: CanvasRenderingContext2D | null = null;
	let faces = $state({ sans: 'sans-serif', place: 'serif' });
	let lettered = $state(0);
	onMount(() => {
		pencil = document.createElement('canvas').getContext('2d');
		const list = getComputedStyle(document.documentElement);
		faces = { sans: list.getPropertyValue('--font-sans') || faces.sans, place: list.getPropertyValue('--font-place') || faces.place };
		const again = () => (lettered += 1);
		void document.fonts?.ready.then(again);
		document.fonts?.addEventListener('loadingdone', again);
		return () => document.fonts?.removeEventListener('loadingdone', again);
	});
	const townSize = $derived(wide ? 13.5 : 12);
	const seaSize = $derived(wide ? 18 : 13.5);
	const landSize = $derived(wide ? 15 : 11.5);
	function wide_(text: string, font: string, size: number, spread = 0) {
		if (!pencil) return text.length * size * 0.6;
		pencil.font = font;
		return pencil.measureText(text).width * 1.04 + spread * size * text.length;
	}

	type Lettering = { x: number; y: number; text: string; kind: 'sea' | 'land' | 'forest' };
	type Names = { words: Lettering[]; towns: TownLabel[] };
	/** The names for one moment. In the last one they cover the whole sheet, and slide with it. */
	const names = $derived.by<Names>(() => {
		void lettered;
		if (!width) return { words: [], towns: [] };
		const on: View = last ? { sheet: laidSheet, zoom: laidZoom, x: 0, y: 0 } : view;
		const w = last ? reliefs[laidSheet].width * laidZoom : width;
		const h = last ? reliefs[laidSheet].height * laidZoom : height;
		type Box = [number, number, number, number];
		const taken: Box[] = [];
		if (!last && width >= 1100) taken.push([0, 0, 640, 150]);
		// The line under the dashed ring, and the prints' overhang, need their own room.
		if (step === 2) taken.push([at[0] - 100, at[1] + trueRadius + 2, at[0] + 100, at[1] + trueRadius + 30]);
		if (step === 3) taken.push([at[0] - 1.02 * radius, at[1] - 1.2 * radius, at[0] + 1.1 * radius, at[1] + 1.25 * radius]);
		const words: Lettering[] = [];
		const set = (list: Name[], kind: Lettering['kind'], size: number, font: string, spread: number) => {
			for (const [text, lon, lat] of list) {
				const [x, y] = onPage(on, [lon, lat]);
				const half = wide_(text, font, size, spread) / 2;
				const box: Box = [x - half - 6, y - size * 0.8, x + half + 6, y + size * 0.45];
				if (box[0] < 4 || box[2] > w - 4 || box[1] < 4 || box[3] > h - 4) continue;
				if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
				taken.push(box);
				words.push({ x, y, text, kind });
			}
		};
		const place_ = `italic 500 ${seaSize}px ${faces.place}`;
		if (!tiny) set(SEAS[laidSheet], 'sea', seaSize, place_, 0.04);
		if (laidSheet === 'world') {
			set(FORESTS, 'forest', seaSize, place_, 0);
			return { words, towns: [] };
		}
		set(LANDS, 'land', landSize, `600 ${landSize}px ${faces.sans}`, 0.16);
		// The hole's own names come from the live list, so on the big map only large towns are printed.
		const least = last ? (wide ? 330_000 : 700_000) : step === 2 ? (wide ? 170_000 : 330_000) : wide ? 24_000 : 120_000;
		const towns = nameTowns(PRINTED, on, w, h, {
			least,
			size: townSize,
			first: step === 1 ? named : [],
			keepOut: taken,
			hole: last ? undefined : { x: at[0], y: at[1], r: radius },
			measure: (text, big) => wide_(text, `${big ? 700 : 500} ${townSize * (big ? 1.08 : 1)}px ${faces.sans}`, townSize)
		});
		return { words, towns };
	});

	const covered = $derived(new Set(townsWithin(PRINTED, spot, km).map((t) => t[0] + t[1])));

	// --- Radar pictures laid over the hole: rows of 60 km, tilted as the satellite's path is ---
	const laid = $derived.by(() => {
		const [w, h] = print;
		const whole = Math.floor(prints);
		const rest = prints - whole;
		const rows = [1, 2, 2, 2];
		const out: { x: number; y: number; part: number; turn: number }[] = [];
		let left = whole;
		rows.forEach((n, row) => {
			const count = Math.min(n, left);
			left -= count;
			const extra = row === 0 ? rest * w : 0;
			for (let i = 0; i < count; i++)
				out.push({ x: (i - (count - 1) / 2) * (w + 1.5) - extra / 2, y: (row - 1.5) * (h + 1.5), part: 1, turn: ((i * 7 + row * 5) % 3) - 1 });
			if (extra) out.push({ x: (w + 1.5) / 2 + extra / 2 - extra / 2, y: (row - 1.5) * (h + 1.5), part: rest, turn: 0.6 });
		});
		return out;
	});

	/** The list of towns keeps beside the hole on a wide screen, and clear of the finger on a narrow one. */
	let tagHeight = $state(0);
	const beside = $derived.by(() => {
		const [x, y] = holeAt;
		if (wide) {
			const left = x > width * 0.66;
			const room = tagHeight / 2 + 8;
			return `translate(${x + (left ? -holeR - 14 : holeR + 14)}px, ${Math.max(room, Math.min(height - room, y))}px) translate(${left ? -100 : 0}%, -50%)`;
		}
		const below = y < height * 0.42;
		return `translate(${Math.max(84, Math.min(width - 84, x))}px, ${y + (below ? holeR + 12 : -holeR - 12)}px) translate(-50%, ${below ? 0 : -100}%)`;
	});

	// --- A scale that is true where the hole is ---
	const rule = $derived.by(() => {
		const perKm =
			view.sheet === 'world' ? ((project('world', [10, 0])[0] - project('world', [0, 0])[0]) * view.zoom) / 1111.95 : localScale(view, spot[1]);
		const most = wide ? 150 : 92;
		const length = [5000, 2000, 1000, 500, 200, 100, 50, 20].find((n) => n * perKm <= most) ?? 10;
		return { length, px: length * perKm };
	});
	const mapName = $derived(
		view.sheet === 'world' ? 'at the equator' : view.sheet === 'mercator' ? (wide ? 'here, on Mercator’s map' : 'here') : wide ? 'anywhere on this map' : ''
	);

	// --- Dragging ---
	let dragging = $state(false);
	let moved = $state(false);
	let quick = $state(false);
	let grip: XY = [0, 0];
	const local = (e: PointerEvent): XY => {
		const box = root!.getBoundingClientRect();
		return [e.clientX - box.left, e.clientY - box.top];
	};

	function grab(e: PointerEvent) {
		if (!last || e.button !== 0) return;
		const p = local(e);
		grip = [holeAt[0] - p[0], holeAt[1] - p[1]];
		land();
		quick = false;
		dragging = true;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function drag(e: PointerEvent) {
		if (!dragging) return;
		const p = local(e);
		place = region.placeAt([p[0] + grip[0], p[1] + grip[1]]);
		moved = true;
	}

	function drop() {
		dragging = false;
	}

	/** A tap on the map sends the hole to that place. */
	function tap(e: PointerEvent) {
		if (!last || dragging) return;
		const p = local(e);
		if (Math.hypot(p[0] - down[0], p[1] - down[1]) > 8) return;
		quick = true;
		place = region.placeAt(settle(p));
		moved = true;
	}
	let down: XY = [-99, -99];
	/** The spot on the page where the place now under `p` will lie once the map has slid. */
	function settle(p: XY): XY {
		const v = held.view;
		const under: XY = [(p[0] - v.x) / v.zoom, (p[1] - v.y) / v.zoom];
		return region.pageOf(under);
	}

	function nudge(e: KeyboardEvent) {
		if (!last) return;
		const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
		if (!by) return;
		e.preventDefault();
		quick = true;
		const stride = e.shiftKey ? 60 : 16;
		place = region.placeAt([holeAt[0] + by[0] * stride, holeAt[1] + by[1] * stride]);
		moved = true;
	}
</script>

{#snippet lettering(n: Names, hollow: boolean)}
	<!-- The box slides, not the drawing in it: moving an svg makes the browser set all its words again. -->
	<div class="names" aria-hidden="true" style:transform={last ? `translate(${view.x}px, ${view.y}px)` : undefined}>
	<svg>
		{#if !hollow}
			{#each n.words as word (word.text)}
				<text x={word.x} y={word.y} class={word.kind} text-anchor="middle">{word.text}</text>
			{/each}
		{:else}
			{#each n.towns as t (t.place[0] + t.place[1])}
				{@const inside = covered.has(t.place[0] + t.place[1])}
				<g class="town" class:is-big={t.big} class:is-inside={inside} class:is-gone={inside && step === 3}>
					<circle cx={t.x} cy={t.y} r={t.big ? 3.2 : 2.2} />
					<text x={t.x + (t.left ? -7 : 7)} y={t.y + t.dy + townSize * 0.35} text-anchor={t.left ? 'end' : 'start'}>{t.place[0]}</text>
				</g>
			{/each}
		{/if}
	</svg>
	</div>
{/snippet}

<div
	class="map"
	class:is-still={still}
	class:is-flying={flying}
	class:is-dive={step === 0 || (step === 1 && dived)}
	class:is-last={last}
	class:is-quick={quick && !flying}
	class:is-dragging={dragging}
	bind:this={root}
	bind:clientWidth={width}
	bind:clientHeight={height}
	style:--flight="{FLIGHT}ms"
>
	<noscript><img src={asset('plates/relief-world.webp')} alt="" class="plain" /></noscript>
	{#if width > 0}
		<div class="drawing" role="img" aria-label={label}>
			{#each SHEETS as s (s)}
				{#if !still || s === view.sheet}
					<div
						class="sheet"
						class:is-on={s === view.sheet}
						class:is-leaving={s === leaving}
						bind:this={sheetEls[s]}
						style:width="{reliefs[s].width}px"
						style:height="{reliefs[s].height}px"
						style:transform={s === view.sheet ? css(view) : undefined}
					>
						{#if close}<img
							src={asset(`plates/relief-${s}.webp`)}
							srcset="{asset(`plates/relief-${s}-half.webp`)} {reliefs[s].width / 2}w, {asset(`plates/relief-${s}.webp`)} {reliefs[s].width}w"
							sizes={wide ? `${Math.round(reliefs[s].width * (s === 'world' ? world.zoom : (near * 6371) / reliefs[s].scale))}px` : '380px'}
							alt=""
							decoding="async"
							onload={(e) => void (e.currentTarget as HTMLImageElement).decode().catch(() => {})}
						/>{/if}
						{#if lines}
							<svg viewBox="0 0 {reliefs[s].width} {reliefs[s].height}" aria-hidden="true">
								<g class="grid" stroke-width={0.8 * pen[s]}>{#each lines[s].grid as d, i (i)}<path {d} />{/each}</g>
								<g class="borders" stroke-width={(s === 'world' ? 0.7 : 1) * pen[s]} stroke-dasharray="{1.2 * pen[s]} {3 * pen[s]}"
									>{#each lines[s].borders as d, i (i)}<path {d} />{/each}</g
								>
								<g class="coast" stroke-width={(s === 'world' ? 0.75 : 1.05) * pen[s]}>{#each lines[s].coast as d, i (i)}<path {d} />{/each}</g>
							</svg>
						{/if}
					</div>
				{/if}
			{/each}

			{#key scene}
				<div class="lettering">{@render lettering(names, false)}</div>
			{/key}

			<svg class="over" class:is-hidden={step !== 0} aria-hidden="true">
				<path d={cone} class="cone" />
				<circle cx={dot.at[0]} cy={dot.at[1]} r={Math.max(dot.r, 2)} class="dot" />
			</svg>
			{#if step === 0 || !still}
				<p class="lens-note" class:is-hidden={step !== 0} class:is-beside={tall} style:left="{tall ? lens.x + lens.r + 12 : lens.x}px" style:top="{tall ? (tiny ? height - 17 : lens.y) : lens.y + lens.r + 8}px">
					<b>a year’s loss, in one hole</b>
					<span hidden={tiny}>drawn {Math.round(lens.r / dot.r)} times wider than on the map</span>
				</p>
			{/if}
		</div>

		<!-- svelte-ignore a11y_no_static_element_interactions (a tap is a shortcut; the hole itself is a button with arrow keys) -->
		<div class="ground" onpointerdown={(e) => (down = local(e))} onpointerup={tap}></div>

		<button
			type="button"
			class="hole"
			class:is-lens={step === 0}
			disabled={!last}
			tabindex={last ? 0 : -1}
			aria-label="The hole. Drag it, or move it with the arrow keys."
			bind:this={holeEl}
			style:transform={holeCss(holeAt, holeR)}
			onpointerdown={grab}
			onpointermove={drag}
			onpointerup={drop}
			onpointercancel={drop}
			onkeydown={nudge}
			onkeyup={() => (quick = false)}
		>
			<img
				src={asset('plates/clearing.webp')}
				srcset="{asset('plates/clearing-360.webp')} 360w, {asset('plates/clearing.webp')} 640w"
				sizes="{Math.round(Math.max(holeR, 60) * 2)}px"
				alt=""
				draggable="false"
				loading="lazy"
			/>
		</button>

		<div class="lettering over-hole" aria-hidden="true">
			{#key scene}<div class="lettering">{@render lettering(names, true)}</div>{/key}

			<svg class="ring" class:is-hidden={!(step === 2 || (last && sheet === 'mercator'))} style:transform="translate({holeAt[0]}px, {holeAt[1]}px)">
				<circle r={trueRadius} />
				{#if step === 2}<text y={trueRadius + (wide ? 22 : 16)} text-anchor="middle">its size in the Amazon</text>{/if}
			</svg>

			<div class="prints" style:transform="translate({middle[0]}px, {middle[1]}px) rotate(-11deg)">
				{#each laid as p, i (i)}
					<div
						class="print"
						class:is-waiting={step !== 3}
						style:width="{print[0] * near * p.part}px"
						style:height="{print[1] * near}px"
						style:left="{(p.x - (print[0] * p.part) / 2) * near}px"
						style:top="{(p.y - print[1] / 2) * near}px"
						style:rotate="{p.turn}deg"
						style:background-image={close ? `url(${asset('plates/radar-prints.webp')})` : undefined}
						style:background-size="{print[0] * near * clearing.radar_prints.columns}px auto"
						style:background-position="{-(i % clearing.radar_prints.columns) * print[0] * near}px {-Math.floor(i / clearing.radar_prints.columns) * print[1] * near}px"
						style:transition-delay="{step === 3 ? FLIGHT * 0.8 + i * 110 : 0}ms"
					></div>
				{/each}
			</div>

			{#if last}
				<div
					class="under"
					bind:clientHeight={tagHeight}
					class:is-away={flying}
					style:transform={beside}
				>
					{#if under.length}
						{#each under.slice(0, tiny ? 3 : wide ? 5 : 4) as name, i (i)}<span class:is-first={i === 0}>{name}</span>{/each}
					{:else}
						<i>no big town</i>
					{/if}
				</div>
			{/if}
		</div>

		<div class="grain" style:background-image="url({asset('plates/grain.webp')})"></div>

		<div class="scale" class:is-away={flying || (tiny && step === 0)} class:is-mid={step === 0 && !tall} aria-hidden="true">
			<svg width={rule.px + 2} height="9"><path d="M1 0V8H{rule.px + 1}V0M{rule.px / 2 + 1} 3V8" /></svg>
			<span>{rule.length.toLocaleString('en-GB')} km {mapName}</span>
		</div>

		{#if last}
			<div class="choice" class:is-away={flying && !moved} role="radiogroup" aria-label="Which map">
				{#each [['home', 'True sizes'], ['mercator', 'Mercator']] as const as [id, text] (id)}
					<button type="button" role="radio" aria-checked={sheet === id} class:is-on={sheet === id} onclick={() => (sheet = id)}>{text}</button>
				{/each}
			</div>
			{#if !moved && !tiny}
				<p class="hint" class:is-away={flying} aria-hidden="true" style:left="{holeAt[0]}px" style:top="{wide ? holeAt[1] - holeR - 10 : holeAt[1] + holeR + 8}px" class:is-below={!wide}>drag me</p>
			{/if}
		{/if}
	{/if}
</div>

<style>
	.map {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: var(--map-sea-buff);
		border-block: 1.5px solid var(--ink-walnut);
		user-select: none;
		-webkit-user-select: none;
	}

	.map > *,
	.drawing > *,
	.over-hole > * {
		position: absolute;
	}

	.plain {
		width: 100%;
		height: auto;
	}

	.drawing,
	.lettering,
	.over,
	.ground {
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.sheet {
		left: 0;
		top: 0;
		transform-origin: 0 0;
		visibility: hidden;
	}

	.sheet.is-on,
	.sheet.is-leaving {
		visibility: visible;
	}

	.is-last .sheet.is-on,
	.is-last .names,
	.is-last .hole,
	.is-last .ring,
	.under {
		will-change: transform;
	}

	.sheet > * {
		position: absolute;
		left: 0;
		top: 0;
		width: 100%;
		height: 100%;
		max-width: none;
	}

	.sheet g {
		fill: none;
		stroke-linejoin: round;
		stroke-linecap: round;
	}

	.grid {
		stroke: var(--ink-walnut);
		stroke-opacity: 0.18;
	}

	.coast {
		stroke: var(--ink-umber);
	}

	.borders {
		stroke: var(--ink-walnut);
	}

	.names,
	.names svg,
	.ring,
	.over {
		position: absolute;
		left: 0;
		top: 0;
		overflow: visible;
		pointer-events: none;
	}

	.names,
	.names svg,
	.ring {
		width: 1px;
		height: 1px;
	}

	.lettering {
		pointer-events: none;
	}

	/* New names wait until the map has all but landed; old ones go at once, because their element does. */
	.map:not(.is-still) .names {
		animation: show 420ms ease calc(var(--flight) * 0.86) backwards;
	}

	.map.is-dive:not(.is-still) .names {
		animation-delay: calc(var(--flight) * 1.3);
	}

	@keyframes show {
		from {
			opacity: 0;
		}
	}

	text {
		font-family: var(--font-sans);
		paint-order: stroke;
		stroke-linejoin: round;
	}

	.sea,
	.forest {
		font-family: var(--font-place);
		font-style: italic;
		font-size: 18px;
		font-weight: 500;
	}

	.sea {
		fill: var(--ink-walnut);
		letter-spacing: 0.04em;
	}

	.forest {
		fill: var(--ramp-biomass-7);
		stroke: var(--ramp-biomass-1);
		stroke-width: 3.5px;
	}

	.land {
		font-size: 15px;
		font-weight: 600;
		letter-spacing: 0.16em;
		fill: var(--ink-umber);
		stroke: color-mix(in srgb, var(--ramp-biomass-1) 72%, transparent);
		stroke-width: 3px;
	}

	.town text {
		font-size: 13.5px;
		font-weight: 500;
		fill: var(--ink-sepia);
		stroke: color-mix(in srgb, var(--ramp-biomass-1) 88%, transparent);
		stroke-width: 3px;
	}

	.town.is-big text {
		font-size: 14.6px;
		font-weight: 700;
	}

	.town circle {
		fill: var(--paper-vellum);
		stroke: var(--ink-sepia);
		stroke-width: 1.3;
	}

	.town.is-inside text {
		fill: var(--paper-vellum);
		stroke: var(--ink-sepia);
	}

	.town.is-gone {
		opacity: 0;
		transition: opacity 300ms ease;
	}

	.over {
		transition: opacity 260ms ease;
	}

	.cone {
		fill: none;
		stroke: var(--accent-sienna);
		stroke-width: 1.2;
	}

	.dot {
		fill: var(--accent-sienna);
		stroke: var(--paper-vellum);
		stroke-width: 1;
	}

	.lens-note {
		display: grid;
		justify-items: center;
		margin: 0;
		transform: translateX(-50%);
		text-align: center;
		white-space: nowrap;
		transition: opacity 260ms ease;
	}

	.lens-note [hidden] {
		display: none;
	}

	.lens-note.is-beside {
		justify-items: start;
		max-width: 46vw;
		transform: translateY(-50%);
		text-align: left;
		white-space: normal;
	}

	.lens-note b {
		white-space: nowrap;
		font: italic 500 clamp(1rem, 0.85rem + 0.5vw, 1.3rem) / 1.3 var(--font-place);
		color: var(--accent-sienna);
	}

	.lens-note span {
		font: 400 0.84rem / 1.3 var(--font-sans);
		color: var(--ink-walnut);
	}

	.is-hidden,
	.is-away {
		opacity: 0;
	}

	.under,
	.scale,
	.choice,
	.hint {
		transition: opacity 260ms ease;
	}

	/* --- The hole --- */
	.hole {
		left: -150px;
		top: -150px;
		width: 300px;
		height: 300px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
	}

	.hole img {
		display: block;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}

	.is-last .hole {
		cursor: grab;
		touch-action: none;
	}

	.is-last .hole::before {
		content: '';
		position: absolute;
		inset: -18%;
	}

	.is-dragging .hole {
		cursor: grabbing;
	}

	.is-last.is-quick .hole,
	.is-last.is-quick .sheet,
	.is-last.is-quick .names,
	.is-last.is-quick .ring,
	.is-last.is-quick .under {
		transition: transform 320ms ease;
	}

	.hole:focus-visible {
		outline: none;
	}

	.hole:focus-visible::after {
		content: '';
		position: absolute;
		inset: -7%;
		border: 10px solid var(--ink-sepia);
	}

	.ring {
		transition: opacity 500ms ease calc(var(--flight) * 0.9);
	}

	.ring.is-hidden {
		transition: opacity 160ms ease;
	}

	.ring circle {
		fill: none;
		stroke: var(--paper-vellum);
		stroke-width: 2.2;
		stroke-dasharray: 8 6;
	}

	.ring text {
		font: italic 500 17px var(--font-place);
		fill: var(--paper-vellum);
		stroke: var(--ink-sepia);
		stroke-width: 3.4px;
	}

	/* --- Radar pictures --- */
	.prints {
		left: 0;
		top: 0;
		width: 0;
		height: 0;
	}

	.print {
		position: absolute;
		background-repeat: no-repeat;
		border: 0.8px solid var(--ink-umber);
		transition:
			opacity 260ms ease,
			translate 420ms cubic-bezier(0.2, 0.8, 0.3, 1),
			scale 420ms cubic-bezier(0.2, 0.8, 0.3, 1);
	}

	.print.is-waiting {
		opacity: 0;
		translate: 3rem -5rem;
		scale: 1.5;
	}

	/* --- The last moment --- */
	.under {
		display: grid;
		gap: 0.08em;
		left: 0;
		top: 0;
		padding: 0.45em 0.7em 0.5em;
		background: var(--paper-manilla);
		border: 1.2px solid var(--border-control);
		font: 500 0.95rem / 1.25 var(--font-sans);
		color: var(--ink-sepia);
		white-space: nowrap;
		pointer-events: none;
	}

	.under .is-first {
		font: italic 600 1.22em / 1.2 var(--font-place);
		color: var(--accent-sienna);
	}

	.hint {
		margin: 0;
		padding: 0.05em 0.45em 0.15em;
		background: color-mix(in srgb, var(--paper-manilla) 86%, transparent);
		transform: translate(-50%, -100%);
		font: italic 600 1.15rem / 1.2 var(--font-place);
		color: var(--accent-sienna);
		pointer-events: none;
	}

	.hint.is-below {
		transform: translate(-50%, 0);
	}

	.grain {
		inset: 0;
		pointer-events: none;
		transition: opacity 400ms ease;
	}

	/* A whole screen of texture is a lot to mix into every frame, and in flight nobody sees it. */
	.is-flying .grain {
		opacity: 0;
		transition-duration: 120ms;
	}

	.scale {
		left: clamp(0.8rem, 2vw, 1.6rem);
		bottom: clamp(0.7rem, 1.6vw, 1.2rem);
		display: grid;
		gap: 0.2rem;
		padding: 0.35rem 0.6rem 0.3rem;
		background: color-mix(in srgb, var(--map-sea-buff) 96%, transparent);
		font: 400 0.8rem / 1.25 var(--font-mono);
		color: var(--ink-umber);
		pointer-events: none;
	}

	/* The lens stands in the corner of the world map, so its scale moves to the Southern Ocean. */
	.scale.is-mid {
		left: 50%;
		transform: translateX(-50%);
	}

	.scale path {
		fill: none;
		stroke: var(--ink-umber);
		stroke-width: 1.4;
	}

	.choice {
		right: clamp(0.8rem, 2vw, 1.6rem);
		bottom: clamp(0.7rem, 1.6vw, 1.2rem);
		display: flex;
	}

	.choice button {
		min-height: 2.75rem;
		padding: 0 0.95rem;
		border: 1.2px solid var(--border-control);
		background: var(--paper-manilla);
		color: var(--ink-sepia);
		font: 500 0.95rem / 1 var(--font-sans);
		cursor: pointer;
	}

	.choice button + button {
		border-left: 0;
	}

	.choice button.is-on {
		background: var(--ink-sepia);
		border-color: var(--ink-sepia);
		color: var(--paper-vellum);
	}

	@media (max-width: 759px) {
		.sea,
		.forest {
			font-size: 13.5px;
		}

		.land {
			font-size: 11.5px;
			letter-spacing: 0.12em;
		}

		.town text {
			font-size: 12px;
		}

		.town.is-big text {
			font-size: 13px;
		}

		.ring text {
			font-size: 14px;
		}

		.scale {
			font-size: 0.72rem;
		}

		.under {
			font-size: 0.88rem;
		}
	}

	.is-still *,
	.is-still *::before {
		animation: none !important;
		transition: none !important;
	}
</style>
