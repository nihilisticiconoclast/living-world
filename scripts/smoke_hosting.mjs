/**
 * Hosting smoke test for P0-12 (zero external dependencies).
 *
 * Usage:
 *   node scripts/smoke_hosting.mjs <base-url>
 *
 * Examples:
 *   node scripts/smoke_hosting.mjs http://localhost:4173/living-world
 *   node scripts/smoke_hosting.mjs https://nihilisticiconoclast.github.io/living-world
 *
 * Exits 0 if all applicable checks pass, non-zero otherwise.
 */

import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const smokeDir = path.join(repoRoot, 'static', '_smoke');

const rawBase = process.argv[2];
if (!rawBase) {
	console.error('Usage: node scripts/smoke_hosting.mjs <base-url>');
	process.exit(2);
}

const baseUrl = rawBase.replace(/\/+$/, '');
const parsedBase = new URL(baseUrl + '/');
const hasBasePath = parsedBase.pathname !== '/';

const pmtilesSize = fs.statSync(path.join(smokeDir, 'tiny.pmtiles')).size;
const parquetSize = fs.statSync(path.join(smokeDir, 'tiny.parquet')).size;

/**
 * Raw HTTP/HTTPS request without transparent gzip decompression so Check 7
 * observes the exact wire bytes and Content-Encoding header.
 */
function rawRequest(urlStr, { method = 'GET', headers = {}, maxRedirects = 3 } = {}) {
	return new Promise((resolve, reject) => {
		const url = new URL(urlStr);
		const client = url.protocol === 'https:' ? https : http;
		const req = client.request(
			url,
			{
				method,
				headers: {
					'User-Agent': 'living-world-smoke/1.0',
					...headers
				}
			},
			(res) => {
				if (
					res.statusCode &&
					[301, 302, 307, 308].includes(res.statusCode) &&
					res.headers.location &&
					maxRedirects > 0
				) {
					res.resume();
					const nextUrl = new URL(res.headers.location, url).toString();
					resolve(
						rawRequest(nextUrl, {
							method,
							headers,
							maxRedirects: maxRedirects - 1
						})
					);
					return;
				}
				const chunks = [];
				res.on('data', (chunk) => chunks.push(chunk));
				res.on('end', () => {
					resolve({
						status: res.statusCode ?? 0,
						headers: res.headers,
						body: Buffer.concat(chunks)
					});
				});
			}
		);
		req.on('error', reject);
		req.setTimeout(15000, () => {
			req.destroy(new Error(`Request timed out: ${urlStr}`));
		});
		req.end();
	});
}

const results = [];

function record(num, check, expected, observed, status) {
	results.push({ num, check, expected, observed, status });
}

// 1. GET <base>/ -> 200, HTML
{
	const res = await rawRequest(`${baseUrl}/`);
	const ct = String(res.headers['content-type'] ?? '');
	const pass = res.status === 200 && ct.toLowerCase().includes('text/html');
	record(
		1,
		'GET <base>/',
		'200, text/html',
		`${res.status}, ${ct || '(no content-type)'}, ${res.body.length} B`,
		pass ? 'PASS' : 'FAIL'
	);
}

// 2. GET <base>/_smoke/tiny.pmtiles with Range: bytes=0-126 -> 206, Content-Range, 127 B, PMTiles magic
{
	const res = await rawRequest(`${baseUrl}/_smoke/tiny.pmtiles`, {
		headers: { Range: 'bytes=0-126' }
	});
	const cr = String(res.headers['content-range'] ?? '');
	const expectedCr = `bytes 0-126/${pmtilesSize}`;
	const magic = res.body.subarray(0, 7).toString('ascii');
	const pass =
		res.status === 206 && cr === expectedCr && res.body.length === 127 && magic === 'PMTiles';
	record(
		2,
		'Range bytes=0-126 (pmtiles)',
		`206, ${expectedCr}, 127 B, PMTiles`,
		`${res.status}, ${cr || '(none)'}, ${res.body.length} B, magic=${JSON.stringify(magic)}`,
		pass ? 'PASS' : 'FAIL'
	);
}

// 3. Suffix range: Range: bytes=-16 on tiny.pmtiles -> 206, 16 B
{
	const res = await rawRequest(`${baseUrl}/_smoke/tiny.pmtiles`, {
		headers: { Range: 'bytes=-16' }
	});
	const cr = String(res.headers['content-range'] ?? '');
	const pass = res.status === 206 && res.body.length === 16;
	record(
		3,
		'Suffix range bytes=-16 (pmtiles)',
		'206, 16 B',
		`${res.status}, ${cr || '(none)'}, ${res.body.length} B`,
		pass ? 'PASS' : 'FAIL'
	);
}

// 4. Last 8 bytes of tiny.parquet (explicit start-end range) -> 206, ends with PAR1
{
	const start = parquetSize - 8;
	const end = parquetSize - 1;
	const res = await rawRequest(`${baseUrl}/_smoke/tiny.parquet`, {
		headers: { Range: `bytes=${start}-${end}` }
	});
	const cr = String(res.headers['content-range'] ?? '');
	const expectedCr = `bytes ${start}-${end}/${parquetSize}`;
	const tail = res.body.subarray(Math.max(0, res.body.length - 4)).toString('ascii');
	const pass = res.status === 206 && cr === expectedCr && res.body.length === 8 && tail === 'PAR1';
	record(
		4,
		`Last 8 bytes bytes=${start}-${end} (parquet)`,
		`206, ${expectedCr}, 8 B, ends PAR1`,
		`${res.status}, ${cr || '(none)'}, ${res.body.length} B, tail=${JSON.stringify(tail)}`,
		pass ? 'PASS' : 'FAIL'
	);
}

