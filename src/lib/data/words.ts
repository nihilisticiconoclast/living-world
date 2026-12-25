/**
 * Numbers a caption says in words. The words are chosen from the number, so when the data changes, the sentence
 * changes with it (CLAUDE.md rule 12).
 */
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const TIMES = ['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times'];

const tenth = (v: number): string => v.toLocaleString('en-GB', { maximumFractionDigits: 1 });

/** 7.2 → "seven". Above ten, the numeral. */
export const count = (v: number): string => COUNT[Math.round(v)] ?? Math.round(v).toLocaleString('en-GB');

/** 1.9 → "almost twice", 2 → "twice", 3.1 → "just over three times". Too far from a whole number for words: "2.4 times". */
export function times(v: number): string {
	const n = Math.round(v);
	const gap = v - n;
	if (!TIMES[n] || Math.abs(gap) > 0.2) return `${tenth(v)} times`;
	if (Math.abs(gap) < 0.03) return TIMES[n];
	return `${gap < 0 ? 'almost' : 'just over'} ${TIMES[n]}`;
}

/** 1.96 → "about two". Not near a whole number: "about 2.4". */
export const about = (v: number): string => `about ${Math.abs(v - Math.round(v)) <= 0.15 ? count(v) : tenth(v)}`;

/** 50 → "half", 49 → "49% of". For "… the weight". */
export const portion = (percent: number): string => (percent === 50 ? 'half' : `${tenth(percent)}% of`);
