#!/usr/bin/env node
/**
 * Where the EU's three billion promised trees go on the map (Act II, Europe): one mark per million trees,
 * spread evenly over EU land, and which of them stand for the ones planted. The placing itself is
 * src/lib/geo/pledge.ts, which has the tests; this script runs it once, offline, and saves the result.
 *
 *   npm ci && node pipeline/pledge.mjs [--check]
 *
 * Writes src/lib/data/pledge_marks.json:
 *   width, height, scale, x, y, centre   the painted sheet and its Lambert equal-area projection
 *   box                                  the EU's own rectangle on that sheet
 *   eu                                   ISO numbers of the member states, for the painter
 *   planted                              [x, y] of each planted tree, in planting order
 *   promised                             [x, y] of every other mark
 * pipeline/plates/make.py europe paints the map and the promised trees from it. The page itself imports only
 * the sheet and the planted trees.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';
import { buildPledge, EU27, europeanEU, parseCounts } from '../src/lib/geo/pledge.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const FILE = 'src/lib/data/pledge_marks.json';
const SHEET = { width: 2760, height: 1560 };
const BOX = { x: 830, y: 170, width: 1290, height: 1220 };
const SEED = 20261219;

const claim = read('src/lib/data/sources.json')['eu-trees-planted'];
if (!claim) {
	console.error('ERROR: eu-trees-planted is not a verified claim');
	process.exit(1);
}
const [planted, promised] = parseCounts(String(claim.value)).map((n) => Math.round(n / 1e6));
const topology = read('node_modules/world-atlas/countries-50m.json');
const eu = europeanEU(feature(topology, topology.objects.countries));
const model = buildPledge(eu, { width: BOX.width, height: BOX.height, pad: 8, count: promised, planted, seed: SEED });
const [tx, ty] = model.projection.translate();
const at = (m) => [+(m.x + BOX.x).toFixed(1), +(m.y + BOX.y).toFixed(1)];
const isPlanted = new Set(model.planted);
const out = {
	grain: 'one [x, y] = one million trees of the EU pledge, in the pixels of static/plates/europe.webp',
	...SHEET,
	scale: +model.projection.scale().toFixed(3),
	x: +(tx + BOX.x).toFixed(2),
	y: +(ty + BOX.y).toFixed(2),
	centre: [10, 52],
	box: BOX,
	spacing: +model.spacing.toFixed(2),
	eu: Object.keys(EU27),
	planted: model.planted.map((i) => at(model.marks[i])),
	promised: model.marks.filter((_, i) => !isPlanted.has(i)).map(at)
};
if (out.planted.length !== planted || out.planted.length + out.promised.length !== promised) {
	console.error(`ERROR: ${out.planted.length} + ${out.promised.length} marks, expected ${planted} of ${promised}`);
	process.exit(1);
}
const data = JSON.stringify(out) + '\n';
const path = join(ROOT, FILE);
if (process.argv.includes('--check')) {
	let same = false;
	try {
		same = readFileSync(path, 'utf8') === data;
	} catch {}
	console.log(`${same ? 'identical' : 'DIFFERENT'}  ${FILE}`);
	process.exit(same ? 0 : 1);
}
writeFileSync(path, data);
console.log(`${Buffer.byteLength(data).toLocaleString('en-GB')} B  ${FILE}: ${planted} planted of ${promised}, spacing ${out.spacing}, scale ${out.scale}, passes ${model.passes}`);
