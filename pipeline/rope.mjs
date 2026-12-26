#!/usr/bin/env node
/**
 * Prints the rope's layout (src/lib/geo/rope.ts) as JSON, for pipeline/plates/rope.py to paint. The page works
 * out the same layout from the same code, so a painted thread and the one a reader touches are one and the same.
 *
 *   node pipeline/rope.mjs wide|tall
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRope } from '../src/lib/geo/rope.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const orientation = process.argv[2];
if (orientation !== 'wide' && orientation !== 'tall') {
	console.error('usage: node pipeline/rope.mjs wide|tall');
	process.exit(1);
}
const claim = read('src/lib/data/sources.json')['wytham-large-tree-diameter'];
if (!claim) {
	console.error('ERROR: wytham-large-tree-diameter is not a verified claim');
	process.exit(1);
}
const model = buildRope(read('static/data/wytham_trees.json').trees, { orientation, threshold: Number(claim.value) });
const round = (list) => Array.from(list, (v) => +v.toFixed(3));
process.stdout.write(
	JSON.stringify({ ...model, strands: model.strands.map((s) => ({ ...s, points: round(s.points), depth: round(s.depth), across: round(s.across) })) })
);
