/**
 * Act II, "The hidden weight of a wood": the arithmetic of a hanging balance.
 *
 * The left platform carries the whole Wytham plot; the right one fills with London buses. Pure
 * functions: no DOM, no figures typed. Weights come in from verified claims.
 */

/** Tonnes on the whole plot, and the buses that match it. */
export function plotLoad(perHectare: number, hectares: number, busTonnes: number): { tonnes: number; buses: number } {
	const tonnes = perHectare * hectares;
	return { tonnes, buses: tonnes / busTonnes };
}

/** How far the beam leans with nothing on the right, in degrees. */
export const FULL_TILT = 8;

/** The beam's lean in degrees: negative puts the wood's side down. Level when both sides match. */
export function tilt(loaded: number, needed: number): number {
	if (!(needed > 0)) return 0;
	return -FULL_TILT * Math.max(-1, Math.min(1, 1 - loaded / needed));
}

export type Bus = { index: number; column: number; row: number; /** 0 to 1: how much of it is there */ part: number };

/** Buses stacked from the bottom left. A fraction of a bus is drawn as a fraction, never rounded. */
export function stackBuses(count: number, perRow = 6): Bus[] {
	const out: Bus[] = [];
	for (let i = 0; i < Math.ceil(count - 1e-9); i++) {
		out.push({ index: i, column: i % perRow, row: Math.floor(i / perRow), part: Math.min(1, count - i) });
	}
	return out;
}

export type BalanceLayout = {
	narrow: boolean;
	/** Page pixels per drawing unit, for the parts that scale. */
	scale: number;
	/** The pivot, and half the beam's length. */
	cx: number;
	beamY: number;
	half: number;
	/** From the beam's end down to the front edge of a platform. */
	rope: number;
	/** Page pixels per unit of a platform (584 units wide), of the beam, and of the hanger. */
	deck: number;
	beam: number;
	hanger: number;
	/** Lettering on the tags. */
	tag: number;
};

/** Drawing units: a platform's half width, the bus grid, and the platforms' depths. */
export const DECK_HALF = 292;
export const WOOD_DECK_DEPTH = 146;
export const BUS_DECK_DEPTH = 50;
export const BUS_W = 92.6;
export const BUS_H = 39.3;
export const BUS_ROW = 38.6;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Fits the balance to the space it is given: platforms as wide as they can be, ropes take up the slack. */
export function layout(width: number, height: number): BalanceLayout {
	if (width < 760) {
		const scale = Math.min(width / 375, Math.max(0.6, height / 215));
		const half = 94 * scale;
		const drop = half * Math.sin((FULL_TILT * Math.PI) / 180);
		const beamY = 58 * scale;
		const rope = clamp(height - beamY - drop - 62, 84 * scale, 215 * scale);
		// on a tall phone the balance hangs in the middle of its space, not at the top
		const slack = Math.max(0, height - (beamY + rope + drop + 62));
		return { narrow: true, scale, cx: width / 2, beamY: beamY + slack * 0.45, half, rope, deck: 0.3 * scale, beam: 0.215 * scale, hanger: 0.4 * scale, tag: clamp(14.5 * scale, 13, 18) };
	}
	const scale = Math.min(width / 1440, height / 640, 1.5);
	const half = 400 * scale;
	const drop = half * Math.sin((FULL_TILT * Math.PI) / 180);
	const beamY = 146 * scale;
	const rope = clamp(height - beamY - drop - 108 * scale, 285 * scale, 470 * scale);
	const slack = Math.max(0, height - (beamY + rope + drop + 108 * scale));
	return { narrow: false, scale, cx: width / 2, beamY: beamY + slack * 0.4, half, rope, deck: scale, beam: 0.909 * scale, hanger: scale, tag: clamp(23 * scale, 15, 28) };
}
