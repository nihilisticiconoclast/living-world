/**
 * Geometry for "One rope, two halves", the Act II coda.
 *
 * Every live tree in the Wytham Woods plot becomes one thread. Threads leave the crowns of the painted
 * wood (pipeline/plates/wood.py), twist into one rope, part into two (giants, everything else) and end in
 * two cut faces. A thread's share of a rope's cross-section is its tree's share of the wood: thread area
 * ∝ volume, so thickness ∝ √volume, and a face's area is the sum of its trees'.
 *
 * Pure functions. pipeline/rope.mjs runs them once so the rope can be painted; the page runs them again
 * to find the thread under a pointer. Grain: one thread = one live tree.
 */

export type TreeIn = {
	tree_id: string;
	x: number;
	y: number;
	dbh_cm: number;
	volume_m3: number;
	live: boolean;
};

/** Wide: the rope runs to the right. Tall: it climbs, like a trunk with two boughs. */
export type Orientation = 'wide' | 'tall';
export type Group = 'giants' | 'rest';
type Pt = [number, number];

export type Strand = {
	id: string;
	dbh: number;
	volume: number;
	/** Share of all the living wood, 0 to 1. */
	share: number;
	group: Group;
	/** Thickness in the rope, in drawing units. Thinner on the way there: multiply by the model's taper. */
	width: number;
	/** [x0, y0, x1, y1, …] from the crown to the cut end. */
	points: Float32Array;
	/** For each point, where it lies in the rope: 1 nearest the reader, −1 furthest. On the way there, where it will. */
	depth: Float32Array;
	/** The same, for how far across the rope it lies, −1 to 1. */
	across: Float32Array;
	/** Where the tree stands, and how tall it is painted. */
	foot: Pt;
	tall: number;
	/** The cut end, with its radii: a circle seen at an angle. */
	face: { cx: number; cy: number; rx: number; ry: number };
};

export type Face = {
	group: Group;
	cx: number;
	cy: number;
	rx: number;
	ry: number;
	count: number;
	volume: number;
	share: number;
};

export type RopeModel = {
	orientation: Orientation;
	width: number;
	height: number;
	/** Where the painted wood goes: its sheet's corner, and drawing units to one of its own. */
	slab: { x: number; y: number; scale: number };
	/** Back row first, the order they are painted in. */
	strands: Strand[];
	/** Thickness along any thread, as a share of its thickness in the rope. One value per point. */
	taper: number[];
	/** Points before the rope begins. */
	loose: number;
	faces: [Face, Face];
	totals: { count: number; volume: number };
};

/** Cut ends are seen at an angle: this much of their width shows. */
export const FACE_SQUASH = 0.56;
/** A thread starts at this share of its thickness, and has all of it by the time it joins the rope. */
export const START_TAPER = 0.3;
const FAN = 22; // steps from the crown to the rope
const STEP = 5; // drawing units between points along the rope
const EASE_IN = 80; // drawing units over which the twist gathers pace, so no thread kinks as it joins

// The painted wood's own sheet, as in pipeline/plates/wood.py: on_sheet() and paint().
const SHEET = { left: 40, perMetre: 4, ground: 264, back: 1.44, biggest: 150 };

/**
 * Rope packing. Each group gets a sector of the cross-section in proportion to its volume, and its threads
 * fill that sector evenly, the thickest nearest the middle. As the rope twists the sectors wind round it as
 * stripes, each as wide as its group's share of the wood. `turn` is where the first sector starts. Returns an
 * offset per item, in input order.
 */
export function packSectors(volumes: number[], groups: number[], R: number, turn = -Math.PI / 2): Pt[] {
	const total = volumes.reduce((a, b) => a + b, 0);
	const out: Pt[] = new Array(volumes.length);
	const keys = [...new Set(groups)].sort((a, b) => b - a);
	let theta0 = turn;
	for (const c of keys) {
		const idx = volumes
			.map((v, i) => [v, i] as const)
			.filter(([, i]) => groups[i] === c)
			.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
		const vc = idx.reduce((a, [v]) => a + v, 0);
		const span = (2 * Math.PI * vc) / total;
		let cum = 0;
		idx.forEach(([v, i], k) => {
			const r = R * Math.sqrt((cum + v / 2) / vc);
			const t = theta0 + span * ((k * 0.6180339887498949 + 0.5) % 1);
			out[i] = [r * Math.cos(t), r * Math.sin(t)];
			cum += v;
		});
		theta0 += span;
	}
	return out;
}

