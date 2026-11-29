import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { verifyRepo } from '../scripts/verify_repo.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(__dirname, 'fixtures', 'repo');

function checkFixture(name, rule, extraOpts = {}) {
	return verifyRepo(path.join(fixturesDir, name), {
		rules: [rule],
		skipFixtures: false,
		useGit: false,
		...extraOpts
	});
}

describe('verify_repo.mjs (R1–R7)', () => {
	it('R1 (pass): allows static files under the single-file size limit', () => {
		const findings = checkFixture('r1-pass', 'R1', { maxFileBytes: 512, hardMaxFileBytes: 1024 });
		expect(findings).toHaveLength(0);
	});

	it('R1 (fail): flags static files exceeding the single-file size limit', () => {
		const findings = checkFixture('r1-fail', 'R1', { maxFileBytes: 512, hardMaxFileBytes: 1024 });
		expect(findings.map((f) => f.rule)).toContain('R1');
	});

	it('R2 (pass): allows static/ directory under total size limit', () => {
		const findings = checkFixture('r2-pass', 'R2', { maxTotalStaticBytes: 512 });
		expect(findings).toHaveLength(0);
	});

	it('R2 (fail): flags static/ directory exceeding total size limit', () => {
		const findings = checkFixture('r2-fail', 'R2', { maxTotalStaticBytes: 512 });
		expect(findings.map((f) => f.rule)).toContain('R2');
	});

	it('R3 (pass): allows relative repository paths', () => {
		const findings = checkFixture('r3-pass', 'R3');
		expect(findings).toHaveLength(0);
	});

	it('R3 (fail): flags absolute local paths in text files', () => {
		const findings = checkFixture('r3-fail', 'R3');
		expect(findings.map((f) => f.rule)).toContain('R3');
	});

	it('R4 (pass): allows ordinary config strings', () => {
		const findings = checkFixture('r4-pass', 'R4');
		expect(findings).toHaveLength(0);
	});

	it('R4 (fail): flags credential assignments and JWT-shaped strings', () => {
		const findings = checkFixture('r4-fail', 'R4');
		expect(findings.filter((f) => f.rule === 'R4').length).toBeGreaterThanOrEqual(2);
	});

	it('R5 (pass): allows pipeline scripts outside raw/ and cache/', () => {
		const findings = checkFixture('r5-pass', 'R5');
		expect(findings).toHaveLength(0);
	});

	it('R5 (fail): flags files under pipeline/raw/ or pipeline/cache/', () => {
		const findings = checkFixture('r5-fail', 'R5');
		expect(findings.map((f) => f.rule)).toContain('R5');
	});

	it('R6 (pass): passes when every mentioned task ID appears once as a row ID', () => {
		const findings = checkFixture('r6-pass', 'R6');
		expect(findings).toHaveLength(0);
	});

	it('R6 (fail): flags duplicate row IDs and mentioned IDs with no row', () => {
		const findings = checkFixture('r6-fail', 'R6');
		const msgs = findings.map((f) => f.message);
		expect(findings.every((f) => f.rule === 'R6')).toBe(true);
		expect(msgs.some((m) => /duplicate.*P0-01/i.test(m))).toBe(true);
		expect(msgs.some((m) => /P0-99.*no row/i.test(m))).toBe(true);
	});

	it('R7 (pass): passes when built CSS urls are under base path and exist in build/ (ignoring data: URIs)', () => {
		const findings = checkFixture('r7-pass', 'R7', { basePath: '/living-world', buildDirName: 'out' });
		expect(findings).toHaveLength(0);
	});

	it('R7 (fail): flags missing assets and urls outside the base path in built CSS', () => {
		const findings = checkFixture('r7-fail', 'R7', { basePath: '/living-world', buildDirName: 'out' });
		const msgs = findings.map((f) => f.message);
		expect(findings.every((f) => f.rule === 'R7')).toBe(true);
		expect(msgs.some((m) => /missing\.woff2/i.test(m))).toBe(true);
		expect(msgs.some((m) => /wrong-base\.woff2/i.test(m))).toBe(true);
	});
});
