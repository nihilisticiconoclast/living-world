import reliefs from '../data/reliefs.json';

/**
 * Act III's map sheets. pipeline/plates paints each relief map in one fixed projection; this module
 * knows where a place falls on each of them, and how to lay a sheet on the screen. Pure functions.
 *
 *   world     Equal Earth: areas true, for the whole globe
 *   home      Lambert azimuthal equal-area, centred by the North Sea: areas true, shapes nearly so
 *   mercator  the map most of us grew up with: shapes true, areas swelling towards the poles
 */
export type SheetName = 'world' | 'home' | 'mercator';
export type LonLat = [lon: number, lat: number];
export type XY = [x: number, y: number];
/** A sheet laid on the screen: page = offset + zoom × sheet pixels. */
export type View = { sheet: SheetName; zoom: number; x: number; y: number };

export const EARTH_KM = 6371;
const RAD = Math.PI / 180;

/** Natural units (Earth's radius = 1), y pointing north. */
function raw(sheet: SheetName, [lon, lat]: LonLat): XY {
	const [lon0, lat0] = reliefs[sheet].centre;
	const l = (lon - lon0) * RAD;
	const p = lat * RAD;
	if (sheet === 'mercator') return [l, Math.log(Math.tan(Math.PI / 4 + p / 2)) - Math.log(Math.tan(Math.PI / 4 + (lat0 * RAD) / 2))];
	if (sheet === 'home') {
		const s0 = Math.sin(lat0 * RAD);
		const c0 = Math.cos(lat0 * RAD);
		const k = Math.sqrt(2 / (1 + s0 * Math.sin(p) + c0 * Math.cos(p) * Math.cos(l)));
		return [k * Math.cos(p) * Math.sin(l), k * (c0 * Math.sin(p) - s0 * Math.cos(p) * Math.cos(l))];
	}
	const [A1, A2, A3, A4, M] = [1.340264, -0.081106, 0.000893, 0.003796, Math.sqrt(3) / 2];
	const t = Math.asin(M * Math.sin(p));
	const t2 = t * t;
	const t6 = t2 * t2 * t2;
	return [(l * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
}

/** Where a place falls on a sheet, in the picture's own pixels. */
export function project(sheet: SheetName, place: LonLat): XY {
	const r = reliefs[sheet];
	const [x, y] = raw(sheet, place);
	return [r.x + r.scale * x, r.y - r.scale * y];
}

/** The place under a point of the two sheets a reader can drag across. */
export function unproject(sheet: 'home' | 'mercator', [px, py]: XY): LonLat {
	const r = reliefs[sheet];
	const [lon0, lat0] = r.centre;
	const x = (px - r.x) / r.scale;
	const y = (r.y - py) / r.scale;
	if (sheet === 'mercator') {
		const y0 = Math.log(Math.tan(Math.PI / 4 + (lat0 * RAD) / 2));
		return [lon0 + x / RAD, (2 * Math.atan(Math.exp(y + y0)) - Math.PI / 2) / RAD];
	}
	const rho = Math.hypot(x, y);
	if (rho < 1e-12) return [lon0, lat0];
	const c = 2 * Math.asin(Math.min(1, rho / 2));
	const s0 = Math.sin(lat0 * RAD);
	const c0 = Math.cos(lat0 * RAD);
	return [
		lon0 + Math.atan2(x * Math.sin(c), rho * c0 * Math.cos(c) - y * s0 * Math.sin(c)) / RAD,
		Math.asin(Math.cos(c) * s0 + (y * Math.sin(c) * c0) / rho) / RAD
	];
}

/** How much bigger Mercator draws an area at this latitude than at the equator. */
export const inflation = (lat: number): number => 1 / Math.cos(lat * RAD) ** 2;

/** Sheet pixels to a kilometre, taking the square root of the local area scale. */
export function pixelsPerKm(sheet: SheetName, lat: number): number {
	return (reliefs[sheet].scale / EARTH_KM) * (sheet === 'mercator' ? Math.sqrt(inflation(lat)) : 1);
}

/** The radius, along the ground, of a circle on the globe that holds this area. */
export const radiusKm = (km2: number): number => EARTH_KM * Math.acos(1 - km2 / (2 * Math.PI * EARTH_KM ** 2));

export function distanceKm(a: LonLat, b: LonLat): number {
	const h = Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
	return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Page pixels to a kilometre when the hole is brought home, and when Europe opens up for dragging. */
export const homeScale = (w: number, h: number): number => clamp(Math.min(w / 640, h / 640), 0.3, 1.6);
export const regionScale = (w: number, h: number): number => Math.max(w / 3500, h / 2450, 0.22);

/** Page pixels to a kilometre around a place on a sheet that has been laid. */
export const localScale = (view: View, lat: number): number => view.zoom * pixelsPerKm(view.sheet, lat);

/** Lays a sheet so that `place` falls at `at` on the page, `perKm` page pixels to a kilometre of equator or true ground. */
export function lay(sheet: 'home' | 'mercator', place: LonLat, at: XY, perKm: number): View {
	const zoom = (perKm * EARTH_KM) / reliefs[sheet].scale;
	const [x, y] = project(sheet, place);
	return { sheet, zoom, x: at[0] - x * zoom, y: at[1] - y * zoom };
}

/** Lays another sheet so that one place keeps its spot and its size on the page: the hinge two maps turn on. */
export function align(sheet: SheetName, place: LonLat, at: XY, local: number): View {
	const zoom = local / pixelsPerKm(sheet, place[1]);
	const [x, y] = project(sheet, place);
	return { sheet, zoom, x: at[0] - x * zoom, y: at[1] - y * zoom };
}

/**
 * The map the reader drags across is bigger than the screen, so it slides under the hole as the hole moves:
 * take the hole to the screen's edge, and that edge of the map comes into view. Every place on the sheet has
 * exactly one spot on the page, so the hole's place is all there is to remember.
 */
export function follow(sheet: 'home' | 'mercator', w: number, h: number, perKm: number) {
	const zoom = (perKm * EARTH_KM) / reliefs[sheet].scale;
	const axis = (size: number, whole: number) => {
		const spare = Math.max(0, whole * zoom - size);
		const margin = size * 0.12;
		const run = size - 2 * margin;
		return {
			offset: (page: number) => -spare * clamp((page - margin) / run, 0, 1),
			page: (along: number) => {
				const p = (along + (spare * margin) / run) / (1 + spare / run);
				return p < margin ? along : p > size - margin ? along - spare : p;
			}
		};
	};
	const across = axis(w, reliefs[sheet].width);
	const down = axis(h, reliefs[sheet].height);
	return {
		/** Where the hole sits on the page, and how the sheet lies under it. */
		lie(place: LonLat): { at: XY; view: View } {
			const [x, y] = project(sheet, place);
			const at: XY = [across.page(x * zoom), down.page(y * zoom)];
			return { at, view: { sheet, zoom, x: across.offset(at[0]), y: down.offset(at[1]) } };
		},
		/** The same, starting from a point on the sheet: where the hole will be on the page. */
		pageOf: ([x, y]: XY): XY => [across.page(x * zoom), down.page(y * zoom)],
		/** The place under a point of the page, once the map has slid to meet it. */
		placeAt([px, py]: XY): LonLat {
			const x = clamp(px, 12, w - 12);
			const y = clamp(py, 12, h - 12);
			return unproject(sheet, [(x - across.offset(x)) / zoom, (y - down.offset(y)) / zoom]);
		}
	};
}

/** Is the picture too tall for the whole world side by side? Then it shows the Atlantic half, larger. */
export const isTall = (w: number, h: number): boolean => w < 760 || h > w * 0.66;

/** The whole world, less Antarctica; or, on a tall picture, the half with the Amazon and the Congo in it. */
export function layWorld(w: number, h: number): View {
	const r = reliefs.world;
	const foot = project('world', [0, -58])[1];
	const narrow = isTall(w, h);
	const zoom = narrow ? Math.min((w * 2.05) / r.width, (h * 0.72) / foot) : Math.min((w * 1.01) / r.width, (h - 14) / foot);
	const x = narrow ? w * 0.5 - project('world', [-24, 0])[0] * zoom : (w - r.width * zoom) / 2;
	return { sheet: 'world', zoom, x, y: narrow ? h * 0.03 : (h - foot * zoom) * 0.62 };
}

export const onPage = (view: View, place: LonLat): XY => {
	const [x, y] = project(view.sheet, place);
	return [view.x + view.zoom * x, view.y + view.zoom * y];
};

export type Place = [name: string, lon: number, lat: number, people: number];

/** Towns inside a circle on the ground, biggest first. */
export function townsWithin(places: Place[], centre: LonLat, km: number): Place[] {
	return places.filter(([, lon, lat]) => distanceKm(centre, [lon, lat]) < km);
}

/** `dy` lifts or lowers a name a little, to clear its neighbour. */
export type TownLabel = { place: Place; x: number; y: number; dy: number; left: boolean; big: boolean };
type Box = [x0: number, y0: number, x1: number, y1: number];

type Setting = { dy: number; left: boolean; box: Box; cost: number };
const touch = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * Which towns to name on a view, and where each name sits beside its dot. Biggest first; a name that would
 * touch another name or dot, leave the sheet, or run under the furniture in `keepOut` is dropped, never
 * squeezed in. The towns in `first` are the ones the caption talks about, so they are arranged together
 * before anything else, in whichever way fits them all.
 */
export function nameTowns(
	places: Place[],
	view: View,
	w: number,
	h: number,
	options: {
		least: number;
		size: number;
		first?: string[];
		keepOut?: Box[];
		measure?: (text: string, big: boolean) => number;
		/** A hole in the map. A name stays on its own side of the edge, or isn't printed. */
		hole?: { x: number; y: number; r: number };
	}
): TownLabel[] {
	const { least, size, first = [], keepOut = [], measure = (t) => t.length * size * 0.56, hole } = options;
	const taken: Box[] = [...keepOut];
	const out: TownLabel[] = [];
	const spot = (x: number, y: number): Box => [x - 4, y - 4, x + 4, y + 4];
	const free = (b: Box) => b[0] > 4 && b[2] < w - 4 && b[1] > 4 && b[3] < h - 4 && !taken.some((t) => touch(b, t));

	/** Every way this town's name could be set, best first. Null if the town itself can't be shown. */
	function settings(place: Place) {
		const [x, y] = onPage(view, [place[1], place[2]]);
		if (x < 0 || x > w || y < 0 || y > h || taken.some((t) => x > t[0] && x < t[2] && y > t[1] && y < t[3])) return null;
		const big = place[3] >= 900_000;
		const long = measure(place[0], big) + 9;
		const half = size * 0.62;
		const inside = hole && Math.hypot(x - hole.x, y - hole.y) < hole.r;
		/** Does the name keep to its town's side of the hole's edge? */
		const keeps = (b: Box) => {
			if (!hole) return true;
			const far = Math.hypot(Math.max(hole.x - b[0], b[2] - hole.x), Math.max(hole.y - b[1], b[3] - hole.y));
			const near = Math.hypot(Math.max(b[0] - hole.x, 0, hole.x - b[2]), Math.max(b[1] - hole.y, 0, hole.y - b[3]));
			return inside ? far < hole.r * 1.03 : near > hole.r;
		};
		const ways: Setting[] = [];
		for (const lift of [0, -0.5, 0.5, -0.9, 0.9])
			for (const left of [false, true]) {
				const dy = lift * size;
				const box: Box = left ? [x - long, y - half + dy, x + 5, y + half + dy] : [x - 5, y - half + dy, x + long, y + half + dy];
				const kept = keeps(box);
				if (free(box) && (kept || inside)) ways.push({ dy, left, box, cost: Math.abs(lift) * 2 + (left ? 0.3 : 0) + (kept ? 0 : 3) });
			}
		return { place, x, y, big, ways: ways.sort((a, b) => a.cost - b.cost) };
	}
	type Town = NonNullable<ReturnType<typeof settings>>;
	const print = ({ place, x, y, big }: Town, way: Setting) => {
		taken.push(way.box, spot(x, y));
		out.push({ place, x, y, dy: way.dy, left: way.left, big });
	};

	// The caption's towns: try every combination, and keep the neatest.
	const must = first.map((name) => places.find((p) => p[0] === name)).flatMap((p) => (p && settings(p)) || []);
	while (must.length) {
		let best = Infinity;
		let pick: Setting[] = [];
		const dig = (i: number, chosen: Setting[], cost: number) => {
			if (cost >= best) return;
			if (i === must.length) {
				best = cost;
				pick = [...chosen];
				return;
			}
			for (const way of must[i].ways) {
				if (chosen.some((c) => touch(c.box, way.box))) continue;
				if (must.some((m, k) => k !== i && touch(way.box, spot(m.x, m.y)))) continue;
				dig(i + 1, [...chosen, way], cost + way.cost);
			}
		};
		dig(0, [], 0);
		if (pick.length) {
			must.forEach((m, i) => print(m, pick[i]));
			break;
		}
		must.pop();
	}

	const done = new Set(out.map((l) => l.place));
	for (const place of places) {
		if (place[3] < least || done.has(place)) continue;
		const town = settings(place);
		if (town?.ways.length) print(town, town.ways[0]);
	}
	return out;
}

/** "Paris, Reims and Orléans": a list as a reader would say it. */
export function sentence(names: string[]): string {
	return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