/**
 * Lets cut ends shuffle until they fill their face evenly. Their areas add up to the face's, so a little
 * overlap must stay; this shares it out instead of leaving it bunched beside a gap.
 */
export function settle(offsets: Pt[], radii: number[], R: number, rounds = 160): Pt[] {
	const at = offsets.map(([x, y]) => [x, y] as Pt);
	for (let round = 0; round < rounds; round++) {
		for (let i = 0; i < at.length; i++)
			for (let j = i + 1; j < at.length; j++) {
				const [dx, dy] = [at[j][0] - at[i][0], at[j][1] - at[i][1]];
				const d = Math.hypot(dx, dy) || 1e-6;
				const push = (radii[i] + radii[j]) * 0.97 - d;
				if (push <= 0) continue;
				const [a, b] = [radii[i] ** 2, radii[j] ** 2]; // the bigger one gives way less
				const k = (push * 0.5) / d / (a + b);
				at[i][0] -= dx * k * b;
				at[i][1] -= dy * k * b;
				at[j][0] += dx * k * a;
				at[j][1] += dy * k * a;
			}
		for (let i = 0; i < at.length; i++) {
			const [far, most] = [Math.hypot(...at[i]), R - radii[i] * 0.96];
			if (far > most) at[i] = [(at[i][0] * most) / far, (at[i][1] * most) / far];
		}
	}
	return at;
}

/** Radius of a thread in a rope of radius R: its share of the area is its share of the volume. */
export const threadRadius = (volume: number, total: number, R: number): number => R * Math.sqrt(volume / total);

/** Share of the total held by the n largest, and by the n smallest. */
export function extremeShares(volumes: number[], nTop: number, nBottom: number) {
	const sorted = [...volumes].sort((a, b) => b - a);
	const total = sorted.reduce((a, b) => a + b, 0);
	const top = sorted.slice(0, nTop).reduce((a, b) => a + b, 0);
	const bottom = sorted.slice(sorted.length - nBottom).reduce((a, b) => a + b, 0);
	return { top: top / total, bottom: bottom / total, total };
}

/** How many of the smallest it takes to match the n largest. */
export function smallestToMatch(volumes: number[], nTop: number): number {
	const sorted = [...volumes].sort((a, b) => b - a);
	const target = sorted.slice(0, nTop).reduce((a, b) => a + b, 0);
	let sum = 0;
	for (let k = 1; k <= sorted.length; k++) {
		sum += sorted[sorted.length - k];
		if (sum >= target) return k;
	}
	return sorted.length;
}

const smooth = (t: number) => {
	const c = Math.min(1, Math.max(0, t));
	return c * c * (3 - 2 * c);
};

type Spec = {
	width: number;
	height: number;
	slab: { x: number; y: number; scale: number };
	/** Flow frame (u along the rope, v across it) to the page. */
	toPage: (u: number, v: number) => Pt;
	gatherU: number;
	centreV: number;
	splitU: number;
	faceU: number;
	faceV: Record<Group, number>;
	R: number;
	pitch: number;
	/** How far a thread climbs before it leans towards the rope, for the smallest tree and the tallest. */
	lift: [number, number];
	/** How far back along the rope it starts to line up. */
	reach: number;
	/** The near edge of a cut face is further along the rope (1) or less far (−1). */
	near: 1 | -1;
};

const SPECS: Record<Orientation, Spec> = {
	wide: {
		width: 1600,
		height: 800,
		slab: { x: 10, y: 478, scale: 1.09 },
		toPage: (u, v) => [u, v],
		gatherU: 812,
		centreV: 338,
		splitU: 1075,
		faceU: 1342,
		faceV: { giants: 188, rest: 524 },
		R: 88,
		pitch: 250,
		lift: [60, 190],
		reach: 250,
		near: 1
	},
	tall: {
		width: 800,
		height: 940,
		slab: { x: 20, y: 588, scale: 1.19 },
		toPage: (u, v) => [v, 940 - u],
		gatherU: 455,
		centreV: 400,
		splitU: 612,
		faceU: 800,
		faceV: { giants: 196, rest: 604 },
		R: 84,
		pitch: 270,
		lift: [30, 90],
		reach: 105,
		near: -1
	}
};

const SLICE = 40; // threads laid out between two pauses

