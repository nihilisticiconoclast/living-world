#!/usr/bin/env node
/**
 * Act III's map linework and place names, worked out once here so the reader's browser doesn't have to.
 *
 *   npm ci && npm install --prefix pipeline/raw/places all-the-cities@3.1.0
 *   python3 -I pipeline/plates/make.py relief     # writes src/lib/data/reliefs.json, which this reads
 *   node pipeline/atlas.mjs [--check]
 *
 * Writes
 *   static/data/atlas_outlines.json  coasts, borders and grid lines for each painted relief map, as SVG
 *                                    paths in that picture's own pixels (Natural Earth, public domain)
 *   src/lib/data/places.json         towns: [name, longitude, latitude, people], biggest first (GeoNames,
 *                                    CC BY 4.0, through the all-the-cities package). "printed" are the ones
 *                                    named on the map; "listed" only turn up when the hole covers them
 * and the outlines' entry in static/data/MANIFEST.json. --check exits 1 if either file would change.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoAzimuthalEqualArea, geoEqualEarth, geoGraticule, geoMercator, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const CITIES_SHA256 = '24284582eb1844c783b5065b380e97ecf803dab19f9efdbc3d1a7a9d286a97ab';
const RENAMED = {
	'Gasteiz / Vitoria': 'Vitoria-Gasteiz',
	'Donostia / San Sebastián': 'San Sebastián',
	'Marburg an der Lahn': 'Marburg',
	'Frankfurt (Oder)': 'Frankfurt an der Oder',
	'Biel/Bienne': 'Biel',
	Luzern: 'Lucerne',
	'Sankt Gallen': 'St Gallen',
	Peć: 'Peja',
	'Klagenfurt am Wörthersee': 'Klagenfurt',
	'Castelló de la Plana': 'Castellón',
	Padova: 'Padua',
	Siracusa: 'Syracuse',
	Dunkerque: 'Dunkirk',
	Kortrijk: 'Courtrai',
	Irákleion: 'Heraklion'
};
// Rows whose population or class is plainly wrong in GeoNames.
const NOT_TOWNS = new Set(['Saint Peters', 'Parádsasvár', 'Saint-Quentin-en-Yvelines', 'Lido di Ostia']);
const LEAST_PEOPLE = 45_000;
const SUBURB_KM = 24; // nearer than this to a bigger town counts as part of it
const fail = (message) => {
	console.error(`ERROR: ${message}`);
	process.exit(1);
};

// Name as printed = GeoNames' own spelling, where they differ. The country settles namesakes.
const TOWNS = {
	GB: `London Birmingham Manchester Leeds Liverpool Sheffield Bristol Newcastle=Newcastle_upon_Tyne Nottingham Leicester
		Coventry Stoke-on-Trent Derby Wolverhampton Hull=Kingston_upon_Hull Bradford Sunderland Plymouth Southampton Portsmouth
		Brighton Norwich Ipswich Cambridge Peterborough Northampton Milton_Keynes Luton Oxford Reading Swindon Gloucester
		Cheltenham Worcester Hereford Shrewsbury Telford Stafford Chester Preston Blackpool Carlisle Lancaster York Harrogate
		Scarborough Middlesbrough Durham Lincoln Doncaster Grimsby Exeter Torquay Truro Penzance Bournemouth Salisbury Bath
		Taunton Canterbury Dover Hastings Southend=Southend-on-Sea Colchester King’s_Lynn=King's_Lynn Boston Mansfield Rugby Warwick
		Cardiff Swansea Newport Wrexham Aberystwyth Bangor Edinburgh Glasgow Aberdeen Dundee Inverness Perth Stirling Dumfries
		Fort_William Oban Belfast Derry`,
	IE: 'Dublin Cork Galway=Gaillimh Limerick=Luimneach Waterford Sligo Kilkenny Tralee',
	FR: `Paris Marseille Lyon Toulouse Nice Nantes Strasbourg Montpellier Bordeaux Lille Rennes Reims Le_Havre Dijon Grenoble Angers
		Brest Le_Mans Amiens Tours Limoges Clermont-Ferrand Orléans Rouen Caen Nancy Metz Perpignan Calais Poitiers La_Rochelle
		Pau Bayonne Troyes Ajaccio Avignon`,
	BE: 'Brussels Antwerp=Antwerpen Ghent=Gent Bruges=Brugge Liège Charleroi',
	NL: 'Amsterdam Rotterdam The_Hague Utrecht Eindhoven Groningen Maastricht Arnhem',
	LU: 'Luxembourg',
	DE: `Berlin Hamburg Munich Cologne=Köln Frankfurt=Frankfurt_am_Main Stuttgart Dortmund Bremen Hanover=Hannover Leipzig Dresden
		Nuremberg=Nürnberg Kiel Rostock Freiburg Kassel Erfurt Regensburg Münster Lübeck Magdeburg Saarbrücken Würzburg Bonn`,
	CH: 'Zurich=Zürich Geneva=Genève Basel Bern',
	AT: 'Vienna Graz Linz Salzburg Innsbruck',
	ES: `Madrid Barcelona Valencia Seville=Sevilla Zaragoza Málaga Murcia Palma Bilbao Valladolid Vigo A_Coruña Granada Oviedo
		Pamplona Santander Burgos Salamanca León Córdoba Almería`,
	PT: 'Lisbon Porto Coimbra Faro Braga',
	IT: `Rome Milan Naples Turin Palermo Genoa Bologna Florence Bari Catania Venice Verona Trieste Perugia Cagliari Pescara Pisa
		Ancona Salerno`,
	PL: 'Warsaw Kraków Łódź Wrocław Poznań Gdańsk Szczecin Lublin Białystok Katowice Rzeszów Olsztyn Toruń',
	CZ: 'Prague Brno Ostrava Plzeň=Pilsen',
	SK: 'Bratislava Košice',
	HU: 'Budapest Debrecen Szeged Pécs Győr',
	SI: 'Ljubljana',
	HR: 'Zagreb Split Rijeka Osijek',
	BA: 'Sarajevo Banja_Luka',
	RS: 'Belgrade Novi_Sad Niš',
	ME: 'Podgorica',
	AL: 'Tirana',
	MK: 'Skopje',
	BG: 'Sofia Plovdiv Varna Burgas',
	RO: 'Bucharest Cluj-Napoca Timișoara=Timişoara Iași=Iaşi Constanța=Constanţa Brașov=Braşov Craiova Sibiu Oradea',
	MD: 'Chișinău=Chisinau',
	GR: 'Athens Thessaloniki=Thessaloníki Patras=Pátra Larissa=Lárisa Ioannina=Ioánnina',
	TR: 'Istanbul Izmir=İzmir Bursa Ankara Edirne',
	DK: 'Copenhagen Aarhus=Århus Odense Aalborg=Aalborg Esbjerg',
	SE: 'Stockholm Gothenburg=Göteborg Malmö Uppsala Linköping Örebro Jönköping Karlstad Kalmar Sundsvall Umeå',
	NO: 'Oslo Bergen Stavanger Trondheim Kristiansand Ålesund',
	FI: 'Helsinki Tampere Turku Vaasa',
	EE: 'Tallinn Tartu',
	LV: 'Riga Liepāja',
	LT: 'Vilnius Kaunas Klaipėda',
	BY: 'Minsk Brest Hrodna',
	UA: 'Kyiv Lviv Odesa=Odessa Vinnytsia Chernivtsi',
	RU: 'Kaliningrad St_Petersburg=Saint_Petersburg Pskov',
	IS: 'Reykjavík',
	DZ: 'Algiers Oran Constantine',
	TN: 'Tunis Sfax',
	MA: 'Tangier'
};

function places() {
	const dir = join(ROOT, 'pipeline/raw/places/node_modules/all-the-cities');
	let bytes;
	try {
		bytes = readFileSync(join(dir, 'cities.pbf'));
	} catch {
		fail('all-the-cities is not installed; see the top of this file');
	}
	const got = createHash('sha256').update(bytes).digest('hex');
	if (got !== CITIES_SHA256) fail(`cities.pbf has SHA-256 ${got}, expected ${CITIES_SHA256}`);
	const all = createRequire(import.meta.url)(dir);
	const out = [];
	const missing = [];
	for (const [country, list] of Object.entries(TOWNS)) {
		const here = all.filter((c) => c.country === country);
		for (const item of list.trim().split(/\s+/)) {
			const [name, lookup = name] = item.split('=').map((s) => s.replaceAll('_', ' '));
			const hit = here.filter((c) => c.name === lookup).sort((a, b) => b.population - a.population)[0];
			if (!hit) missing.push(`${lookup} (${country})`);
			else out.push([name, +hit.loc.coordinates[0].toFixed(3), +hit.loc.coordinates[1].toFixed(3), hit.population]);
		}
	}
	if (missing.length) fail(`not in GeoNames under this spelling: ${missing.join(', ')}`);

	// Then every other town on the home sheet that is big enough, unless it is a suburb of one already in.
	// These are never printed on the map, only listed when the hole covers them, in their own spelling.
	const { home } = read('src/lib/data/reliefs.json');
	const sheet = geoAzimuthalEqualArea().rotate([-home.centre[0], -home.centre[1]]).scale(home.scale).translate([home.x, home.y]);
	const known = [...out];
	const more = [];
	const rest = all
		.filter((c) => c.population >= LEAST_PEOPLE && /^PPL(A\d?|C)?$/.test(c.featureCode) && !NOT_TOWNS.has(c.name))
		.sort((a, b) => b.population - a.population || (a.name < b.name ? -1 : 1));
	for (const c of rest) {
		const [lon, lat] = c.loc.coordinates;
		if (lon < -40 || lon > 60 || lat < 25) continue;
		const [x, y] = sheet([lon, lat]);
		if (x < 0 || x > home.width || y < 0 || y > home.height) continue;
		if (known.some((o) => km(o[1], o[2], lon, lat) < SUBURB_KM)) continue;
		const town = [plain(c.name), +lon.toFixed(3), +lat.toFixed(3), c.population];
		known.push(town);
		more.push(town);
	}
	const biggest = (a, b) => b[3] - a[3] || (a[0] < b[0] ? -1 : 1);
	return { printed: out.sort(biggest), listed: more.sort(biggest) };
}

/** GeoNames gives some towns two names, a river or an old spelling. Keep the one an English reader would know. */
function plain(name) {
	return (RENAMED[name] ?? name)
		.replace(/ \(.*\)$/, '')
		.replaceAll('ş', 'ș')
		.replaceAll('ţ', 'ț')
		.replaceAll("'", '’');
}

