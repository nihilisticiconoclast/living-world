import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { verifyDesign } from '../scripts/verify_design.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(__dirname, 'fixtures', 'design');

function rulesIn(fixtureName) {
	return verifyDesign(path.join(fixturesDir, fixtureName)).map((f) => f.rule);
}

describe('verify_design.mjs (D1–D11)', () => {
	const cases = [
		['D1', 'd1-pass', 'd1-fail', 'rejects raw colour literals outside src/lib/styles/tokens.css'],
		['D2', 'd2-pass', 'd2-fail', 'checks tokens.css hex set and §2.1 pairs against DESIGN.md at run time'],
		['D3', 'd3-pass', 'd3-fail', 'rejects font-family outside var(--font-…) except tokens.css and fonts.css'],
		['D4', 'd4-pass', 'd4-fail', 'rejects banned font names (whole-word, case-insensitive)'],
		['D5', 'd5-pass', 'd5-fail', 'rejects blue hues (HSL 180°–260°, sat > 12%) everywhere including SVGs and tokens.css'],
		['D6', 'd6-pass', 'd6-fail', 'rejects border-radius > 2px (50% allowed only under src/lib/components/markers/)'],
		['D7', 'd7-pass', 'd7-fail', 'rejects backdrop-filter'],
		['D8', 'd8-pass', 'd8-fail', 'rejects box-shadow outside files whose name contains Tooltip or Popover'],
		['D9', 'd9-pass', 'd9-fail', 'rejects emoji in .svelte, .html, and .svg files'],
		['D10', 'd10-pass', 'd10-fail', 'rejects text-transform: uppercase'],
		['D11', 'd11-pass', 'd11-fail', 'rejects Tailwind/shadcn imports and banned Tailwind blue/slate palette classes']
	];

	for (const [rule, passFix, failFix, desc] of cases) {
		it(`${rule} (pass): ${desc}`, () => {
			expect(rulesIn(passFix)).not.toContain(rule);
		});

		it(`${rule} (fail): ${desc}`, () => {
			expect(rulesIn(failFix)).toContain(rule);
		});
	}

	it('D1 exception is exact path only (src/lib/other/tokens.css still fails)', () => {
		const findings = verifyDesign(path.join(fixturesDir, 'd1-fail'));
		expect(findings.some((f) => f.rule === 'D1' && f.file === 'src/lib/other/tokens.css')).toBe(true);
	});

	it('D6 exception is exact directory only (src/lib/components/NotMarker.svelte still fails)', () => {
		const findings = verifyDesign(path.join(fixturesDir, 'd6-fail'));
		expect(findings.some((f) => f.rule === 'D6' && f.file === 'src/lib/components/NotMarker.svelte')).toBe(true);
	});

	it('D8 exception checks filename only (TooltipDir/Card.svelte still fails)', () => {
		const findings = verifyDesign(path.join(fixturesDir, 'd8-fail'));
		expect(findings.some((f) => f.rule === 'D8' && f.file === 'src/lib/components/TooltipDir/Card.svelte')).toBe(true);
	});
});
