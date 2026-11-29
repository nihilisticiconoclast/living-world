/**
 * Source-level design lint for living-world (P0-13, rules D1–D11).
 *
 * Scans src/**\/*.{svelte,css,ts,js,html} and static/**\/*.{svg,css,html}.
 * Prints `file:line: rule-id: message` for each finding and exits non-zero if any exist.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(__dirname, '..');

const SRC_EXTS = new Set(['.svelte', '.css', '.ts', '.js', '.html']);
const STATIC_EXTS = new Set(['.svg', '.css', '.html']);
const EMOJI_EXTS = new Set(['.svelte', '.html', '.svg']);

const BANNED_CREAM_TERRACOTTA = new Set(['#F4F1EA', '#D97757']);
const BANNED_FONTS_RE = /\b(?:Inter|Roboto|Geist|Space\s+Grotesk|Helvetica|Arial|system-ui)\b/i;
const HEX_LITERAL_RE = /(?<![A-Za-z0-9_$-])#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{4}|[0-9A-Fa-f]{3})\b/g;
const FUNC_COLOR_RE = /\b(rgba?|hsla?)\s*\(([^)]*)\)/gi;
const FONT_FAMILY_RE = /\bfont-family\s*:\s*([^;}\n]+)/gi;
const BORDER_RADIUS_RE = /\bborder-(?:(?:top|bottom)-(?:left|right)-)?radius\s*:\s*([^;}\n]+)/gi;
const BACKDROP_FILTER_RE = /\b(?:-webkit-)?backdrop-filter\s*:/i;
const BOX_SHADOW_RE = /\bbox-shadow\s*:/i;
const EMOJI_RE = /\p{Extended_Pictographic}/u;
const UPPERCASE_RE = /\btext-transform\s*:\s*uppercase\b/i;
const TAILWIND_IMPORT_RE =
	/(?:from\s+['"](?:tailwindcss|@tailwindcss\/|@\/components\/ui|shadcn|tailwind-merge)|@import\s+['"]tailwindcss|@tailwind\s+(?:base|components|utilities)\b)/i;
const TAILWIND_CLASS_RE = /\b(?:bg|text|border)-(?:indigo|slate|blue|sky)-\d+\b/;

function walkFiles(dir, allowedExts, rootDir, out = []) {
	if (!fs.existsSync(dir)) return out;
	const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
	for (const entry of entries) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			walkFiles(full, allowedExts, rootDir, out);
		} else if (entry.isFile() && allowedExts.has(path.extname(entry.name).toLowerCase())) {
			const rel = path.relative(rootDir, full).split(path.sep).join('/');
			out.push({ full, rel });
		}
	}
	return out;
}

function hexToRgb(hex) {
	const raw = hex.slice(1);
	if (raw.length === 3 || raw.length === 4) {
		return [
			parseInt(raw[0] + raw[0], 16) / 255,
			parseInt(raw[1] + raw[1], 16) / 255,
			parseInt(raw[2] + raw[2], 16) / 255
		];
	}
	if (raw.length === 6 || raw.length === 8) {
		return [
			parseInt(raw.slice(0, 2), 16) / 255,
			parseInt(raw.slice(2, 4), 16) / 255,
			parseInt(raw.slice(4, 6), 16) / 255
		];
	}
	return null;
}

function rgbToHsl(r, g, b) {
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	if (max === min) return [0, 0, l * 100];
	const d = max - min;
	const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
	let h;
	if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
	else if (max === g) h = ((b - r) / d + 2) * 60;
	else h = ((r - g) / d + 4) * 60;
	return [h, s * 100, l * 100];
}

function isBannedBlueHsl(h, s) {
	const hue = ((h % 360) + 360) % 360;
	return hue >= 180 && hue <= 260 && s > 12;
}

function parseFuncColorToHsl(fnName, argsStr) {
	const parts = argsStr
		.split(/[,\s/]+/)
		.map((p) => p.trim())
		.filter(Boolean);
	if (parts.length < 3) return null;

	const lower = fnName.toLowerCase();
	if (lower === 'rgb' || lower === 'rgba') {
		const nums = parts.slice(0, 3).map((p) => {
			if (p.endsWith('%')) return (parseFloat(p) / 100);
			return parseFloat(p) / 255;
		});
		if (nums.some((n) => !Number.isFinite(n))) return null;
		return rgbToHsl(nums[0], nums[1], nums[2]);
	}
	if (lower === 'hsl' || lower === 'hsla') {
		let h = parseFloat(parts[0]);
		if (parts[0].endsWith('rad')) h = (h * 180) / Math.PI;
		else if (parts[0].endsWith('turn')) h = h * 360;
		else if (parts[0].endsWith('grad')) h = h * 0.9;
		const s = parseFloat(parts[1]);
		const l = parseFloat(parts[2]);
		if (![h, s, l].every(Number.isFinite)) return null;
		return [h, s, l];
	}
	return null;
}

function checkRadiusViolation(valueStr, allow50Pct) {
	const tokens = valueStr
		.replace(/\/+/g, ' ')
		.trim()
		.split(/\s+/)
		.filter(Boolean);
	for (const tok of tokens) {
		if (tok === '0' || tok === 'inherit' || tok === 'initial' || tok === 'unset') continue;
		const m = /^(-?\d*\.?\d+)([a-z%]+)$/i.exec(tok);
		if (!m) {
			return `unrecognised border-radius token "${tok}"`;
		}
		const val = parseFloat(m[1]);
		const unit = m[2].toLowerCase();
		if (val === 0) continue;
		if (unit === '%') {
			if (allow50Pct && val === 50) continue;
			return `border-radius "${tok}" exceeds 2px (50% allowed only under src/lib/components/markers/)`;
		}
		let px;
		if (unit === 'px') px = val;
		else if (unit === 'rem' || unit === 'em') px = val * 16;
		else if (unit === 'pt') px = val * (96 / 72);
		else if (unit === 'mm') px = val * (96 / 25.4);
		else if (unit === 'cm') px = val * (96 / 2.54);
		else if (unit === 'in') px = val * 96;
		else return `border-radius "${tok}" uses unit "${unit}" (cannot guarantee <= 2px)`;
		if (px > 2 + 1e-6) {
			return `border-radius "${tok}" (${px.toFixed(2)}px) exceeds 2px`;
		}
	}
	return null;
}

function checkD2(rootDir, findings) {
	const designPath = path.join(rootDir, 'DESIGN.md');
	const tokensPath = path.join(rootDir, 'src', 'lib', 'styles', 'tokens.css');
	if (!fs.existsSync(designPath) || !fs.existsSync(tokensPath)) return;

	const designText = fs.readFileSync(designPath, 'utf8');
	const tokensText = fs.readFileSync(tokensPath, 'utf8');

	// All 6-digit hexes in DESIGN.md minus the banned cream + terracotta pair
	const designHexes = new Set(
		(designText.match(/#[0-9A-Fa-f]{6}\b/g) ?? []).map((h) => h.toUpperCase())
	);
	for (const excluded of BANNED_CREAM_TERRACOTTA) designHexes.delete(excluded);

	// Token -> hex pairs from DESIGN.md §2.1 table
	const designPairs = new Map();
	const s21Match = designText.match(/^###\s+2\.1\b[\s\S]*?(?=^###\s+2\.2\b|\Z)/m);
	if (s21Match) {
		for (const m of s21Match[0].matchAll(/\|\s*`(--[a-z0-9-]+)`\s*\|\s*`(#[0-9A-Fa-f]{6})`\s*\|/g)) {
			designPairs.set(m[1], m[2].toUpperCase());
		}
	}

	const tokensHexes = new Set(
		(tokensText.match(/#[0-9A-Fa-f]{6}\b/g) ?? []).map((h) => h.toUpperCase())
	);
	const tokensPairs = new Map();
	const tokenLineMap = new Map();
	const tokenLines = tokensText.split(/\r?\n/);
	tokenLines.forEach((lineText, idx) => {
		const m = /(--[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})\b/.exec(lineText);
		if (m) {
			tokensPairs.set(m[1], m[2].toUpperCase());
			tokenLineMap.set(m[1], idx + 1);
		}
	});

	for (const h of [...designHexes].sort()) {
		if (!tokensHexes.has(h)) {
			findings.push({
				file: 'src/lib/styles/tokens.css',
				line: 1,
				rule: 'D2',
				message: `missing hex ${h} from DESIGN.md`
			});
		}
	}
	for (const h of [...tokensHexes].sort()) {
		if (!designHexes.has(h)) {
			findings.push({
				file: 'src/lib/styles/tokens.css',
				line: 1,
				rule: 'D2',
				message: `extra hex ${h} not present in DESIGN.md`
			});
		}
	}
	for (const [token, expectedHex] of designPairs.entries()) {
		const actualHex = tokensPairs.get(token);
		if (!actualHex) {
			findings.push({
				file: 'src/lib/styles/tokens.css',
				line: 1,
				rule: 'D2',
				message: `missing token ${token} (${expectedHex}) from DESIGN.md §2.1`
			});
		} else if (actualHex !== expectedHex) {
			findings.push({
				file: 'src/lib/styles/tokens.css',
				line: tokenLineMap.get(token) ?? 1,
				rule: 'D2',
				message: `token ${token} is ${actualHex}, expected ${expectedHex} per DESIGN.md §2.1`
			});
		}
	}
}

export function verifyDesign(rootDir = defaultRoot) {
	const findings = [];
	const files = [
		...walkFiles(path.join(rootDir, 'src'), SRC_EXTS, rootDir),
		...walkFiles(path.join(rootDir, 'static'), STATIC_EXTS, rootDir)
	];

	checkD2(rootDir, findings);

	for (const { full, rel } of files) {
		const text = fs.readFileSync(full, 'utf8');
		const lines = text.split(/\r?\n/);
		const ext = path.extname(rel).toLowerCase();
		const base = path.basename(rel);

		const isTokensCss = rel === 'src/lib/styles/tokens.css';
		const isFontsCss = rel === 'src/lib/styles/fonts.css';
		const isMarkerFile = rel.startsWith('src/lib/components/markers/');
		const isTooltipOrPopover = /(Tooltip|Popover)/.test(base);

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const lineNo = i + 1;

			// D1 & D5: hex colour literals
			for (const m of line.matchAll(HEX_LITERAL_RE)) {
				const hex = m[0];
				if (!isTokensCss) {
					findings.push({
						file: rel,
						line: lineNo,
						rule: 'D1',
						message: `raw colour literal ${hex} outside src/lib/styles/tokens.css`
					});
				}
				const rgb = hexToRgb(hex);
				if (rgb) {
					const [h, s] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
					if (isBannedBlueHsl(h, s)) {
						findings.push({
							file: rel,
							line: lineNo,
							rule: 'D5',
							message: `banned blue colour ${hex} (HSL hue ${h.toFixed(1)}°, sat ${s.toFixed(1)}%)`
						});
					}
				}
			}

			// D1 & D5: rgb()/rgba()/hsl()/hsla() literals
			for (const m of line.matchAll(FUNC_COLOR_RE)) {
				const fullMatch = m[0];
				if (!isTokensCss) {
					findings.push({
						file: rel,
						line: lineNo,
						rule: 'D1',
						message: `raw colour function "${fullMatch}" outside src/lib/styles/tokens.css`
					});
				}
				const hsl = parseFuncColorToHsl(m[1], m[2]);
				if (hsl && isBannedBlueHsl(hsl[0], hsl[1])) {
					findings.push({
						file: rel,
						line: lineNo,
						rule: 'D5',
						message: `banned blue colour "${fullMatch}" (HSL hue ${hsl[0].toFixed(1)}°, sat ${hsl[1].toFixed(1)}%)`
					});
				}
			}

			// D3: font-family declarations
			if (!isTokensCss && !isFontsCss) {
				for (const m of line.matchAll(FONT_FAMILY_RE)) {
					const val = m[1].trim();
					if (!/^var\(--font-[a-z0-9-]+\)$/i.test(val)) {
						findings.push({
							file: rel,
							line: lineNo,
							rule: 'D3',
							message: `font-family must use var(--font-…), got "${val}"`
						});
					}
				}
			}

			// D4: banned font names anywhere
			const bannedFont = BANNED_FONTS_RE.exec(line);
			if (bannedFont) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'D4',
					message: `banned font name "${bannedFont[0]}"`
				});
			}

			// D6: border-radius > 2px
			for (const m of line.matchAll(BORDER_RADIUS_RE)) {
				const err = checkRadiusViolation(m[1], isMarkerFile);
				if (err) {
					findings.push({ file: rel, line: lineNo, rule: 'D6', message: err });
				}
			}

			// D7: backdrop-filter
			if (BACKDROP_FILTER_RE.test(line)) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'D7',
					message: 'backdrop-filter is banned by DESIGN.md §4/§10'
				});
			}

			// D8: box-shadow (allowed only in *Tooltip* / *Popover* files)
			if (!isTooltipOrPopover && BOX_SHADOW_RE.test(line)) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'D8',
					message: 'box-shadow is allowed only in Tooltip or Popover files'
				});
			}

			// D9: emoji in .svelte, .html, .svg
			if (EMOJI_EXTS.has(ext)) {
				const em = EMOJI_RE.exec(line);
				if (em) {
					findings.push({
						file: rel,
						line: lineNo,
						rule: 'D9',
						message: `emoji "${em[0]}" is banned by DESIGN.md §7/§10`
					});
				}
			}

			// D10: text-transform: uppercase
			if (UPPERCASE_RE.test(line)) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'D10',
					message: 'text-transform: uppercase is banned by DESIGN.md §3.2/§10'
				});
			}

			// D11: Tailwind / shadcn imports or banned utility classes
			if (TAILWIND_IMPORT_RE.test(line)) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'D11',
					message: 'Tailwind or shadcn import is banned'
				});
			}
			const twClass = TAILWIND_CLASS_RE.exec(line);
			if (twClass) {
				findings.push({
					file: rel,
					line: lineNo,
					rule: 'D11',
					message: `banned Tailwind palette class "${twClass[0]}"`
				});
			}
		}
	}

	return findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
	const targetRoot = process.argv[2] ? path.resolve(process.argv[2]) : defaultRoot;
	const findings = verifyDesign(targetRoot);
	for (const f of findings) {
		console.log(`${f.file}:${f.line}: ${f.rule}: ${f.message}`);
	}
	if (findings.length > 0) {
		process.exit(1);
	}
	console.log('verify_design: OK (0 findings across rules D1–D11)');
}