// 5. HEAD both files -> Content-Length equals committed file size exactly
{
	const r1 = await rawRequest(`${baseUrl}/_smoke/tiny.pmtiles`, { method: 'HEAD' });
	const r2 = await rawRequest(`${baseUrl}/_smoke/tiny.parquet`, { method: 'HEAD' });
	const cl1 = Number(r1.headers['content-length']);
	const cl2 = Number(r2.headers['content-length']);
	const pass = r1.status === 200 && r2.status === 200 && cl1 === pmtilesSize && cl2 === parquetSize;
	record(
		5,
		'HEAD Content-Length (both)',
		`200, pmtiles=${pmtilesSize}, parquet=${parquetSize}`,
		`pmtiles=${r1.status}/${r1.headers['content-length'] ?? 'none'}, parquet=${r2.status}/${r2.headers['content-length'] ?? 'none'}`,
		pass ? 'PASS' : 'FAIL'
	);
}

// 6. Content-Type of _smoke/tiny.wasm -> application/wasm
{
	const res = await rawRequest(`${baseUrl}/_smoke/tiny.wasm`, { method: 'HEAD' });
	const ct = String(res.headers['content-type'] ?? '');
	const pass = res.status === 200 && ct.toLowerCase().startsWith('application/wasm');
	record(
		6,
		'Content-Type (_smoke/tiny.wasm)',
		'200, application/wasm',
		`${res.status}, ${ct || '(none)'}`,
		pass ? 'PASS' : 'FAIL'
	);
}

// 7. Range + Accept-Encoding: gzip -> report Content-Encoding and byte length
{
	const res = await rawRequest(`${baseUrl}/_smoke/tiny.pmtiles`, {
		headers: { Range: 'bytes=0-126', 'Accept-Encoding': 'gzip' }
	});
	const ce = String(res.headers['content-encoding'] ?? 'none');
	const cr = String(res.headers['content-range'] ?? 'none');
	const pass = res.status === 206 && ce === 'none' && res.body.length === 127;
	record(
		7,
		'Range + Accept-Encoding: gzip',
		'206, Content-Encoding=none, 127 B',
		`${res.status}, Content-Encoding=${ce}, Content-Range=${cr}, ${res.body.length} B`,
		pass ? 'PASS' : 'FAIL'
	);
}

// 8. Wrong case _smoke/case.txt -> 404 on Pages (record local behaviour)
{
	const res = await rawRequest(`${baseUrl}/_smoke/case.txt`);
	const pass = res.status === 404;
	record(
		8,
		'Wrong case (_smoke/case.txt)',
		'404 (case-sensitive)',
		`${res.status}, ${res.body.length} B`,
		pass ? 'PASS' : 'FAIL'
	);
}

// 9. Without base path: GET /_smoke/tiny.pmtiles -> 404
{
	if (!hasBasePath) {
		record(
			9,
			'Root path without base (/_smoke/tiny.pmtiles)',
			'404 (skipped: no base path)',
			'N/A (base URL has no subpath)',
			'SKIP'
		);
	} else {
		const res = await rawRequest(`${parsedBase.origin}/_smoke/tiny.pmtiles`);
		const pass = res.status === 404;
		record(
			9,
			'Root path without base (/_smoke/tiny.pmtiles)',
			'404',
			`${res.status}, ${res.body.length} B`,
			pass ? 'PASS' : 'FAIL'
		);
	}
}

// 10. The SvelteKit build (not a Jekyll rendering of the branch) is what's served.
//     Added in review: lesson LW-7, when two deployments raced and Jekyll won.
{
	const res = await rawRequest(`${baseUrl.replace(/\/$/, '')}/_app/version.json`);
	let hasVersion = false;
	try {
		hasVersion = typeof JSON.parse(res.body.toString('utf8')).version === 'string';
	} catch {
		hasVersion = false;
	}
	const pass = res.status === 200 && hasVersion;
	record(
		10,
		'SvelteKit build is live (<base>/_app/version.json)',
		'200, JSON with "version"',
		`${res.status}, ${hasVersion ? 'version present' : 'no version JSON'}`,
		pass ? 'PASS' : 'FAIL'
	);
}

console.log(`Target: ${baseUrl}`);
console.log('');
console.log('| # | Check | Expected | Observed | Result |');
console.log('|---:|---|---|---|---|');
for (const r of results) {
	console.log(`| ${r.num} | ${r.check} | ${r.expected} | ${r.observed} | ${r.status} |`);
}

const failures = results.filter((r) => r.status === 'FAIL');
console.log('');
console.log(
	`Summary: ${results.filter((r) => r.status === 'PASS').length} PASS, ${failures.length} FAIL, ${results.filter((r) => r.status === 'SKIP').length} SKIP`
);

process.exit(failures.length > 0 ? 1 : 0);
