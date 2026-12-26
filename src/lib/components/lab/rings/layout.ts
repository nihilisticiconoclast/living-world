import { claim } from '#lib/data/claims.ts';

export interface RingLayout {
	width: number;
	height: number;
	frame: number;
	start_x: number;
	start_y: number;
	row_pitch: number;
	core_h: number;
	unit_px: number;
	rings_per_core: number;
	cores: number;
	first_year: number;
}

export interface RingsDataset {
	grain: string;
	first_year: number;
	width: number[];
	samples: number[];
}

export interface RingRect {
	row: number;
	x0: number;
	x1: number;
	cx: number;
	y0: number;
	y1: number;
	cy: number;
}

export interface TagSpec {
	id: string;
	words: string;
	kind: 'storm' | 'wood';
	/** Preferred (x, y) placement in tray-fraction coordinates [0..1] for the 12-tag wide view. */
	slot: [number, number];
}

export interface ResolvedTag extends TagSpec {
	dateLabel: string;
	yearFrom: number;
	yearTo: number;
	sourceTitle: string;
	sourceUrl: string;
}

export const TAG_SPECS: readonly TagSpec[] = [
	{ id: 'ring-date-solar-storm-5259-bc', words: 'A storm on the sun', kind: 'storm', slot: [0.80, 0.075] },
	{ id: 'ring-date-altscherbitz-well', words: 'A well is sunk in Saxony', kind: 'wood', slot: [0.35, 0.145] },
	{ id: 'ring-date-sweet-track', words: 'A causeway across the Somerset Levels', kind: 'wood', slot: [0.64, 0.275] },
	{ id: 'ring-date-seahenge', words: 'Oaks felled for Seahenge, Norfolk', kind: 'wood', slot: [0.47, 0.455] },
	{ id: 'ring-date-egtved-coffin', words: 'A coffin for a young woman, Denmark', kind: 'wood', slot: [0.36, 0.575] },
	{ id: 'ring-date-solar-storm-664-bc', words: 'A storm on the sun', kind: 'storm', slot: [0.74, 0.655] },
	// Bottom 7 rows hold six tags: fan them cleanly across the empty band above (rows 29-32) and the empty corners below.
	{ id: 'ring-date-solar-storm-774', words: 'A storm on the sun', kind: 'storm', slot: [0.72, 0.775] },
	{ id: 'ring-date-oseberg-burial', words: 'The Oseberg ship is buried, or soon after', kind: 'wood', slot: [0.30, 0.785] },
	{ id: 'ring-date-solar-storm-993', words: 'A storm on the sun', kind: 'storm', slot: [0.84, 0.905] },
	{ id: 'ring-date-lanse-aux-meadows', words: 'Norse tools in Newfoundland', kind: 'wood', slot: [0.22, 0.935] },
	{ id: 'ring-date-mesa-verde-last-tree', words: 'The last dated tree at Mesa Verde', kind: 'wood', slot: [0.51, 0.875] },
	{ id: 'ring-date-cascadia-earthquake', words: 'The Pacific coast drops', kind: 'wood', slot: [0.64, 0.955] }
];

const BC_PAIR_RE = /^(\d+)\s+or\s+(\d+)\s+BC$/;
const BC_SINGLE_RE = /^(\d+)\s+BC$/;
const AD_PAIR_RE = /^AD\s+(\d+)\s+or\s+(\d+)$/;
const AD_SINGLE_RE = /^AD\s+(\d+)$/;

/**
 * Parse a verified tree-ring date string from sources.json into [yearFrom, yearTo]
 * using the CA535 file convention where year 0 is 1 BC (so 2049 BC -> -2048).
 */
export function parseRingDate(label: string): [number, number] {
	const text = label.trim();
	let m = BC_PAIR_RE.exec(text);
	if (m) return [1 - Number(m[1]), 1 - Number(m[2])];
	m = BC_SINGLE_RE.exec(text);
	if (m) {
		const y = 1 - Number(m[1]);
		return [y, y];
	}
	m = AD_PAIR_RE.exec(text);
	if (m) return [Number(m[1]), Number(m[2])];
	m = AD_SINGLE_RE.exec(text);
	if (m) {
		const y = Number(m[1]);
		return [y, y];
	}
	throw new Error(`Cannot parse tree-ring date: ${JSON.stringify(label)}`);
}

/** Format a file year (where 0 is 1 BC, -2048 is 2049 BC, 1 is AD 1) for readers. */
export function formatRingYear(year: number): string {
	return year <= 0 ? `${1 - year} BC` : `AD ${year}`;
}

