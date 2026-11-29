/**
 * Repository hygiene and built-asset checks for living-world (P0-13, rules R1–R7).
 *
 * Prints `file:line: rule-id: message` for each finding and exits non-zero if any exist.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(__dirname, '..');

const DEFAULT_R1_SOFT_BYTES = 25_000_000; // 25 MB
const DEFAULT_R1_HARD_BYTES = 52_428_800; // 50 MiB
const DEFAULT_R2_TOTAL_BYTES = 200_000_000; // 200 MB

const SKIP_DIRS = new Set(['.git', 'node_modules', '.svelte-kit', 'build', '.vite', '__pycache__', '.venv']);
const BINARY_EXTS = new Set([
	'.woff', '.woff2', '.ttf', '.otf', '.eot',
	'.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.avif',
	'.pdf', '.zip', '.gz', '.tar', '.zst',
	'.pmtiles', '.parquet', '.wasm', '.pyc'
]);

// Build patterns without writing literal local paths in this file.
const LOCAL_PATH_RE = new RegExp(
	'(?:' +
		'file:\\/\\/\\/[A-Za-z0-9._~/-]+' +
		'|[A-Za-z]:\\\\Users\\\\[A-Za-z0-9._-]+\\\\' +
		'|\\/Users\\/[A-Za-z0-9._-]+\\/' +
		'|\\/home\\/[A-Za-z0-9._-]+\\/' +
	')'
);

const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/;
const SECRET_ASSIGN_RE =
	/\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key|secret[_-]?key|password)\s*[:=]\s*['"][A-Za-z0-9_\-+/=.]{16,}['"]/i;
const KNOWN_TOKEN_RE = /\b(?:ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,})\b/;

const CSS_URL_RE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi;

function walkAllFiles(dir, rootDir, skipFixtures, out = []) {
	if (!fs.existsSync(dir)) return out;
	const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
	for (const entry of entries) {
		if (SKIP_DIRS.has(entry.name)) continue;
		const full = path.join(dir, entry.name);
		const rel = path.relative(rootDir, full).split(path.sep).join('/');
		if (skipFixtures && (rel === 'tests/fixtures' || rel.startsWith('tests/fixtures/'))) continue;
		if (entry.isDirectory()) {
			walkAllFiles(full, rootDir, skipFixtures, out);
		} else if (entry.isFile()) {
			out.push({ full, rel });
		}
	}
	return out;
}

function checkR1R2(rootDir, findings, opts) {
	const staticDir = path.join(rootDir, 'static');
	if (!fs.existsSync(staticDir)) return;

	const maxFile = opts.maxFileBytes ?? DEFAULT_R1_SOFT_BYTES;
	const hardMaxFile = opts.hardMaxFileBytes ?? DEFAULT_R1_HARD_BYTES;
	const maxTotal = opts.maxTotalStaticBytes ?? DEFAULT_R2_TOTAL_BYTES;

	const files = walkAllFiles(staticDir, rootDir, false);
	let total = 0;
	for (const { full, rel } of files) {
		const size = fs.statSync(full).size;
		total += size;
		if (size > hardMaxFile) {
			findings.push({
				file: rel,
				line: 1,
				rule: 'R1',
				message: `file size ${size} bytes exceeds hard ceiling (${hardMaxFile} bytes)`
			});
		} else if (size > maxFile) {
			findings.push({
				file: rel,
				line: 1,
				rule: 'R1',
				message: `file size ${size} bytes exceeds limit (${maxFile} bytes)`
			});
		}
	}

	if (total > maxTotal) {
		findings.push({
			file: 'static/',
			line: 1,
			rule: 'R2',
			message: `total static/ size ${total} bytes exceeds limit (${maxTotal} bytes)`
		});
	}
}

function checkR3R4(rootDir, findings, opts) {
	const skipFixtures = opts.skipFixtures ?? true;
	const files = walkAllFiles(rootDir, rootDir, skipFixtures);
	for (const { full, rel } of files) {
		if (BINARY_EXTS.has(path.extname(rel).toLowerCase())) continue;
		if (path.basename(rel) === 'package-lock.json') continue;
		const buf = fs.readFileSync(full);
		// Skip files containing NUL bytes (binary)
		if (buf.includes(0)) continue;

		const lines = buf.toString('utf8').split(/\r?\n/);
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const lineNo = i + 1;

			const pathMatch = LOCAL_PATH_RE.exec(line);
			if (pathMatch) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'R3',
					message: `absolute local path "${pathMatch[0]}"`
				});
			}

			if (JWT_RE.test(line)) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'R4',
					message: 'JWT-shaped credential string detected'
				});
			} else if (SECRET_ASSIGN_RE.test(line)) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'R4',
					message: 'hard-coded credential/secret assignment detected'
				});
			} else if (KNOWN_TOKEN_RE.test(line)) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'R4',
					message: 'provider API token pattern detected'
				});
			}
		}
	}
}

function checkR5(rootDir, findings, opts) {
	const useGit = opts.useGit ?? fs.existsSync(path.join(rootDir, '.git'));
	if (useGit) {
		try {
			const out = execFileSync('git', ['ls-files', 'pipeline/raw', 'pipeline/cache'], {
				cwd: rootDir,
				encoding: 'utf8'
			}).trim();
			if (out) {
				for (const rel of out.split(/\r?\n/).filter(Boolean)) {
					findings.push({
						file: rel,
						line: 1,
						rule: 'R5',
						message: 'file committed under pipeline/raw/ or pipeline/cache/'
					});
				}
			}
			return;
		} catch {
			// Fall back to filesystem scan if git is unavailable
		}
	}

	for (const sub of ['pipeline/raw', 'pipeline/cache']) {
		const dir = path.join(rootDir, sub);
		for (const { rel } of walkAllFiles(dir, rootDir, false)) {
			findings.push({
				file: rel,
				line: 1,
				rule: 'R5',
				message: 'file present under pipeline/raw/ or pipeline/cache/'
			});
		}
	}
}

function checkR6(rootDir, findings) {
	const roadmapPath = path.join(rootDir, 'ROADMAP.md');
	if (!fs.existsSync(roadmapPath)) return;

	const text = fs.readFileSync(roadmapPath, 'utf8');
	const lines = text.split(/\r?\n/);

	const rowCounts = new Map();
	const rowLines = new Map();
	const rowRe = /^\|\s*(?:[☐◐☑⏸]\s*)?(?:~~)?(P\d+-\d+)(?:~~)?\s*\|/;

	lines.forEach((line, idx) => {
		const m = rowRe.exec(line);
		if (m) {
			const id = m[1];
			rowCounts.set(id, (rowCounts.get(id) ?? 0) + 1);
			if (!rowLines.has(id)) rowLines.set(id, []);
			rowLines.get(id).push(idx + 1);
		}
	});

	for (const [id, count] of [...rowCounts.entries()].sort()) {
		if (count > 1) {
			findings.push({
				file: 'ROADMAP.md',
				line: rowLines.get(id)[1],
				rule: 'R6',
				message: `duplicate task row ID ${id} (appears ${count} times: lines ${rowLines.get(id).join(', ')})`
			});
		}
	}

	const reportedMissing = new Set();
	lines.forEach((line, idx) => {
		for (const m of line.matchAll(/\b(P\d+-\d+)\b/g)) {
			const id = m[1];
			if (!rowCounts.has(id) && !reportedMissing.has(id)) {
				reportedMissing.add(id);
				findings.push({
					file: 'ROADMAP.md',
					line: idx + 1,
					rule: 'R6',
					message: `task ID ${id} is mentioned in ROADMAP.md but has no row`
				});
			}
		}
	});
}

function checkR7(rootDir, findings, opts) {
	const buildDirName = opts.buildDirName ?? 'build';
	const buildDir = path.join(rootDir, buildDirName);
	if (!fs.existsSync(buildDir)) return;

	const rawBase = opts.basePath ?? process.env.BASE_PATH ?? '/living-world';
	const base = rawBase.replace(/\/+$/, '');

	const cssFiles = walkAllFiles(buildDir, rootDir, false).filter(
		({ rel }) => path.extname(rel).toLowerCase() === '.css'
	);

	for (const { full, rel } of cssFiles) {
		const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const lineNo = i + 1;

			for (const m of line.matchAll(CSS_URL_RE)) {
				const rawUrl = (m[1] ?? m[2] ?? m[3] ?? '').trim();
				if (!rawUrl || rawUrl.startsWith('data:') || rawUrl.startsWith('#')) continue;
				if (/^(?:https?:)?\/\//i.test(rawUrl)) {
					findings.push({
						file: rel,
						line: lineNo,
						rule: 'R7',
						message: `external URL "${rawUrl}" in built CSS`
					});
					continue;
				}

				const cleanUrl = rawUrl.split(/[?#]/)[0];
				const expectedPrefix = base ? `${base}/` : '/';
				if (!cleanUrl.startsWith(expectedPrefix)) {
					findings.push({
						file: rel,
						line: lineNo,
						rule: 'R7',
						message: `CSS url("${rawUrl}") is not under base path "${expectedPrefix}"`
					});
					continue;
				}

				const relAsset = cleanUrl.slice(expectedPrefix.length);
				const targetFile = path.join(buildDir, relAsset);
				if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
					findings.push({
						file: rel,
						line: lineNo,
						rule: 'R7',
						message: `CSS url("${rawUrl}") points to missing file ${buildDirName}/${relAsset}`
					});
				}
			}
		}
	}
}

export function verifyRepo(rootDir = defaultRoot, options = {}) {
	const findings = [];
	const rules = options.rules ? new Set(options.rules) : null;
	const want = (id) => !rules || rules.has(id);

	if (want('R1') || want('R2')) checkR1R2(rootDir, findings, options);
	if (want('R3') || want('R4')) checkR3R4(rootDir, findings, options);
	if (want('R5')) checkR5(rootDir, findings, options);
	if (want('R6')) checkR6(rootDir, findings);
	if (want('R7')) checkR7(rootDir, findings, options);

	return rules ? findings.filter((f) => rules.has(f.rule)) : findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
	const targetRoot = process.argv[2] ? path.resolve(process.argv[2]) : defaultRoot;
	const findings = verifyRepo(targetRoot);
	for (const f of findings) {
		console.log(`${f.file}:${f.line}: ${f.rule}: ${f.message}`);
	}
	if (findings.length > 0) {
		process.exit(1);
	}
	console.log('verify_repo: OK (0 findings across rules R1–R7)');
}
