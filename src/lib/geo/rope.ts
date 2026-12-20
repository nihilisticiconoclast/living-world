/**
 * P2-15: geometry for "One rope, two halves", the Act II coda.
 *
 * Every live tree in the Wytham Woods plot becomes one strand. Strands rise from the trees'
 * real positions, twist into one rope, split into two ropes (giants, everything else) and end
 * in two cut faces. A tree's share of a rope's cross-section is proportional to its woody
 * volume: dot area ∝ volume, strand width = dot diameter, face area = Σ volume of its trees.
 *
 * Pure functions only; the component draws what this returns. Grain: one strand = one live tree.
 */

export type TreeIn = {
	tree_id: string;
	x: number;
	y: number;
	dbh_cm: number;
	volume_m3: number;
	live: boolean;
};

export type Orientation = 'landscape' | 'portrait';
export type Group = 'giants' | 'rest';
type Pt = [number, number];

export type Strand = {
	id: string;
	dbh: number;
	volume: number;
	group: Group;
	/** Diameter class 1–4 (4 = giant): picks the colour token. */
	cls: 1 | 2 | 3 | 4;
	/** Stroke width in viewBox units: STRAND_FILL × the tree's dot diameter in the cross-section. */
	width: number;
	/** SVG path from the tree to its cut face. */
	d: string;
	/** Flattened polyline [x0, y0, x1, y1, …] along the strand (cubic Bézier + rope points). */
	points: Float32Array;
	/** Cumulative arc length at each vertex in `points`, from 0 to total length. */
	cumLen: Float32Array;
	/** Tree position on the drawn plot. */
	plot: Pt;
	/** Dot on the cut face, with its radii (ellipse: the face is seen at an angle). */
	face: { cx: number; cy: number; rx: number; ry: number };
	/** Draw-in stagger, 0–1. */
	delay: number;
};

export type Face = {
	group: Group;
	cx: number;
	cy: number;
	rx: number;
	ry: number;
	count: number;
	volume: number;
	/** Share of live woody volume, 0–1. */
	share: number;
};

export type RopeModel = {
	orientation: Orientation;
	width: number;
	height: number;
	strands: Strand[];
	faces: [Face, Face];
	plotOutline: string;
	plotGrid: string;
	/** Where labels can be anchored (viewBox units). */
	anchors: {
		plot: Pt;
		gather: Pt;
		split: Pt;
	};
	totals: { count: number; volume: number };
};

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Face ellipse squash along the flow: the cut end is seen at an angle. */
export const FACE_SQUASH = 0.5;
/** Thinnest strand drawn, in viewBox units, so the smallest stems stay visible. */
export const MIN_STROKE = 0.45;
/**
 * Strands are drawn at this fraction of their dot diameter, so the rope keeps visible gaps and
 * reads as many strands rather than one solid bar. Widths stay proportional to √volume.
 */
export const STRAND_FILL = 0.5;
const TWIST_PITCH = 125;
const STEP = 9;

/**
 * Sunflower packing of a cross-section: items sorted by volume (largest at the centre), each at
 * the radius that encloses the cumulative area before it plus half its own. Returns an offset per
 * item, keyed in input order. Disc area = π R², and item area share = volume share.
 */
export function packCrossSection(volumes: number[], R: number): Pt[] {
	const total = volumes.reduce((a, b) => a + b, 0);
	const order = volumes.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
	const out: Pt[] = new Array(volumes.length);
	let cum = 0;
	order.forEach(([v, i], k) => {
		const r = R * Math.sqrt((cum + v / 2) / total);
		const t = k * GOLDEN_ANGLE;
		out[i] = [r * Math.cos(t), r * Math.sin(t)];
		cum += v;
	});
	return out;
}

/**
 * Rope packing: each colour class gets an angular sector of the cross-section in proportion to
 * its volume, and its items fill that sector evenly by area. As the rope twists, the sectors wind
 * round it as stripes, each stripe as wide as its class's share of the wood.
 */
