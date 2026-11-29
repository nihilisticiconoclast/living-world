import {
	geoArea,
	geoAzimuthalEqualArea,
	geoPath,
	geoRotation,
	type GeoProjection
} from 'd3-geo';
import type { Feature, Polygon } from 'geojson';
import { num } from '../data/claims.ts';

export type LonLat = [number, number];
export type FootprintFeature = Feature<Polygon>;

const DISC_VERTICES = 64;
const RECT_SIDE_VERTICES = 16;
const TEST_CAP_RADIUS_KM = 10;
const HEMISPHERE_SR = 2 * Math.PI;

function requireRadiusKm(radiusKm: number | null | undefined): number {
	const r = radiusKm === undefined ? num('earth-mean-radius') : radiusKm;
	if (r === null || !Number.isFinite(r) || r <= 0) {
		throw new Error('Earth mean radius is required and must be a positive finite number');
	}
	return r;
}

/**
 * Assert that a spherical polygon follows d3-geo winding (interior area < 2π steradians).
 * A reversed ring in d3-geo represents the complement of the polygon on the sphere.
 */
export function assertValidWinding(feature: FootprintFeature): FootprintFeature {
	const areaSr = geoArea(feature);
	if (!(areaSr > 0 && areaSr < HEMISPHERE_SR)) {
		throw new Error(
			`Invalid spherical polygon winding or degenerate area: geoArea = ${areaSr} sr (expected 0 < area < 2π)`
		);
	}
	return feature;
}

function localEqualArea(center: LonLat, radiusKm: number): GeoProjection {
	return geoAzimuthalEqualArea()
		.scale(radiusKm)
		.translate([0, 0])
		.rotate([-center[0], -center[1]]);
}

function invertRing(projection: GeoProjection, points: [number, number][]): LonLat[] {
	const ring: LonLat[] = [];
	for (const pt of points) {
		const lonLat = projection.invert?.(pt);
		if (!lonLat || !Number.isFinite(lonLat[0]) || !Number.isFinite(lonLat[1])) {
			throw new Error(`Failed to invert projected vertex [${pt[0]}, ${pt[1]}]`);
		}
		ring.push([lonLat[0], lonLat[1]]);
	}
	ring.push([ring[0][0], ring[0][1]]);
	return ring;
}

/**
 * Build a spherical cap (64-vertex polygon) centred at `center` with exact area `areaKm2`.
 * Uses a local Lambert azimuthal equal-area projection with the exact n-gon circumradius
 * so the 64-vertex polygon matches `areaKm2` accurately.
 */
export function disc(
	center: LonLat,
	areaKm2: number,
	radiusKm?: number | null
): FootprintFeature {
	const rKm = requireRadiusKm(radiusKm);
	if (!Number.isFinite(areaKm2) || areaKm2 <= 0) {
		throw new Error(`areaKm2 must be positive: got ${areaKm2}`);
	}

	const maxAreaKm2 = HEMISPHERE_SR * rKm * rKm;
	if (areaKm2 >= maxAreaKm2) {
		throw new Error(`areaKm2 (${areaKm2}) must be smaller than one hemisphere (${maxAreaKm2})`);
	}

	const projection = localEqualArea(center, rKm);
	// Circumradius of a regular N-gon whose planar area equals areaKm2:
	// A = (N / 2) * r^2 * sin(2π / N)  =>  r = sqrt(2 * A / (N * sin(2π / N)))
	const rPlanar = Math.sqrt((2 * areaKm2) / (DISC_VERTICES * Math.sin((2 * Math.PI) / DISC_VERTICES)));

	// Trace clockwise in screen coordinates (y downward) -> clockwise on the sphere (d3-geo winding).
	const projected: [number, number][] = [];
	for (let i = 0; i < DISC_VERTICES; i++) {
		const angle = (2 * Math.PI * i) / DISC_VERTICES;
		projected.push([rPlanar * Math.cos(angle), rPlanar * Math.sin(angle)]);
	}

	const feature: FootprintFeature = {
		type: 'Feature',
		properties: {},
		geometry: {
			type: 'Polygon',
			coordinates: [invertRing(projection, projected)]
		}
	};

	return assertValidWinding(feature);
}

