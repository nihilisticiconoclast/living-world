import type { HugRecords } from './hug';

export type Standing = {
	tree: number;
	x: number;
	y: number;
	h: number;
	w: number;
	step: number;
};

export type Leaning = {
	foot: [x: number, y: number];
	crown: [x: number, y: number];
	rx: number;
	ry: number;
};

export type GroupFigures = {
	trees: number;
	median_height_m: number;
	median_crown_width_m: number;
	wider_than_tall: number;
};

export type ScenarioFigures = {
	dry: GroupFigures;
	elsewhere: GroupFigures;
	elsewhere_wider_crown_pct: number;
	elsewhere_taller_pct: number;
};

export type Figures = {
	all: ScenarioFigures;
	without_spain: ScenarioFigures;
};

type Packed = Standing & { order: number };
type Candidate = { x: number; y: number; value: number };

const HEIGHT = 0;
const CROWN = 1;
const STEP = 2;
const COUNTRY = 5;
const CELL_SIZE = 32;
const ATTEMPTS = 128;
const RETRY_ATTEMPTS = 1024;

export function pick(from: number, to: number, n: number): number[] {
	if (n <= 0) return [];
	if (n === 1) return [from];
	return Array.from({ length: n }, (_, i) => Math.round(from + (i * (to - 1 - from)) / (n - 1)));
}

function seeded(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function plant(records: HugRecords, chosen: number[], width: number, depth: number, seed: number): Standing[] {
	if (chosen.length === 0) return [];
	if (!(width > 0 && depth > 0)) throw new Error('plant: plot dimensions must be positive');
	const items: Packed[] = chosen.map((tree, order) => {
		const row = records.trees[tree];
		if (!row) throw new Error(`plant: unknown tree row ${tree}`);
		return { tree, order, x: 0, y: 0, h: row[HEIGHT] / 10, w: row[CROWN] / 10, step: row[STEP] };
	});
	const ordered = [...items].sort((a, b) => b.w - a.w || a.tree - b.tree || a.order - b.order);
	const maxWidth = items.reduce((largest, tree) => Math.max(largest, tree.w), 0);
	const random = seeded(seed);
	const cells = new Map<string, Packed[]>();
	const result: Standing[] = new Array(chosen.length);
	const key = (x: number, y: number) => `${x},${y}`;

	const nearby = (x: number, y: number, radius: number): Packed[] => {
		const found: Packed[] = [];
		const minX = Math.floor((x - radius) / CELL_SIZE);
		const maxX = Math.floor((x + radius) / CELL_SIZE);
		const minY = Math.floor((y - radius) / CELL_SIZE);
		const maxY = Math.floor((y + radius) / CELL_SIZE);
		for (let cx = minX; cx <= maxX; cx++) {
			for (let cy = minY; cy <= maxY; cy++) {
				const cell = cells.get(key(cx, cy));
				if (cell) found.push(...cell);
			}
		}
		return found;
	};

	const insert = (tree: Packed) => {
		const cellKey = key(Math.floor(tree.x / CELL_SIZE), Math.floor(tree.y / CELL_SIZE));
		const cell = cells.get(cellKey);
		if (cell) cell.push(tree);
		else cells.set(cellKey, [tree]);
	};

	for (let rank = 0; rank < ordered.length; rank++) {
		const tree = ordered[rank];
		const quarter = rank % 4;
		const column = quarter % 2;
		const row = Math.floor(quarter / 2);
		const left = (column * width) / 2;
		const right = left + width / 2;
		const front = (row * depth) / 2;
		const back = front + depth / 2;
		const margin = 0.35 * tree.w;
		const minX = left + (column === 0 ? margin : 0);
		const maxX = right - (column === 1 ? margin : 0);
		const minY = front + (row === 0 ? margin : 0);
		const maxY = back - (row === 1 ? margin : 0);
		if (minX > maxX || minY > maxY) throw new Error(`plant: tree ${tree.tree} does not fit its quarter`);
		const radius = (0.85 * (tree.w + maxWidth)) / 2;

		const evaluate = (x: number, y: number): Candidate & { valid: boolean } => {
			let score = Number.POSITIVE_INFINITY;
			let nearest = Number.POSITIVE_INFINITY;
			let valid = true;
			for (const other of nearby(x, y, radius)) {
				const distance = Math.hypot(x - other.x, y - other.y);
				const required = (0.85 * (tree.w + other.w)) / 2;
				const ratio = distance / required;
				score = Math.min(score, ratio);
				nearest = Math.min(nearest, distance);
				if (ratio < 1 + 1e-9) valid = false;
			}
			if (!Number.isFinite(score)) {
				score = 1000;
				nearest = radius;
			}
			return { x, y, value: score * 1000 + nearest, valid };
		};

		const best: Candidate[] = [];
		const consider = (candidate: Candidate & { valid: boolean }) => {
			if (candidate.valid && (best.length === 0 || candidate.value > best[0].value)) best[0] = candidate;
		};
		for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
			const x = minX + random() * (maxX - minX);
			const y = minY + random() * (maxY - minY);
			consider(evaluate(x, y));
		}
		for (let attempt = 0; attempt < RETRY_ATTEMPTS && best.length === 0; attempt++) {
			consider(evaluate(minX + random() * (maxX - minX), minY + random() * (maxY - minY)));
		}
		const selected = best[0];
		if (!selected) throw new Error(`plant: could not place tree ${tree.tree} without breaking spacing`);
		const standing: Standing = { tree: tree.tree, x: selected.x, y: selected.y, h: tree.h, w: tree.w, step: tree.step };
		result[tree.order] = standing;
		insert({ ...standing, order: tree.order });
	}
	return result;
}