function km(lon1, lat1, lon2, lat2) {
	const r = Math.PI / 180;
	const h = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function outlines() {
	const reliefs = read('src/lib/data/reliefs.json');
	const atlas = { 50: read('node_modules/world-atlas/countries-50m.json'), 10: read('node_modules/world-atlas/countries-10m.json') };
	const sheets = {
		world: [geoEqualEarth(), 50, [30, 30], 1.6],
		home: [geoAzimuthalEqualArea().rotate([-reliefs.home.centre[0], -reliefs.home.centre[1]]), 10, [5, 5], 2.4],
		mercator: [geoMercator().rotate([-reliefs.mercator.centre[0], 0]).center([0, reliefs.mercator.centre[1]]), 10, [5, 5], 2.4]
	};
	const out = { grain: `one string = the coast, borders or grid within one ${CELL} px square, as an SVG path in the pixels of static/plates/relief-<sheet>.webp` };
	for (const [name, [projection, scale, step, least]] of Object.entries(sheets)) {
		const r = reliefs[name];
		const pad = 12;
		projection.scale(r.scale).translate([r.x, r.y]).precision(0.4);
		projection.clipExtent([[-pad, -pad], [r.width + pad, r.height + pad]]);
		const topology = atlas[scale];
		const land = feature(topology, topology.objects.land);
		const keep = name === 'world' ? withoutAntarctica(topology) : land;
		out[name] = {
			coast: thin(projection, keep, least, 3),
			borders: thin(projection, mesh(topology, topology.objects.countries, (a, b) => a !== b), least),
			grid: thin(projection, name === 'world' ? worldGrid(step) : geoGraticule().step(step).extent([[-180, -80], [180, 84]])(), 6)
		};
	}
	return out;
}

/** The world's grid, closed off at 180 degrees on both sides, and at the sheet's top and foot. */
function worldGrid(step) {
	const grid = geoGraticule().step(step).extent([[-180, -60], [180, 84]])();
	const edge = 180 - 1e-6;
	const side = (lon) => Array.from({ length: 73 }, (_, i) => [lon, -60 + i * 2]);
	const across = (lat) => Array.from({ length: 73 }, (_, i) => [-edge + (i * 2 * edge) / 72, lat]);
	return { type: 'MultiLineString', coordinates: [...grid.coordinates, side(-edge), side(edge), across(-60), across(84)] };
}

/** The world sheet stops at 60 degrees south, as the relief does. */
function withoutAntarctica(topology) {
	const countries = topology.objects.countries.geometries.filter((g) => g.id !== '010');
	return { type: 'GeometryCollection', geometries: [mesh(topology, { type: 'GeometryCollection', geometries: countries }, (a, b) => a === b)] };
}

/**
 * Lines are cut into pieces no more than this many pixels across, and those that lie together make one path. A
 * browser paints a map a tile at a time, and reads the whole of every path that touches the tile. With the coast in
 * one piece it read all of Europe for each, which froze the page for 700 ms at the start of a flight.
 */
const CELL = 150;

/** Half pixels, relative steps, no step shorter than `least`, no island under `island` pixels across. */
function thin(projection, geometry, least, island = 0) {
	const cells = new Map();
	const span = (points, i) => Math.max(...points.map((p) => p[i])) - Math.min(...points.map((p) => p[i]));
	const put = (piece) => {
		let [px, py] = piece[0];
		let d = `M${px} ${py}`;
		for (const [x, y] of piece.slice(1)) {
			d += `l${x - px} ${y - py}`.replace(' -', '-');
			[px, py] = [x, y];
		}
		const at = [0, 1].map((i) => Math.floor((Math.min(...piece.map((p) => p[i])) + span(piece, i) / 2) / CELL));
		const key = at.map((v) => String(v + 50).padStart(3, '0')).join();
		cells.set(key, (cells.get(key) ?? '') + d);
	};
	let line = null;
	const flush = (closed) => {
		if (line && line.length > (closed ? 2 : 1) && Math.max(span(line, 0), span(line, 1)) >= island) {
			if (closed) line.push(line[0]);
			let piece = [line[0]];
			for (const point of line.slice(1)) {
				const longer = [...piece, point];
				if (piece.length > 1 && Math.max(span(longer, 0), span(longer, 1)) > CELL) {
					put(piece);
					piece = [piece.at(-1), point];
				} else piece = longer;
			}
			put(piece);
		}
		line = null;
	};
	const round = (v) => Math.round(v * 2) / 2;
	// geoPath with a context: the simplest way to see the projected, clipped lines.
	const context = {
		moveTo(x, y) {
			flush(false);
			line = [[round(x), round(y)]];
		},
		lineTo(x, y) {
			const p = [round(x), round(y)];
			const last = line.at(-1);
			if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= least) line.push(p);
		},
		closePath() {
			flush(true);
		},
		arc() {}
	};
	geoPath(projection, context)(geometry);
	flush(false);
	return [...cells].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, d]) => d);
}