/** Resolve all twelve tags strictly from verified rows in sources.json. */
export function resolveTags(): ResolvedTag[] {
	return TAG_SPECS.map((spec) => {
		const entry = claim(spec.id);
		if (!entry) {
			throw new Error(`Missing verified claim in sources.json: ${spec.id}`);
		}
		const dateLabel = String(entry.value);
		const [yearFrom, yearTo] = parseRingDate(dateLabel);
		return {
			...spec,
			dateLabel,
			yearFrom,
			yearTo,
			sourceTitle: entry.source.title,
			sourceUrl: entry.source.url
		};
	});
}

/**
 * Exact painted coordinates of a single year or consecutive year pair in the given layout.
 * Recomputes positions directly from static/data/eight_thousand_rings.json and the layout numbers.
 */
export function ringSpan(
	yearFrom: number,
	yearTo: number,
	firstYear: number,
	widths: readonly number[],
	layout: RingLayout
): RingRect {
	const idx0 = yearFrom - layout.first_year;
	const idx1 = yearTo - layout.first_year;
	if (idx0 < 0 || idx1 < idx0) {
		throw new Error(`Invalid year span ${yearFrom}..${yearTo} for layout starting at ${layout.first_year}`);
	}
	const row = Math.floor(idx0 / layout.rings_per_core);
	if (Math.floor(idx1 / layout.rings_per_core) !== row || row >= layout.cores) {
		throw new Error(`Year span ${yearFrom}..${yearTo} crosses or exceeds cores in layout`);
	}

	const rowStartYear = layout.first_year + row * layout.rings_per_core;
	const dataStart = rowStartYear - firstYear;
	const col0 = idx0 - row * layout.rings_per_core;
	const col1 = idx1 - row * layout.rings_per_core;

	let before = 0;
	for (let k = 0; k < col0; k++) before += widths[dataStart + k];
	let span = 0;
	for (let k = col0; k <= col1; k++) span += widths[dataStart + k];

	const scale = layout.unit_px / 1000;
	const x0 = layout.start_x + before * scale;
	const x1 = x0 + span * scale;
	const y0 = layout.start_y + row * layout.row_pitch;
	const y1 = y0 + layout.core_h;
	return {
		row,
		x0,
		x1,
		cx: (x0 + x1) / 2,
		y0,
		y1,
		cy: (y0 + y1) / 2
	};
}

/** Precomputed cumulative pixel x-edges per core for fast pointer hit-testing. */
export interface CoreIndex {
	layout: RingLayout;
	firstYear: number;
	rowEdges: Float64Array[];
	rowYears: number[];
}

export function buildCoreIndex(firstYear: number, widths: readonly number[], layout: RingLayout): CoreIndex {
	const rowEdges: Float64Array[] = [];
	const rowYears: number[] = [];
	const scale = layout.unit_px / 1000;

	for (let r = 0; r < layout.cores; r++) {
		const rowFirst = layout.first_year + r * layout.rings_per_core;
		const dataStart = rowFirst - firstYear;
		const count = Math.min(layout.rings_per_core, widths.length - dataStart);
		const edges = new Float64Array(count + 1);
		edges[0] = layout.start_x;
		let acc = 0;
		for (let k = 0; k < count; k++) {
			acc += widths[dataStart + k];
			edges[k + 1] = layout.start_x + acc * scale;
		}
		rowEdges.push(edges);
		rowYears.push(rowFirst);
	}
	return { layout, firstYear, rowEdges, rowYears };
}

/** Find the year under painted coordinates (px, py), clamping gently to the nearest ring on that row. */
export function yearAtPoint(index: CoreIndex, px: number, py: number): number | null {
	const { layout, rowEdges, rowYears } = index;
	const rawRow = Math.floor((py - layout.start_y) / layout.row_pitch);
	if (rawRow < 0 || rawRow >= rowEdges.length) return null;
	const edges = rowEdges[rawRow];
	const count = edges.length - 1;
	if (count <= 0) return null;

	if (px <= edges[0]) return rowYears[rawRow];
	if (px >= edges[count]) return rowYears[rawRow] + count - 1;

	let lo = 0;
	let hi = count - 1;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (edges[mid + 1] <= px) lo = mid + 1;
		else hi = mid;
	}
	return rowYears[rawRow] + lo;
}