/**
 * Lays out the whole rope, pausing every few threads. In one go it took a slow phone 400 ms, during which nothing on
 * the page could be touched. Trees wider than `threshold` cm are giants, as everywhere else in Act II.
 */
export function* ropeInSlices(trees: TreeIn[], opts: { orientation: Orientation; threshold: number }): Generator<undefined, RopeModel> {
	const sp = SPECS[opts.orientation];
	const live = trees.filter((t) => t.live && t.volume_m3 > 0);
	const total = live.reduce((a, t) => a + t.volume_m3, 0);
	const most = Math.max(...live.map((t) => t.volume_m3));
	const groupOf = (t: TreeIn): Group => (t.dbh_cm > opts.threshold ? 'giants' : 'rest');

	const angle = (u: number) => {
		const d = u - sp.gatherU;
		return ((d < EASE_IN ? (d * d) / (2 * EASE_IN) : d - EASE_IN / 2) / sp.pitch) * 2 * Math.PI;
	};
	// Start the twist so that, by the time the rope parts, the giants are already on their own side of it.
	const giantShare = live.reduce((a, t) => a + (groupOf(t) === 'giants' ? t.volume_m3 : 0), 0) / total;
	const parting = angle(sp.splitU + 0.21 * (sp.faceU - sp.splitU));
	const together = packSectors(
		live.map((t) => t.volume_m3),
		live.map((t) => (groupOf(t) === 'giants' ? 1 : 0)),
		sp.R,
		Math.PI - parting - Math.PI * giantShare
	);
	const halves = {} as Record<Group, { volume: number; count: number; R: number; offset: Map<number, Pt> }>;
	for (const group of ['giants', 'rest'] as const) {
		const idx = live.flatMap((t, i) => (groupOf(t) === group ? [i] : []));
		const volumes = idx.map((i) => live[i].volume_m3);
		const volume = volumes.reduce((a, b) => a + b, 0);
		const R = sp.R * Math.sqrt(volume / total);
		const spread = packSectors(volumes, volumes.map(() => 0), R);
		// Fifty-four big ends leave gaps unless they settle; hundreds of small ones hardly show any.
		const offsets = group === 'giants' ? settle(spread, volumes.map((v) => threadRadius(v, total, sp.R)), R) : spread;
		halves[group] = { volume, count: idx.length, R, offset: new Map(idx.map((i, k) => [i, offsets[k]])) };
		yield;
	}

	const acrossAt = ([dx, dy]: Pt, a: number) => dx * Math.cos(a) - dy * Math.sin(a);
	const depthAt = ([dx, dy]: Pt, a: number) => dx * Math.sin(a) + dy * Math.cos(a);
	const steps = Math.round((sp.faceU - sp.gatherU) / STEP);
	const n = 1 + FAN + steps;
	const taper = Array.from({ length: n }, (_, k) => (k >= FAN ? 1 : START_TAPER + (1 - START_TAPER) * smooth(k / FAN)));

	const lay = (t: TreeIn, i: number): Strand => {
		const group = groupOf(t);
		const half = halves[group];
		const [one, own] = [together[i], half.offset.get(i)!];
		const r = threadRadius(t.volume_m3, total, sp.R);
		const size = Math.sqrt(t.volume_m3 / most);
		const tall = SHEET.biggest * size * sp.slab.scale;
		// Trees at the very edge are painted just inside it.
		const x = Math.min(139.6, Math.max(0.4, t.x));
		const foot: Pt = [
			sp.slab.x + sp.slab.scale * (SHEET.left + SHEET.perMetre * x),
			sp.slab.y + sp.slab.scale * (SHEET.ground - SHEET.back * t.y)
		];
		const P: Pt = [foot[0], foot[1] - tall * 0.8];
		const C1: Pt = [P[0], P[1] - (sp.lift[0] + (sp.lift[1] - sp.lift[0]) * size)];
		const v0 = sp.centreV + acrossAt(one, 0);
		const E = sp.toPage(sp.gatherU, v0);
		const C2 = sp.toPage(sp.gatherU - sp.reach, v0);

		const points = new Float32Array(n * 2);
		const depth = new Float32Array(n);
		const across = new Float32Array(n);
		for (let k = 0; k <= FAN; k++) {
			const b = k / FAN;
			const a = 1 - b;
			depth[k] = depthAt(one, 0) / sp.R;
			across[k] = acrossAt(one, 0) / sp.R;
			for (const j of [0, 1] as const)
				points[k * 2 + j] = a * a * a * P[j] + 3 * a * a * b * C1[j] + 3 * a * b * b * C2[j] + b * b * b * E[j];
		}
		for (let k = 1; k <= steps; k++) {
			const u = sp.gatherU + k * STEP;
			const a = angle(u);
			const s = (u - sp.splitU) / (sp.faceU - sp.splitU);
			const parted = smooth(s / 0.42);
			const centre = sp.centreV + (sp.faceV[group] - sp.centreV) * smooth(s);
			const R = sp.R + (half.R - sp.R) * parted;
			const off = (1 - parted) * acrossAt(one, a) + parted * acrossAt(own, a);
			const deep = (1 - parted) * depthAt(one, a) + parted * depthAt(own, a);
			// The cut is seen at an angle, so threads on its near side run on a little and those behind stop short.
			const cut = sp.near * FACE_SQUASH * deep * smooth(1 - (sp.faceU - u) / 70);
			const at = sp.toPage(u + cut, centre + off);
			points[(FAN + k) * 2] = at[0];
			points[(FAN + k) * 2 + 1] = at[1];
			across[FAN + k] = off / R;
			depth[FAN + k] = deep / R;
		}
		const end = angle(sp.faceU);
		const [cx, cy] = sp.toPage(sp.faceU + sp.near * FACE_SQUASH * depthAt(own, end), sp.faceV[group] + acrossAt(own, end));
		const [rx, ry] = opts.orientation === 'wide' ? [r * FACE_SQUASH, r] : [r, r * FACE_SQUASH];
		return {
			id: t.tree_id,
			dbh: t.dbh_cm,
			volume: t.volume_m3,
			share: t.volume_m3 / total,
			group,
			width: 2 * r,
			points,
			depth,
			across,
			foot,
			tall,
			face: { cx, cy, rx, ry }
		};
	};
	const strands: Strand[] = [];
	for (const [i, t] of live.entries()) {
		strands.push(lay(t, i));
		if (i % SLICE === SLICE - 1) yield;
	}
	strands.sort((a, b) => a.foot[1] - b.foot[1] || (a.id < b.id ? -1 : 1));

	const face = (group: Group): Face => {
		const { R, count, volume } = halves[group];
		const [cx, cy] = sp.toPage(sp.faceU, sp.faceV[group]);
		const [rx, ry] = opts.orientation === 'wide' ? [R * FACE_SQUASH, R] : [R, R * FACE_SQUASH];
		return { group, cx, cy, rx, ry, count, volume, share: volume / total };
	};
	return {
		orientation: opts.orientation,
		width: sp.width,
		height: sp.height,
		slab: sp.slab,
		strands,
		taper,
		loose: FAN,
		faces: [face('giants'), face('rest')],
		totals: { count: live.length, volume: total }
	};
}

