/**
 * P2-19 "The same hug": the geometry of one tree whose leaves are real trees.
 *
 * pipeline/same_hug.py decides which trees, in what order, and grows the branches. This module
 * turns its files into places, sizes, threads and leaf outlines. Pure functions: no DOM, no fetch,
 * no colour values (rampSteps mixes whatever colours it is given).
 */

/** static/data/same_hug_trees.json: rows run from the driest home to the wettest. */
export type HugRecords = {
	species: [latin: string, common: string][];
	countries: string[];
	/** [height dm, crown width dm, colour step, leaf shape, species (-1: not recorded), country, trunk mm] */
	trees: number[][];
};

/** static/data/same_hug_{wide,mid,narrow}.json. Tenths of a unit, except W to px. */
export type HugSheet = {
	W: number;
	H: number;
	x0: number;
	x1: number;
	ground: number;
	px: number;
	cuts: number[];
	strip: number[][];
	root: number[];
	lx: number[];
	att: number[];
	up: number[];
	dx: number[];
	dy: number[];
};

export type HugTree = {
	sheet: HugSheet;
	leaves: number;
	twigs: number;
	/** Twig ends. Twig 0 is the foot of the trunk; every parent comes before its children. */
	x: Float32Array;
	y: Float32Array;
	parent: Int32Array;
	/** How many leaves hang beyond each twig. */
	load: Float64Array;
	/** Distance from the foot of the trunk, along the wood. */
	reach: Float64Array;
	leafX: Float32Array;
	leafY: Float32Array;
	leafAngle: Float32Array;
	leafSize: Float32Array;
	/** The twig each leaf hangs from. */
	hangs: Int32Array;
	/** Twigs and leaves in the order the growing tree reaches them. */
	twigOrder: Uint32Array;
	leafOrder: Uint32Array;
	longest: number;
};

export const COLOUR_STEPS = 24;
const HEIGHT = 0;
const CROWN = 1;
/** A crown this wide (m) draws a leaf of the sheet's base size. */
const TYPICAL_CROWN = 7.4;

/** Order of 0..n-1 by key, without a comparator: packs key and index into one number. */
function orderBy(keys: Float64Array): Uint32Array {
	const packed = new Float64Array(keys.length);
	for (let i = 0; i < keys.length; i++) packed[i] = Math.round(keys[i] * 16) * 65536 + i;
	packed.sort();
	return Uint32Array.from(packed, (v) => v % 65536);
}

export function growTree(records: HugRecords, sheet: HugSheet, baseLeaf: number): HugTree {
	const leaves = records.trees.length;
	const twigs = sheet.up.length + 1;
	if (sheet.lx.length !== leaves || sheet.att.length !== leaves) {
		throw new Error(`hug: sheet has places for ${sheet.lx.length} leaves, records have ${leaves}`);
	}
	const x = new Float32Array(twigs);
	const y = new Float32Array(twigs);
	const parent = new Int32Array(twigs);
	const reach = new Float64Array(twigs);
	const load = new Float64Array(twigs);
	// Whole tenths until the very end, so 5,000 small steps add up without drifting.
	const tx = new Int32Array(twigs);
	const ty = new Int32Array(twigs);
	tx[0] = sheet.root[0];
	ty[0] = sheet.root[1];
	parent[0] = -1;
	for (let i = 1; i < twigs; i++) {
		const p = i - sheet.up[i - 1];
		if (!(p >= 0 && p < i)) throw new Error(`hug: twig ${i} has parent ${p}`);
		parent[i] = p;
		tx[i] = tx[p] + sheet.dx[i - 1];
		ty[i] = ty[p] + sheet.dy[i - 1];
		reach[i] = reach[p] + Math.hypot(sheet.dx[i - 1], sheet.dy[i - 1]) / 10;
	}
	for (let i = 0; i < twigs; i++) {
		x[i] = tx[i] / 10;
		y[i] = ty[i] / 10;
	}

	const hangs = Int32Array.from(sheet.att);
	const leafX = new Float32Array(leaves);
	const leafY = new Float32Array(leaves);
	const leafAngle = new Float32Array(leaves);
	const leafSize = new Float32Array(leaves);
	const leafReach = new Float64Array(leaves);
	for (let i = 0; i < leaves; i++) {
		const t = records.trees[i];
		const twig = hangs[i];
		load[twig]++;
		leafX[i] = sheet.lx[i] / 10;
		leafY[i] = sheet.ground - (t[HEIGHT] / 10) * sheet.px;
		// A little sway about the twig's direction, fixed per leaf, so rows of leaves don't comb.
		const sway = (((i * 2654435761) >>> 0) / 4294967296 - 0.5) * 1.15;
		leafAngle[i] = Math.atan2(leafY[i] - y[twig], leafX[i] - x[twig]) + sway;
		leafSize[i] = baseLeaf * (t[CROWN] / 10 / TYPICAL_CROWN) ** 0.55;
		leafReach[i] = reach[twig];
	}
	for (let i = twigs - 1; i > 0; i--) load[parent[i]] += load[i];

	return {
		sheet,
		leaves,
		twigs,
		x,
		y,
		parent,
		load,
		reach,
		leafX,
		leafY,
		leafAngle,
		leafSize,
		hangs,
		twigOrder: orderBy(reach).subarray(1),
		leafOrder: orderBy(leafReach),
		longest: reach.reduce((a, b) => Math.max(a, b), 0)
	};
}