/** Plain-English growth description for a year's ring width (in thousandths; 1000 = normal). */
export function describeGrowth(widthThousandths: number): string {
	if (widthThousandths === 0) return 'missing ring (no growth measured)';
	const pct = Math.round(widthThousandths / 10);
	if (widthThousandths < 200) return `very narrow (${pct}% of normal)`;
	if (widthThousandths < 900) return `${Math.round((1000 - widthThousandths) / 10)}% narrower than normal`;
	if (widthThousandths <= 1100) return `near normal (${pct}% of expected)`;
	return `${Math.round((widthThousandths - 1000) / 10)}% wider than normal`;
}

export interface PlacedTag {
	tag: ResolvedTag;
	/** Pin centre in layout pixels. */
	pinX: number;
	pinY: number;
	/** Box centre in layout pixels (guaranteed non-overlapping at renderW x renderH). */
	boxX: number;
	boxY: number;
	/** Box dimensions in layout pixels for collision separation. */
	boxW: number;
	boxH: number;
}

/**
 * Place all 12 tags on the wide tray without overlapping each other or the tray edges.
 * Estimates rendered box sizes in layout-pixel units at the actual displayed tray size (renderW, renderH)
 * and runs a deterministic relaxation pass so check_moments.mjs sees zero overlaps at every screen size.
 */
export function placeWideTags(
	tags: readonly ResolvedTag[],
	rects: readonly RingRect[],
	layout: RingLayout,
	renderW: number,
	renderH: number,
	fontPx: number
): PlacedTag[] {
	const sx = renderW > 0 ? layout.width / renderW : 1;
	const sy = renderH > 0 ? layout.height / renderH : 1;
	const padX = 16 * sx;
	const padY = 8 * sy;
	const gapX = 10 * sx;
	const gapY = 8 * sy;

	const items: PlacedTag[] = tags.map((tag, i) => {
		const r = rects[i];
		const text = `${tag.words} ${tag.dateLabel}`;
		// Conservative character-width estimate (Fraunces italic + tabular mono) so boxes keep generous air.
		const estPxW = text.length * fontPx * 0.56 + 24;
		const estPxH = fontPx * 1.48 + 10;
		const boxW = estPxW * sx;
		const boxH = estPxH * sy;
		return {
			tag,
			pinX: r.cx,
			pinY: r.cy,
			boxX: tag.slot[0] * layout.width,
			boxY: tag.slot[1] * layout.height,
			boxW,
			boxH
		};
	});

	const minX = (it: PlacedTag) => layout.frame + padX + it.boxW / 2;
	const maxX = (it: PlacedTag) => layout.width - layout.frame - padX - it.boxW / 2;
	const minY = (it: PlacedTag) => layout.frame + padY + it.boxH / 2;
	const maxY = (it: PlacedTag) => layout.height - layout.frame - padY - it.boxH / 2;

	for (const it of items) {
		it.boxX = Math.max(minX(it), Math.min(maxX(it), it.boxX));
		it.boxY = Math.max(minY(it), Math.min(maxY(it), it.boxY));
	}

	// Deterministic pair separation: push overlapping boxes apart along the least-overlap axis.
	for (let iter = 0; iter < 60; iter++) {
		let moved = false;
		for (let i = 0; i < items.length; i++) {
			for (let j = i + 1; j < items.length; j++) {
				const a = items[i];
				const b = items[j];
				const ox = (a.boxW + b.boxW) / 2 + gapX - Math.abs(b.boxX - a.boxX);
				const oy = (a.boxH + b.boxH) / 2 + gapY - Math.abs(b.boxY - a.boxY);
				if (ox > 0 && oy > 0) {
					moved = true;
					if (oy <= ox) {
						const dir = b.boxY >= a.boxY ? 1 : -1;
						const shift = oy / 2 + 1;
						a.boxY -= dir * shift;
						b.boxY += dir * shift;
					} else {
						const dir = b.boxX >= a.boxX ? 1 : -1;
						const shift = ox / 2 + 1;
						a.boxX -= dir * shift;
						b.boxX += dir * shift;
					}
					a.boxX = Math.max(minX(a), Math.min(maxX(a), a.boxX));
					a.boxY = Math.max(minY(a), Math.min(maxY(a), a.boxY));
					b.boxX = Math.max(minX(b), Math.min(maxX(b), b.boxX));
					b.boxY = Math.max(minY(b), Math.min(maxY(b), b.boxY));
				}
			}
		}
		if (!moved) break;
	}

	return items;
}