export function packSectors(volumes: number[], classes: number[], R: number): Pt[] {
	const total = volumes.reduce((a, b) => a + b, 0);
	const out: Pt[] = new Array(volumes.length);
	const keys = [...new Set(classes)].sort((a, b) => b - a);
	let theta0 = -Math.PI / 2;
	for (const c of keys) {
		const idx = volumes
			.map((v, i) => [v, i] as const)
			.filter(([, i]) => classes[i] === c)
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

/** Radius of an item's dot given the disc it lives in: area share = volume share. */
export function dotRadius(volume: number, total: number, R: number): number {
	return R * Math.sqrt(volume / total);
}

/** Share of total volume held by the n largest and by the n smallest. */
export function extremeShares(volumes: number[], nTop: number, nBottom: number) {
	const sorted = [...volumes].sort((a, b) => b - a);
	const total = sorted.reduce((a, b) => a + b, 0);
	const top = sorted.slice(0, nTop).reduce((a, b) => a + b, 0);
	const bottom = sorted.slice(sorted.length - nBottom).reduce((a, b) => a + b, 0);
	return { top: top / total, bottom: bottom / total, total };
}

const smooth = (t: number) => {
	const c = Math.min(1, Math.max(0, t));
	return c * c * (3 - 2 * c);
};
const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

type Spec = {
	width: number;
	height: number;
	plotW: number;
	plotH: number;
	project: (x: number, y: number) => Pt;
	/** Flow frame (u along the rope, v across) to screen. */
	toScreen: (u: number, v: number) => Pt;
	gatherU: number;
	centreV: number;
	splitU: number;
	faceU: number;
	faceV: { giants: number; rest: number };
	R: number;
	/** First control point for a tree's strand (screen), given its screen point and volume. */
	lift: (p: Pt, volume: number) => Pt;
	/** Second control point offset back along the flow from the rope entry. */
	reach: number;
};

function spec(orientation: Orientation, plotW: number, plotH: number): Spec {
	if (orientation === 'landscape') {
		const s = 420 / plotW;
		return {
			width: 1600,
			height: 900,
			plotW,
			plotH,
			// Oblique plan: x to the right, y back and to the right, foreshortened.
			project: (x, y) => [70 + s * x + (95 / plotH) * y, 830 - (230 / plotH) * y],
			toScreen: (u, v) => [u, v],
			gatherU: 760,
			centreV: 320,
			splitU: 1030,
			faceU: 1330,
			faceV: { giants: 165, rest: 485 },
			R: 72,
			// Strands rise like trunks, taller for bigger trees, then sweep into the rope.
			lift: ([x, y], vol) => [x, y - (150 + 38 * Math.sqrt(vol))],
			reach: 230
		};
	}
	const s = 560 / plotW;
	return {
		width: 800,
		height: 1450,
		plotW,
		plotH,
		project: (x, y) => [120 + s * x, 80 + (plotH - y) * (270 / plotH)],
		toScreen: (u, v) => [v, u],
		gatherU: 600,
		centreV: 400,
		splitU: 790,
		faceU: 1180,
		faceV: { giants: 215, rest: 585 },
		R: 64,
		lift: ([x, y], vol) => [x, y + 120 + 25 * Math.sqrt(vol)],
		reach: 170
	};
}

export function diameterClass(dbh: number, threshold: number): 1 | 2 | 3 | 4 {
	if (dbh > threshold) return 4;
	if (dbh >= 35) return 3;
	if (dbh >= 20) return 2;
	return 1;
}

/**
 * Build the whole plate. `threshold` is the large-tree diameter (cm) from claims.csv; trees
 * strictly wider than it are giants, as in Act II's legend.
 */
export function buildRope(
	trees: TreeIn[],
	opts: { orientation: Orientation; threshold: number; plotW: number; plotH: number }
): RopeModel {
	const sp = spec(opts.orientation, opts.plotW, opts.plotH);
	const live = trees.filter((t) => t.live && t.volume_m3 > 0);
	const total = live.reduce((a, t) => a + t.volume_m3, 0);
	const groupOf = (t: TreeIn): Group => (t.dbh_cm > opts.threshold ? 'giants' : 'rest');

	const allOff = packSectors(
		live.map((t) => t.volume_m3),
		live.map((t) => diameterClass(t.dbh_cm, opts.threshold)),
		sp.R
	);
	const groups: Record<Group, { idx: number[]; volume: number; R: number; off: Map<number, Pt> }> =
		{
			giants: { idx: [], volume: 0, R: 0, off: new Map() },
			rest: { idx: [], volume: 0, R: 0, off: new Map() }
		};
	live.forEach((t, i) => {
		const g = groups[groupOf(t)];
		g.idx.push(i);
		g.volume += t.volume_m3;
	});
	for (const g of Object.values(groups)) {
		g.R = sp.R * Math.sqrt(g.volume / total);
		const offs = packSectors(
			g.idx.map((i) => live[i].volume_m3),
			g.idx.map((i) => diameterClass(live[i].dbh_cm, opts.threshold)),
			g.R
		);
		g.idx.forEach((i, k) => g.off.set(i, offs[k]));
	}

	const alpha = (u: number) => ((u - sp.gatherU) / TWIST_PITCH) * 2 * Math.PI;
	// Projected across-rope position and depth of an offset at twist angle a.
	const across = ([dx, dy]: Pt, a: number) => dx * Math.cos(a) - dy * Math.sin(a);
	const depth = ([dx, dy]: Pt, a: number) => dx * Math.sin(a) + dy * Math.cos(a);

	const gatherScreen = sp.toScreen(sp.gatherU, sp.centreV);
	const dists = live.map((t) => {
		const [px, py] = sp.project(t.x, t.y);
		return Math.hypot(px - gatherScreen[0], py - gatherScreen[1]);
	});
	const dMin = Math.min(...dists);
	const dMax = Math.max(...dists);

	const strands: Strand[] = live.map((t, i) => {
		const group = groupOf(t);
		const g = groups[group];
		const offAll = allOff[i];
		const offG = g.off.get(i)!;
		const r = dotRadius(t.volume_m3, total, sp.R);
		const P = sp.project(t.x, t.y);
		const C1 = sp.lift(P, t.volume_m3);
		const entryV = sp.centreV + across(offAll, 0);
		const E = sp.toScreen(sp.gatherU, entryV);
		const C2 = sp.toScreen(sp.gatherU - sp.reach, entryV);
		const BEZIER_STEPS = 16;
		const ropeSteps = Math.floor((sp.faceU - sp.gatherU + 1e-9) / STEP);
		const nPts = 1 + BEZIER_STEPS + ropeSteps;
		const points = new Float32Array(nPts * 2);
		const cumLen = new Float32Array(nPts);
		points[0] = P[0];
		points[1] = P[1];
		let idx = 1;
		for (let k = 1; k <= BEZIER_STEPS; k++) {
			const tt = k / BEZIER_STEPS;
			const uu = 1 - tt;
			const uu2 = uu * uu;
			const tt2 = tt * tt;
			points[idx * 2] =
				uu2 * uu * P[0] + 3 * uu2 * tt * C1[0] + 3 * uu * tt2 * C2[0] + tt2 * tt * E[0];
			points[idx * 2 + 1] =
				uu2 * uu * P[1] + 3 * uu2 * tt * C1[1] + 3 * uu * tt2 * C2[1] + tt2 * tt * E[1];
			idx++;
		}
		const pts: string[] = new Array(ropeSteps);
		for (let k = 0; k < ropeSteps; k++) {
			const u = sp.gatherU + (k + 1) * STEP;
			const a = alpha(u);
			let v: number;
			if (u <= sp.splitU) {
				v = sp.centreV + across(offAll, a);
			} else {
				const s = (u - sp.splitU) / (sp.faceU - sp.splitU);
				const b = smooth(s / 0.4);
				const centre = sp.centreV + (sp.faceV[group] - sp.centreV) * smooth(s);
				v = centre + (1 - b) * across(offAll, a) + b * across(offG, a);
			}
			const [x, y] = sp.toScreen(u, v);
			pts[k] = `${f1(x)} ${f1(y)}`;
			points[idx * 2] = x;
			points[idx * 2 + 1] = y;
			idx++;
		}
		cumLen[0] = 0;
		for (let k = 1; k < nPts; k++) {
			const dx = points[k * 2] - points[(k - 1) * 2];
			const dy = points[k * 2 + 1] - points[(k - 1) * 2 + 1];
			cumLen[k] = cumLen[k - 1] + Math.sqrt(dx * dx + dy * dy);
		}
		const aEnd = alpha(sp.faceU);
		const faceCentre = sp.faceV[group];
		const [fcx, fcy] = sp.toScreen(
			sp.faceU + FACE_SQUASH * depth(offG, aEnd),
			faceCentre + across(offG, aEnd)
		);
		const d =
			`M${f1(P[0])} ${f1(P[1])}C${f1(C1[0])} ${f1(C1[1])} ${f1(C2[0])} ${f1(C2[1])} ${f1(E[0])} ${f1(E[1])}` +
			`L${pts.join(' ')}`;
		const [rx, ry] =
			opts.orientation === 'landscape' ? [r * FACE_SQUASH, r] : [r, r * FACE_SQUASH];
		return {
			id: t.tree_id,
			dbh: t.dbh_cm,
			volume: t.volume_m3,
			group,
			cls: diameterClass(t.dbh_cm, opts.threshold),
			width: Math.max(MIN_STROKE, STRAND_FILL * 2 * r),
			d,
			points,
			cumLen,
			plot: P,
			face: { cx: fcx, cy: fcy, rx, ry },
			delay: dMax > dMin ? (dists[i] - dMin) / (dMax - dMin) : 0
		};
	});
	// Draw small strands first so the giants sit on top.
	strands.sort((a, b) => a.volume - b.volume || (a.id < b.id ? -1 : 1));

	const face = (group: Group): Face => {
		const g = groups[group];
		const [cx, cy] = sp.toScreen(sp.faceU, sp.faceV[group]);
		const [rx, ry] =
			opts.orientation === 'landscape' ? [g.R * FACE_SQUASH, g.R] : [g.R, g.R * FACE_SQUASH];
		return { group, cx, cy, rx, ry, count: g.idx.length, volume: g.volume, share: g.volume / total };
	};

	const corners: Pt[] = [
		sp.project(0, 0),
		sp.project(sp.plotW, 0),
		sp.project(sp.plotW, sp.plotH),
		sp.project(0, sp.plotH)
	];
	const outline = `M${corners.map((c) => `${f1(c[0])} ${f1(c[1])}`).join('L')}Z`;
	const grid: string[] = [];
	for (let x = 10; x < sp.plotW; x += 10) {
		const [a, b] = [sp.project(x, 0), sp.project(x, sp.plotH)];
		grid.push(`M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}`);
	}
	for (let y = 10; y < sp.plotH; y += 10) {
		const [a, b] = [sp.project(0, y), sp.project(sp.plotW, y)];
		grid.push(`M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}`);
	}

	return {
		orientation: opts.orientation,
		width: sp.width,
		height: sp.height,
		strands,
		faces: [face('giants'), face('rest')],
		plotOutline: outline,
		plotGrid: grid.join(''),
		anchors: {
			plot: sp.project(sp.plotW / 2, opts.orientation === 'landscape' ? 0 : sp.plotH),
			gather: gatherScreen,
			split: sp.toScreen(sp.splitU, sp.centreV)
		},
		totals: { count: live.length, volume: total }
	};
}