/** Height in metres of a point on the sheet. */
export const heightAt = (sheet: HugSheet, y: number): number => (sheet.ground - y) / sheet.px;

/** Wood thickness: the trunk's true width at the foot, thinning as leaves leave (r^2.9 is shared out). */
export function thickness(load: number, total: number, trunk: number): number {
	return Math.max(0.34, trunk * (load / total) ** (1 / 2.9));
}

/**
 * The route from a leaf home to the foot of the trunk. `edge` stops where the wood is thick enough
 * to carry the line on its own: only among leaves does the line need a pale edge.
 */
export function thread(tree: HugTree, leaf: number, trunk: number): { line: string; edge: string } {
	const at = (v: number) => Math.round(v * 10) / 10;
	let line = `M${at(tree.leafX[leaf])} ${at(tree.leafY[leaf])}`;
	let edge = line;
	for (let n = tree.hangs[leaf]; n >= 0; n = tree.parent[n]) {
		const step = `L${at(tree.x[n])} ${at(tree.y[n])}`;
		line += step;
		if (thickness(tree.load[n], tree.load[0], trunk) < 2.4) edge += step;
	}
	return { line, edge };
}

/** True if the route from this leaf starts by climbing, so a label above it would sit on the line. */
export function leavesUpwards(tree: HugTree, leaf: number): boolean {
	let n = tree.hangs[leaf];
	for (let k = 0; k < 9 && tree.parent[n] >= 0; k++) n = tree.parent[n];
	return tree.y[n] < tree.leafY[leaf] - 2;
}

export function nearestLeaf(tree: HugTree, x: number, y: number, within: number): number | null {
	let best = within * within;
	let found: number | null = null;
	for (let i = 0; i < tree.leaves; i++) {
		const d = (tree.leafX[i] - x) ** 2 + (tree.leafY[i] - y) ** 2;
		if (d < best) {
			best = d;
			found = i;
		}
	}
	return found;
}

/** Tops of a column of labels, each as near its wanted place as a minimum gap allows. */
export function stack(wanted: number[], gap: number): number[] {
	const order = wanted.map((_, i) => i).sort((a, b) => wanted[a] - wanted[b] || a - b);
	const out = [...wanted];
	for (let pass = 0; pass < 60; pass++) {
		let moved = false;
		for (let k = 1; k < order.length; k++) {
			const short = gap - (out[order[k]] - out[order[k - 1]]);
			if (short > 1e-6) {
				out[order[k]] += short / 2;
				out[order[k - 1]] -= short / 2;
				moved = true;
			}
		}
		if (!moved) break;
	}
	return out;
}

/* ---------------------------------------------------------------- colour steps */

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

/** Mix two #rrggbb colours; t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
	const [p, q] = [channels(a), channels(b)];
	return toHex(p.map((v, i) => v + (q[i] - v) * t));
}

/** `n` colours spread evenly along the given stops. */
export function rampSteps(stops: string[], n = COLOUR_STEPS): string[] {
	return Array.from({ length: n }, (_, k) => {
		const at = ((k + 0.5) / n) * (stops.length - 1);
		const i = Math.min(stops.length - 2, Math.floor(at));
		return mix(stops[i], stops[i + 1], at - i);
	});
}

/* ---------------------------------------------------------------- leaf outlines */

/** A leaf outline along +x: stem at 0,0, tip at 1,0. Order matches the pipeline's leaf_shape. */
export type LeafShape = {
	name: string;
	d: string;
	/** fill: a blade; line: needles, stroked at this width; ring: species not recorded. */
	style: 'fill' | 'line' | 'ring';
	line?: number;
	rib?: boolean;
};

const r3 = (v: number) => +v.toFixed(3);
const { sin, cos, PI, max, min, abs } = Math;

/** Symmetrical blade from a half-width function. */
function blade(half: (t: number) => number, n = 26): string {
	const pts: string[] = [];
	for (let i = 0; i <= n; i++) pts.push(`${r3(i / n)} ${r3(-half(i / n))}`);
	for (let i = n; i >= 0; i--) pts.push(`${r3(i / n)} ${r3(half(i / n))}`);
	return `M${pts.join('L')}Z`;
}

