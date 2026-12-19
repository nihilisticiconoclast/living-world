export type ClaimSource = {
	title: string;
	url: string;
	locator: string;
};

export type Claim = {
	id: string;
	value: number | string;
	unit: string;
	measure: string;
	source: ClaimSource;
};

export type SourcesMap = Record<string, Omit<Claim, 'id'> & { id?: string; text?: string }>;

const sourceModules = import.meta.glob('./sources.json', {
	eager: true,
	import: 'default'
}) as Record<string, SourcesMap>;

const defaultSources: SourcesMap = sourceModules['./sources.json'] ?? {};

const NUMERIC_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

/** Parse a number formatted per DESIGN.md §5 (strip thousands commas; Unicode minus '−' -> '-'). */
export function parseClaimNumber(raw: number | string, id?: string): number {
	if (typeof raw === 'number') {
		if (!Number.isFinite(raw)) {
			throw new Error(`Claim${id ? ` "${id}"` : ''} has non-finite numeric value`);
		}
		return raw;
	}

	const normalised = raw.trim().replace(/\u2212/g, '-').replace(/,/g, '');
	if (!NUMERIC_RE.test(normalised)) {
		throw new Error(`Claim${id ? ` "${id}"` : ''} is not numeric: ${JSON.stringify(raw)}`);
	}
	const parsed = Number(normalised);
	if (!Number.isFinite(parsed)) {
		throw new Error(`Claim${id ? ` "${id}"` : ''} parsed to non-finite number: ${JSON.stringify(raw)}`);
	}
	return parsed;
}

/** Returns the verified claim, or null if it isn't (yet) in sources.json. */
export function claim(id: string, sources: SourcesMap = defaultSources): Claim | null {
	const entry = sources[id];
	if (!entry) return null;
	return {
		id,
		value: entry.value,
		unit: entry.unit,
		measure: entry.measure,
		source: entry.source
	};
}

/**
 * Years named in a verified claim's own sentence, in order ("Bunce (1968) allometric equations…"
 * → [1968]). For on-page text that names the year a figure belongs to, so the year is
 * interpolated from the verified row rather than typed (CLAUDE.md rule 12). Null if unverified.
 */
export function claimYears(id: string, sources: SourcesMap = defaultSources): number[] | null {
	const entry = sources[id];
	if (!entry) return null;
	return [...String(entry.text ?? '').matchAll(/\b(1[89]\d{2}|20\d{2})\b/g)].map((m) => Number(m[1]));
}

/** The first year named in a verified claim's sentence, as text; 'TODO(source)' if none. */
export function claimYear(id: string, sources: SourcesMap = defaultSources): string {
	const years = claimYears(id, sources);
	return years && years.length ? String(years[0]) : 'TODO(source)';
}

/** Numeric value of a verified claim, or null. Throws if the claim exists but isn't numeric. */
export function num(id: string, sources: SourcesMap = defaultSources): number | null {
	const entry = claim(id, sources);
	if (!entry) return null;
	return parseClaimNumber(entry.value, id);
}