/** The whole rope at once, for the painter and the tests. */
export function buildRope(trees: TreeIn[], opts: { orientation: Orientation; threshold: number }): RopeModel {
	const work = ropeInSlices(trees, opts);
	for (;;) {
		const { done, value } = work.next();
		if (done) return value;
	}
}

/**
 * The thread nearest a point, if one is within `reach`. Thick threads can be touched anywhere across them,
 * and one on the far side of the rope loses to one in front of it.
 */
export function threadAt(model: RopeModel, [x, y]: Pt, reach: number): Strand | null {
	let best = reach;
	let found: Strand | null = null;
	for (const s of model.strands) {
		const p = s.points;
		for (let k = 0; k + 1 < s.depth.length; k++) {
			const [x0, y0, x1, y1] = [p[k * 2], p[k * 2 + 1], p[k * 2 + 2], p[k * 2 + 3]];
			// A quick look at the box round the step, before any square roots.
			const w = (s.width * model.taper[k]) / 2;
			if (x < Math.min(x0, x1) - reach - w || x > Math.max(x0, x1) + reach + w) continue;
			if (y < Math.min(y0, y1) - reach - w || y > Math.max(y0, y1) + reach + w) continue;
			const [dx, dy] = [x1 - x0, y1 - y0];
			const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
			const d = Math.max(0, Math.hypot(x - x0 - t * dx, y - y0 - t * dy) - w) + (k > model.loose ? (1 - s.depth[k]) * reach * 0.5 : 0);
			if (d < best) {
				best = d;
				found = s;
			}
		}
	}
	return found;
}