/**
 * Build an equal-area rectangle (`widthKm` × `heightKm`) centred at `center`,
 * sampled at 16 vertices per side in a local azimuthal equal-area projection.
 */
export function rect(
	center: LonLat,
	widthKm: number,
	heightKm: number,
	radiusKm?: number | null
): FootprintFeature {
	const rKm = requireRadiusKm(radiusKm);
	if (!Number.isFinite(widthKm) || widthKm <= 0 || !Number.isFinite(heightKm) || heightKm <= 0) {
		throw new Error(`widthKm and heightKm must be positive: got ${widthKm} × ${heightKm}`);
	}

	const projection = localEqualArea(center, rKm);
	const hw = widthKm / 2;
	const hh = heightKm / 2;

	// Four corners in clockwise screen order (y downward) -> clockwise on the sphere (d3-geo winding).
	const corners: [number, number][] = [
		[-hw, -hh],
		[hw, -hh],
		[hw, hh],
		[-hw, hh]
	];

	const projected: [number, number][] = [];
	for (let side = 0; side < corners.length; side++) {
		const [x0, y0] = corners[side];
		const [x1, y1] = corners[(side + 1) % corners.length];
		for (let i = 0; i < RECT_SIDE_VERTICES; i++) {
			const t = i / RECT_SIDE_VERTICES;
			projected.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
		}
	}

	const feature: FootprintFeature = {
		type: 'Feature',
		properties: {},
		geometry: {
			type: 'Polygon',
			coordinates: [invertRing(projection, projected)]
		}
	};

	return assertValidWinding(feature);
}

/**
 * Rigid sphere rotation moving `feature` so that `from` lands on `to`.
 * Composes two d3 geoRotations (from -> [0, 0] -> to), preserving true spherical area and shape.
 */
export function moveTo(
	feature: FootprintFeature,
	from: LonLat,
	to: LonLat
): FootprintFeature {
	assertValidWinding(feature);

	const toOrigin = geoRotation([-from[0], -from[1]]);
	const fromOrigin = geoRotation([-to[0], -to[1]]);

	const rotateVertex = (pt: number[]): LonLat => {
		const originPt = toOrigin([pt[0], pt[1]]);
		const movedPt = fromOrigin.invert(originPt);
		return [movedPt[0], movedPt[1]];
	};

	const moved: FootprintFeature = {
		...feature,
		properties: feature.properties ? { ...feature.properties } : {},
		geometry: {
			type: 'Polygon',
			coordinates: feature.geometry.coordinates.map((ring) => ring.map(rotateVertex))
		}
	};

	return assertValidWinding(moved);
}

/** Exact spherical surface area of `feature` in km² (`geoArea(feature) × R²`). */
export function trueAreaKm2(
	feature: FootprintFeature,
	radiusKm?: number | null
): number {
	const rKm = requireRadiusKm(radiusKm);
	assertValidWinding(feature);
	return geoArea(feature) * rKm * rKm;
}

/**
 * Local areal distortion factor k(φ) of `projection` at `point`:
 * projected area of a 10 km-radius spherical cap at `point` divided by the same cap at [0, 0].
 */
export function localAreaScale(
	projection: GeoProjection,
	point: LonLat,
	radiusKm?: number | null
): number {
	const rKm = requireRadiusKm(radiusKm);
	const capAreaKm2 = Math.PI * TEST_CAP_RADIUS_KM * TEST_CAP_RADIUS_KM;
	const capAtOrigin = disc([0, 0], capAreaKm2, rKm);
	const capAtPoint = disc(point, capAreaKm2, rKm);

	const path = geoPath(projection);
	const originProjectedArea = path.area(capAtOrigin);
	const pointProjectedArea = path.area(capAtPoint);

	if (!(originProjectedArea > 0)) {
		throw new Error('Projection produced zero projected area at [0, 0]');
	}
	return pointProjectedArea / originProjectedArea;
}