function manifest(file, data) {
	const path = join(ROOT, 'static/data/MANIFEST.json');
	const m = JSON.parse(readFileSync(path, 'utf8'));
	const sha256 = createHash('sha256').update(data).digest('hex');
	const old = m.files.find((f) => f.file === file);
	if (old?.sha256 === sha256) return;
	const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
	const entry = {
		file,
		sha256,
		bytes: Buffer.byteLength(data),
		script: 'pipeline/atlas.mjs',
		commit,
		source: { title: 'Natural Earth, through world-atlas', doi: 'none (public domain, naturalearthdata.com)', version: '2.0.2', license: 'public domain' },
		grain: read('static/data/' + file).grain
	};
	m.files = [...m.files.filter((f) => f.file !== file), entry].sort((a, b) => (a.file < b.file ? -1 : 1));
	writeFileSync(path, JSON.stringify(m, null, 2) + '\n');
}

const check = process.argv.includes('--check');
const files = {
	'static/data/atlas_outlines.json': JSON.stringify(outlines()) + '\n',
	'src/lib/data/places.json': `{\n${Object.entries(places())
		.map(([k, list]) => `"${k}": [\n${list.map((p) => JSON.stringify(p)).join(',\n')}\n]`)
		.join(',\n')}\n}\n`
};
let wrong = 0;
for (const [path, data] of Object.entries(files)) {
	if (check) {
		let same = false;
		try {
			same = readFileSync(join(ROOT, path), 'utf8') === data;
		} catch {}
		wrong += same ? 0 : 1;
		console.log(`${same ? 'identical' : 'DIFFERENT'}  ${path}`);
	} else {
		writeFileSync(join(ROOT, path), data);
		console.log(`${Buffer.byteLength(data).toLocaleString('en-GB').padStart(9)} B  ${path}`);
	}
}
if (!check) manifest('atlas_outlines.json', files['static/data/atlas_outlines.json']);
process.exit(wrong ? 1 : 0);
