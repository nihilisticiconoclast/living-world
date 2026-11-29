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

export type SourcesMap = Record<string, Omit<Claim, 'id'> & { id?: string }>;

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

/** Numeric value of a verified claim, or null. Throws if the claim exists but isn't numeric. */
export function num(id: string, sources: SourcesMap = defaultSources): number | null {
	const entry = claim(id, sources);
	if (!entry) return null;
	return parseClaimNumber(entry.value, id);
}