function leaflet(x: number, a: number, l: number, h: number): string {
	const [c, s] = [cos(a), sin(a)];
	const [mx, my] = [x + (c * l) / 2, (s * l) / 2];
	return `M${r3(x)} 0Q${r3(mx - s * h)} ${r3(my + c * h)} ${r3(x + c * l)} ${r3(s * l)}Q${r3(mx + s * h)} ${r3(my - c * h)} ${r3(x)} 0Z`;
}

const wave = (t: number) => max(0, sin(t));

export const LEAF_SHAPES: LeafShape[] = [
	{
		name: 'Species not recorded',
		style: 'ring',
		d: 'M0 0L.27 0a.23 .23 0 1 0 .46 0a.23 .23 0 1 0 -.46 0Z'
	},
	{
		name: 'Pines',
		style: 'line',
		line: 0.085,
		d: [-0.46, -0.23, 0, 0.23, 0.46]
			.map((a) => {
				const l = 1 - abs(a) * 0.18;
				return `M0 0Q${r3(0.5 * cos(a * 0.6))} ${r3(0.5 * sin(a * 0.6))} ${r3(cos(a) * l)} ${r3(sin(a) * l)}`;
			})
			.join('')
	},
	{
		name: 'Spruces, firs and other conifers',
		style: 'line',
		line: 0.075,
		d:
			'M0 0L1 0' +
			[0, 1, 2, 3, 4, 5, 6]
				.map((i) => {
					const [x, l] = [0.1 + i * 0.125, 0.27 * (1 - i * 0.085)];
					return `M${r3(x)} 0L${r3(x + l * 0.62)} ${r3(-l)}M${r3(x)} 0L${r3(x + l * 0.62)} ${r3(l)}`;
				})
				.join('')
	},
	{
		name: 'Oaks with lobed leaves',
		style: 'fill',
		rib: true,
		d: blade((t) => (0.1 + 0.26 * t ** 0.9) * (1 - t) ** 0.28 * min(1, t * 20) * (1 + 0.3 * cos(6.8 * PI * t + 2.4)), 44)
	},
	{
		name: 'Holm oak and other unlobed oaks',
		style: 'fill',
		rib: true,
		d: blade((t) => 0.24 * wave(PI * t ** 0.78) ** 0.8 * (1 + 0.13 * (((t * 6) % 1) - 0.5)), 48)
	},
	{
		name: 'Maples and sweetgums',
		style: 'fill',
		rib: true,
		d: `M${[
			[-2.6, 0.16],
			[-2.25, 0.36],
			[-1.72, 0.2],
			[-1.18, 0.5],
			[-0.72, 0.27],
			[0, 0.62],
			[0.72, 0.27],
			[1.18, 0.5],
			[1.72, 0.2],
			[2.25, 0.36],
			[2.6, 0.16]
		]
			.map(([a, r]) => `${r3(0.38 + r * cos(a))} ${r3(r * sin(a))}`)
			.join('L')}Z`
	},
	{ name: 'Eucalypts', style: 'fill', d: 'M0 0Q.35 -.34 1 .1Q.45 -.08 0 0Z' },
	{
		name: 'The pea family',
		style: 'fill',
		d:
			'M0 -.02L.8 -.012L.8 .012L0 .02Z' +
			[0.16, 0.34, 0.52, 0.7].map((x) => leaflet(x, -1, 0.3, 0.12) + leaflet(x, 1, 0.3, 0.12)).join('') +
			leaflet(0.74, 0, 0.28, 0.11)
	},
	{
		name: 'Other broadleaves of the tropics',
		style: 'fill',
		rib: true,
		d: blade((t) => (t < 0.8 ? 0.215 * wave(PI * (t / 0.88) ** 0.95) ** 0.9 : 0.075 * ((1 - t) / 0.2) ** 1.2))
	},
	{
		name: 'Other broadleaves elsewhere',
		style: 'fill',
		rib: true,
		d: blade((t) => 0.29 * wave(PI * t ** 0.72) ** 1.05)
	}
];
/** The rib, for shapes that have one. */
export const RIB = 'M.02 0L.82 0';

/* ---------------------------------------------------------------- words */

/** A median the way the page rounds it: one decimal, halves up. */
export function typical(heightsDm: number[]): number {
	const v = [...heightsDm].sort((a, b) => a - b);
	const m = v.length >> 1;
	const mid = v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
	return Math.floor(mid + 0.5 + 1e-9) / 10;
}

export const metres = (v: number): string =>
	v.toLocaleString('en-GB', { maximumFractionDigits: 1 });

/** "holm oak" → "Holm oak"; names that start with a place or a person are already capital. */
export const capital = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);