export function lean(tree: Standing, tilt: number): Leaning {
	const radius = tree.w / 2;
	if (tilt === 90) return { foot: [tree.x, tree.y], crown: [tree.x, tree.y], rx: radius, ry: radius };
	const angle = (tilt * Math.PI) / 180;
	const s = Math.sin(angle);
	const c = Math.cos(angle);
	const depth = Math.min(0.62 * tree.h, 0.95 * tree.w);
	const footY = tree.y * s;
	return {
		foot: [tree.x, footY],
		crown: [tree.x, footY + (tree.h - depth / 2) * c],
		rx: radius,
		ry: Math.hypot(radius * s, (depth / 2) * c)
	};
}

function median(values: number[]): number {
	if (values.length === 0) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function round2(value: number): number {
	return Math.round((value + Number.EPSILON) * 100) / 100;
}

function groupFigures(records: HugRecords, indices: number[]): GroupFigures {
	const heights = indices.map((index) => records.trees[index][HEIGHT] / 10);
	const widths = indices.map((index) => records.trees[index][CROWN] / 10);
	return {
		trees: indices.length,
		median_height_m: round2(median(heights)),
		median_crown_width_m: round2(median(widths)),
		wider_than_tall: indices.filter((index) => records.trees[index][CROWN] > records.trees[index][HEIGHT]).length
	};
}

function scenarioFigures(records: HugRecords, dry: number[], elsewhere: number[]): ScenarioFigures {
	let wider = 0;
	let taller = 0;
	for (const dryIndex of dry) {
		const dryRow = records.trees[dryIndex];
		for (const elsewhereIndex of elsewhere) {
			const elsewhereRow = records.trees[elsewhereIndex];
			wider += elsewhereRow[CROWN] > dryRow[CROWN] ? 1 : elsewhereRow[CROWN] === dryRow[CROWN] ? 0.5 : 0;
			taller += elsewhereRow[HEIGHT] > dryRow[HEIGHT] ? 1 : elsewhereRow[HEIGHT] === dryRow[HEIGHT] ? 0.5 : 0;
		}
	}
	const pairs = dry.length * elsewhere.length;
	return {
		dry: groupFigures(records, dry),
		elsewhere: groupFigures(records, elsewhere),
		elsewhere_wider_crown_pct: pairs === 0 ? 0 : round2((wider * 100) / pairs),
		elsewhere_taller_pct: pairs === 0 ? 0 : round2((taller * 100) / pairs)
	};
}

export function figures(records: HugRecords, dryTrees: number): Figures {
	const dry = Array.from({ length: dryTrees }, (_, index) => index);
	const elsewhere = Array.from({ length: records.trees.length - dryTrees }, (_, index) => dryTrees + index);
	const spain = records.countries.indexOf('Spain');
	const without = (indices: number[]) => indices.filter((index) => records.trees[index][COUNTRY] !== spain);
	return {
		all: scenarioFigures(records, dry, elsewhere),
		without_spain: scenarioFigures(records, without(dry), without(elsewhere))
	};
}
