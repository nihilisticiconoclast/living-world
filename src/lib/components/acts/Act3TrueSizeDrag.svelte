<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		geoEqualEarth,
		geoGraticule,
		geoInterpolate,
		geoMercator,
		geoPath,
		geoProjection,
		type GeoPermissibleObjects,
		type GeoProjection,
		type GeoRawProjection
	} from 'd3-geo';
	// @ts-expect-error d3-geo-projection does not publish TypeScript definitions
	import { geoWinkel3 } from 'd3-geo-projection';
	import { feature, mesh } from 'topojson-client';
	import type { Topology, GeometryCollection } from 'topojson-specification';
	import type { Feature, FeatureCollection, Geometry, MultiPoint } from 'geojson';
	import worldAtlas from 'world-atlas/countries-50m.json';
	import worldAtlasCoarse from 'world-atlas/countries-110m.json';
	import Neatline from '../Neatline.svelte';
	import Fig from '../Fig.svelte';
	import { claim, num } from '../../data/claims.ts';
	import {
		disc,
		localAreaScale,
		moveTo,
		rect,
		trueAreaKm2,
		type FootprintFeature,
		type LonLat
	} from '../../geo/footprints.ts';

	type ProjectionId = 'equal-earth' | 'winkel3' | 'mercator';
	type FootprintId = 'loss-2025' | 'biomass-scene';
	type ViewMode = 'world' | 'britain' | 'europe';
	type Projector = (ll: [number, number]) => [number, number];

	const STEP_COUNT = 5;
	const BLEND_MS = 1100;

	const VIEW_W = 960;
	const VIEW_H = 560;
	const MHA_TO_KM2 = 10_000;

	// Illustrative origins and British comparison anchor points (docs/design/acts-II-III.md §1.2–1.3)
	const LOSS_ORIGIN: LonLat = [-63, -8];
	const LOSS_BRITAIN: LonLat = [-1.5, 52.5];
	const SCENE_ORIGIN: LonLat = [-60, 2];
	const SCENE_GLOUC: LonLat = [-2.2, 51.8];

	const PROJECTION_LABELS: Record<ProjectionId, string> = {
		'equal-earth': 'Equal Earth',
		winkel3: 'Winkel Tripel',
		mercator: 'Mercator'
	};

	const fmtInt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
	const fmtOne = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
	const fmtTwo = new Intl.NumberFormat('en-GB', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});

	// --- Verified claims (null when unverified -> TODO(source) and no footprint rendered) ---
	const earthRadiusKm = num('earth-mean-radius');
	const lossMha = num('tropical-primary-loss-2025');
	const londonAreaKm2 = num('greater-london-area');
	const gloucAreaKm2 = num('gloucestershire-area');
	const sceneDimClaim = claim('biomass-scene-dimensions');

	function parseDimensionsKm(val: number | string | undefined): [number, number] | null {
		if (typeof val !== 'string') return null;
		const m = /(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)/.exec(val);
		if (!m) return null;
		const w = Number(m[1]);
		const h = Number(m[2]);
		return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? [w, h] : null;
	}

	const lossAreaKm2 = lossMha !== null ? lossMha * MHA_TO_KM2 : null;
	const sceneDimsKm = parseDimensionsKm(sceneDimClaim?.value);
	const sceneAreaKm2 = sceneDimsKm !== null ? sceneDimsKm[0] * sceneDimsKm[1] : null;

	const lossOriginFeature: FootprintFeature | null =
		lossAreaKm2 !== null && earthRadiusKm !== null
			? disc(LOSS_ORIGIN, lossAreaKm2, earthRadiusKm)
			: null;

	const sceneOriginFeature: FootprintFeature | null =
		sceneDimsKm !== null && earthRadiusKm !== null
			? rect(SCENE_ORIGIN, sceneDimsKm[0], sceneDimsKm[1], earthRadiusKm)
			: null;

	// Computed comparators for step copy (null -> TODO(source))
	const londonMultiple =
		lossAreaKm2 !== null && londonAreaKm2 !== null ? fmtOne.format(lossAreaKm2 / londonAreaKm2) : null;

	const gloucMultiple =
		sceneAreaKm2 !== null && gloucAreaKm2 !== null ? fmtOne.format(sceneAreaKm2 / gloucAreaKm2) : null;

	const mercatorBritainK =
		earthRadiusKm !== null
			? fmtOne.format(localAreaScale(geoMercator(), LOSS_BRITAIN, earthRadiusKm))
			: null;

	// --- Base map geography from world-atlas (Natural Earth 1:50m) ---
	type WorldObjects = {
		countries: GeometryCollection<{ name?: string }>;
		land: GeometryCollection;
	};
	const topology = worldAtlas as unknown as Topology<WorldObjects>;
	const countriesFc = feature(topology, topology.objects.countries) as FeatureCollection<
		Geometry,
		{ name?: string }
	>;
	const landGeom = feature(topology, topology.objects.land) as unknown as GeoPermissibleObjects;
	const countryBorders = mesh(
		topology,
		topology.objects.countries,
		(a, b) => a !== b
	) as unknown as GeoPermissibleObjects;
	const ukFeature: Feature<Geometry> | null =
		countriesFc.features.find((f) => String(f.id) === '826') ?? null;

	// Coarse (1:110m) geography, drawn only while one projection morphs into another.
	const coarse = worldAtlasCoarse as unknown as Topology<WorldObjects>;
	const landCoarse = feature(coarse, coarse.objects.land) as unknown as GeoPermissibleObjects;
	const bordersCoarse = mesh(coarse, coarse.objects.countries, (a, b) => a !== b) as unknown as GeoPermissibleObjects;

	const graticule30 = geoGraticule().step([30, 30])();

	const britainBounds: MultiPoint = {
		type: 'MultiPoint',
		coordinates: [
			[-18, 45],
			[15, 63]
		]
	};

	const BRITAIN_VIEW_CENTER: LonLat = [-1.5, 53.5];

	// The open plate: the Mediterranean to Scandinavia, close enough that a year of tropical
	// loss is a shape you can grab, tall enough (35°N–65°N) that dragging it north under
	// Mercator visibly swells it. Every projection is fitted to this frame, so the shape
	// never leaves the map; the swelling shows as the shape moves, as on a pull-down map.
	const europeBounds: MultiPoint = {
		type: 'MultiPoint',
		coordinates: [
			[-10, 35],
			[24, 65]
		]
	};

	const mercatorWorldBounds: MultiPoint = {
		type: 'MultiPoint',
		coordinates: [
			[-179, -78],
			[179, 78]
		]
	};

	// --- Reactive state (Svelte 5 runes) ---
	let step = $state(0);
	let reducedMotion = $state(false);
	let projectionId = $state<ProjectionId>('equal-earth');
	let viewMode = $state<ViewMode>('world');
	let selectedId = $state<FootprintId>('loss-2025');
	let lossCenter = $state<LonLat>([...LOSS_ORIGIN]);
	let sceneCenter = $state<LonLat>([...SCENE_ORIGIN]);
	let showLossGhost = $state(false);
	let showSceneGhost = $state(false);
	let showScene = $state(false);
	let lossDimmed = $state(false);
	let draggingId = $state<FootprintId | null>(null);
	let hasDragged = $state(false);
	let headHeight = $state(0);

	let svgEl: SVGSVGElement | undefined = $state();
	let stepsContainer: HTMLElement | undefined = $state();
	let animFrame: number | null = null;

	function cancelAnim() {
		if (animFrame !== null && typeof cancelAnimationFrame === 'function') {
			cancelAnimationFrame(animFrame);
			animFrame = null;
		}
	}

	function animateGreatCircle(
		from: LonLat,
		to: LonLat,
		setter: (pt: LonLat) => void,
		durationMs = 450
	) {
		cancelAnim();
		if (reducedMotion || typeof requestAnimationFrame !== 'function') {
			setter([...to]);
			return;
		}
		const interp = geoInterpolate(from, to);
		const start = performance.now();
		function tick(now: number) {
			const rawT = Math.min(1, (now - start) / durationMs);
			const eased = 1 - (1 - rawT) ** 3;
			const pt = interp(eased);
			setter([pt[0], pt[1]]);
			if (rawT < 1) {
				animFrame = requestAnimationFrame(tick);
			} else {
				animFrame = null;
			}
		}
		animFrame = requestAnimationFrame(tick);
	}

	function applyStep(nextStep: number) {
		step = nextStep;
		if (nextStep === 0) {
			cancelAnim();
			projectionId = 'equal-earth';
			viewMode = 'world';
			selectedId = 'loss-2025';
			lossCenter = [...LOSS_ORIGIN];
			sceneCenter = [...SCENE_ORIGIN];
			showLossGhost = false;
			showSceneGhost = false;
			showScene = false;
			lossDimmed = false;
		} else if (nextStep === 1) {
			projectionId = 'equal-earth';
			viewMode = 'britain';
			selectedId = 'loss-2025';
			showLossGhost = true;
			showSceneGhost = false;
			showScene = false;
			lossDimmed = false;
			animateGreatCircle([...lossCenter], LOSS_BRITAIN, (pt) => {
				lossCenter = pt;
			});
		} else if (nextStep === 2) {
			cancelAnim();
			projectionId = 'mercator';
			viewMode = 'britain';
			selectedId = 'loss-2025';
			lossCenter = [...LOSS_BRITAIN];
			showLossGhost = true;
			showSceneGhost = false;
			showScene = false;
			lossDimmed = false;
		} else if (nextStep === 3) {
			projectionId = 'equal-earth';
			viewMode = 'britain';
			selectedId = 'biomass-scene';
			lossCenter = [...LOSS_BRITAIN];
			showLossGhost = true;
			showSceneGhost = true;
			showScene = true;
			lossDimmed = true;
			animateGreatCircle([...SCENE_ORIGIN], SCENE_GLOUC, (pt) => {
				sceneCenter = pt;
			});
		} else {
			// Open plate (step 4) and reduced-motion final plate
			resetOpenPlate();
		}
	}

	function resetOpenPlate() {
		cancelAnim();
		projectionId = 'equal-earth';
		viewMode = 'europe';
		selectedId = 'loss-2025';
		lossCenter = [...LOSS_BRITAIN];
		sceneCenter = [...SCENE_GLOUC];
		// No origin ghosts on the open plate: at this zoom they are off-map, and on the
		// world view they read as a burn mark rather than a reference.
		showLossGhost = false;
		showSceneGhost = false;
		showScene = true;
		lossDimmed = false;
	}

	function goToStep(i: number) {
		const card = stepsContainer?.querySelectorAll<HTMLElement>('[data-step]')[i];
		card?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
	}

	// --- Projection factory ---
	function makeProjection(id: ProjectionId, mode: ViewMode): GeoProjection {
		let proj: GeoProjection;
		if (id === 'mercator') {
			proj = geoMercator();
		} else if (id === 'winkel3') {
			proj = (geoWinkel3 as () => GeoProjection)();
		} else {
			proj = geoEqualEarth();
		}

		if (mode === 'europe') {
			return proj.fitExtent(
				[
					[24, 24],
					[VIEW_W - 24, VIEW_H - 24]
				],
				europeBounds
			);
		}

		if (mode === 'britain') {
			// Anchor Equal Earth to the Britain frame, then reuse the same equatorial scale for
			// the other projections, so switching Equal Earth -> Mercator makes Britain and the
			// footprint visibly swell by k(φ) instead of being auto-shrunk by fitExtent.
			const refEqualEarth = geoEqualEarth().fitExtent(
				[
					[64, 44],
					[VIEW_W - 64, VIEW_H - 44]
				],
				britainBounds
			);
			if (id === 'equal-earth') {
				return refEqualEarth;
			}
			const refScale = refEqualEarth.scale();
			proj.scale(refScale).translate([0, 0]);
			const pCenter = proj(BRITAIN_VIEW_CENTER);
			if (pCenter) {
				proj.translate([VIEW_W / 2 - pCenter[0], VIEW_H / 2 - pCenter[1]]);
			}
		} else if (id === 'mercator') {
			proj.fitExtent(
				[
					[18, 18],
					[VIEW_W - 18, VIEW_H - 18]
				],
				mercatorWorldBounds
			);
		} else {
			proj.fitExtent(
				[
					[18, 18],
					[VIEW_W - 18, VIEW_H - 18]
				],
				{ type: 'Sphere' }
			);
		}

		return proj;
	}

	// The projection each step asks for, and the one on screen. When the target changes the
	// screen projection morphs into it (every point slides from where the old projection put it
	// to where the new one does), so Equal Earth -> Mercator reads as the map swelling, not a cut.
	const activeProjection = $derived(makeProjection(projectionId, viewMode));
	let shownProjection = $state<GeoProjection | null>(null);
	let blending = $state(false);
	let blendFrame: number | null = null;

	function blendProjection(a: Projector, b: Projector, t: number): GeoProjection {
		const screen = (ll: [number, number]): [number, number] => {
			const pa = a(ll);
			const pb = b(ll);
			return [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t];
		};
		const raw = ((lambda: number, phi: number) => {
			const [x, y] = screen([(lambda * 180) / Math.PI, (phi * 180) / Math.PI]);
			return [x, -y];
		}) as unknown as GeoRawProjection;
		// d3 places the projected centre (0°, 0°) at translate(); put it where the blend does.
		return geoProjection(raw)
			.scale(1)
			.translate(screen([0, 0]))
			.clipExtent([
				[-40, -40],
				[VIEW_W + 40, VIEW_H + 40]
			]);
	}

	function morphTo(next: GeoProjection) {
		if (blendFrame !== null) cancelAnimationFrame(blendFrame);
		const from = shownProjection;
		if (!from || reducedMotion || typeof requestAnimationFrame !== 'function') {
			shownProjection = next;
			blending = false;
			return;
		}
		const a: Projector = (ll) => from(ll) ?? [NaN, NaN];
		const b: Projector = (ll) => next(ll) ?? [NaN, NaN];
		const t0 = performance.now();
		blending = true;
		const tick = (now: number) => {
			const raw = Math.min(1, (now - t0) / BLEND_MS);
			const eased = raw < 0.5 ? 4 * raw ** 3 : 1 - (-2 * raw + 2) ** 3 / 2;
			if (raw < 1) {
				shownProjection = blendProjection(a, b, eased);
				blendFrame = requestAnimationFrame(tick);
			} else {
				shownProjection = next;
				blending = false;
				blendFrame = null;
			}
		};
		blendFrame = requestAnimationFrame(tick);
	}

	$effect(() => {
		const next = activeProjection;
		untrack(() => morphTo(next));
	});

	const pathGen = $derived(geoPath(shownProjection ?? activeProjection));

	// Dynamic SVG paths for base geography (coarse geography while morphing)
	const spherePath = $derived(pathGen({ type: 'Sphere' }) ?? '');
	const landPath = $derived(pathGen(blending ? landCoarse : landGeom) ?? '');
	const bordersPath = $derived(pathGen(blending ? bordersCoarse : countryBorders) ?? '');
	const graticulePath = $derived(pathGen(graticule30) ?? '');
	const ukPath = $derived(ukFeature ? (pathGen(ukFeature) ?? '') : '');

	// Active moved footprints (recomputed rigidly on the sphere via moveTo)
	const lossActiveFeature = $derived<FootprintFeature | null>(
		lossOriginFeature ? moveTo(lossOriginFeature, LOSS_ORIGIN, lossCenter) : null
	);
	const sceneActiveFeature = $derived<FootprintFeature | null>(
		sceneOriginFeature ? moveTo(sceneOriginFeature, SCENE_ORIGIN, sceneCenter) : null
	);

	const lossActivePath = $derived(lossActiveFeature ? (pathGen(lossActiveFeature) ?? '') : '');
	const lossGhostPath = $derived(lossOriginFeature ? (pathGen(lossOriginFeature) ?? '') : '');
	const sceneActivePath = $derived(sceneActiveFeature ? (pathGen(sceneActiveFeature) ?? '') : '');
	const sceneGhostPath = $derived(sceneOriginFeature ? (pathGen(sceneOriginFeature) ?? '') : '');

	// Live cartouche readouts (always computed from active GeoJSON feature + projection)
	const selectedFeature = $derived(
		selectedId === 'biomass-scene' && showScene ? sceneActiveFeature : lossActiveFeature
	);
	const selectedCenter = $derived(
		selectedId === 'biomass-scene' && showScene ? sceneCenter : lossCenter
	);
	const selectedLabel = $derived(
		selectedId === 'biomass-scene' && showScene ? 'Biomass radar scene' : '2025 tropical primary loss'
	);

	const cartoucheTrueArea = $derived(
		selectedFeature && earthRadiusKm !== null
			? `${fmtInt.format(trueAreaKm2(selectedFeature, earthRadiusKm))} km²`
			: null
	);

	const cartoucheK = $derived.by(() => {
		if (earthRadiusKm === null || !selectedFeature) return null;
		const k = localAreaScale(activeProjection, selectedCenter, earthRadiusKm);
		return `${fmtTwo.format(k)}×`;
	});

	// Scale bar length in SVG px at the reference latitude (Britain 52.5°N when zoomed, Equator 0° on world)
	const scaleBar = $derived.by(() => {
		const refLat = viewMode === 'world' ? 0 : 52.5;
		const kmTarget = viewMode === 'world' ? 2000 : 200;
		if (earthRadiusKm === null) return null;
		const degSpan = (kmTarget / (earthRadiusKm * Math.cos((refLat * Math.PI) / 180))) * (180 / Math.PI);
		const p0 = activeProjection([0, refLat]);
		const p1 = activeProjection([degSpan, refLat]);
		if (!p0 || !p1) return null;
		const px = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
		if (!Number.isFinite(px) || px < 20) return null;
		return {
			px: Math.min(px, 180),
			label: `${fmtInt.format(kmTarget)} km${projectionId === 'mercator' ? ` at ${refLat === 0 ? 'Equator' : '52.5° N'}` : ''}`
		};
	});

	// Screen position of the loss footprint's centre, for the step-0 callout and the drag hint.
	const lossScreen = $derived.by(() => {
		const p = (shownProjection ?? activeProjection)(lossCenter);
		return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null;
	});

	// --- Pointer dragging on the sphere ---
	function clientToLonLat(clientX: number, clientY: number): LonLat | null {
		if (!svgEl || blending || !activeProjection.invert) return null;
		const ctm = svgEl.getScreenCTM();
		if (!ctm) return null;
		const pt = svgEl.createSVGPoint();
		pt.x = clientX;
		pt.y = clientY;
		const svgPt = pt.matrixTransform(ctm.inverse());
		const lonLat = activeProjection.invert([svgPt.x, svgPt.y]);
		if (!lonLat || !Number.isFinite(lonLat[0]) || !Number.isFinite(lonLat[1])) return null;
		const wrappedLon = ((((lonLat[0] + 180) % 360) + 360) % 360) - 180;
		if (viewMode === 'europe') {
			// Keep the shape on the open plate: it can't be dragged off the map and lost.
			return [Math.max(-8, Math.min(22, wrappedLon)), Math.max(37, Math.min(63, lonLat[1]))];
		}
		const clampedLat = Math.max(-78, Math.min(78, lonLat[1]));
		return [wrappedLon, clampedLat];
	}

	function handlePointerDown(id: FootprintId, ev: PointerEvent) {
		if (!showControls) return;
		cancelAnim();
		hasDragged = true;
		selectedId = id;
		draggingId = id;
		if (id === 'loss-2025') showLossGhost = true;
		if (id === 'biomass-scene') showSceneGhost = true;
		(ev.currentTarget as Element).setPointerCapture(ev.pointerId);
	}

	function handlePointerMove(ev: PointerEvent) {
		if (!draggingId) return;
		const next = clientToLonLat(ev.clientX, ev.clientY);
		if (!next) return;
		if (draggingId === 'loss-2025') {
			lossCenter = next;
		} else {
			sceneCenter = next;
		}
	}

	function handlePointerUp(ev: PointerEvent) {
		if (!draggingId) return;
		if ((ev.currentTarget as Element).hasPointerCapture?.(ev.pointerId)) {
			(ev.currentTarget as Element).releasePointerCapture(ev.pointerId);
		}
		draggingId = null;
	}

	// --- Keyboard controls (arrows 1°, Shift+arrows 5°, Enter -> Britain) ---
	function handleKeyDown(id: FootprintId, ev: KeyboardEvent) {
		if (!showControls) return;
		selectedId = id;
		const delta = ev.shiftKey ? 5 : 1;
		const current = id === 'loss-2025' ? lossCenter : sceneCenter;
		let [lon, lat] = current;

		if (ev.key === 'ArrowLeft') {
			lon = ((((lon - delta + 180) % 360) + 360) % 360) - 180;
		} else if (ev.key === 'ArrowRight') {
			lon = ((((lon + delta + 180) % 360) + 360) % 360) - 180;
		} else if (ev.key === 'ArrowUp') {
			lat = Math.min(78, lat + delta);
		} else if (ev.key === 'ArrowDown') {
			lat = Math.max(-78, lat - delta);
		} else if (ev.key === 'Enter' || ev.key === ' ') {
			const target = id === 'loss-2025' ? LOSS_BRITAIN : SCENE_GLOUC;
			lon = target[0];
			lat = target[1];
		} else {
			return;
		}

		if (viewMode === 'europe') {
			lon = Math.max(-8, Math.min(22, lon));
			lat = Math.max(37, Math.min(63, lat));
		}

		ev.preventDefault();
		cancelAnim();
		hasDragged = true;
		if (id === 'loss-2025') {
			showLossGhost = true;
			lossCenter = [lon, lat];
		} else {
			showSceneGhost = true;
			sceneCenter = [lon, lat];
		}
	}

	function formatCoord(pt: LonLat): string {
		const ns = pt[1] >= 0 ? 'N' : 'S';
		const ew = pt[0] >= 0 ? 'E' : 'W';
		return `${Math.abs(pt[1]).toFixed(1)}° ${ns}, ${Math.abs(pt[0]).toFixed(1)}° ${ew}`;
	}

	// --- Scrollama + reduced-motion lifecycle ---
	onMount(() => {
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		const syncMotion = () => {
			reducedMotion = mq.matches;
			if (mq.matches) {
				applyStep(4);
			}
		};
		syncMotion();
		mq.addEventListener('change', syncMotion);

		let scroller: { destroy: () => void; resize: () => void } | null = null;
		let active = true;

		if (!mq.matches && stepsContainer) {
			import('scrollama').then(({ default: scrollama }) => {
				if (!active || reducedMotion || !stepsContainer) return;
				const instance = scrollama();
				instance
					.setup({
						step: Array.from(stepsContainer.querySelectorAll<HTMLElement>('[data-step]')),
						offset: 0.5
					})
					.onStepEnter(({ index }) => {
						applyStep(index);
					});
				scroller = instance;
			});
		}

		const onResize = () => scroller?.resize();
		window.addEventListener('resize', onResize);

		return () => {
			active = false;
			cancelAnim();
			if (blendFrame !== null) cancelAnimationFrame(blendFrame);
			mq.removeEventListener('change', syncMotion);
			window.removeEventListener('resize', onResize);
			scroller?.destroy();
		};
	});

	const showControls = $derived(step >= 4 || reducedMotion);
</script>

<section
	class="act3"
	class:reduced-motion={reducedMotion}
	aria-labelledby="act3-heading"
	style:--act3-head={`${headHeight}px`}
>
	<header class="act3-header" bind:clientHeight={headHeight}>
		<div class="act3-head-text">
			<h2 id="act3-heading">Act III: Drag the footprint across home</h2>
			<p class="act3-lead">
				A year of tropical forest loss, laid over Britain, would cover many times the area of Greater
				London, and the map you grew up with makes it look far bigger than it is.
			</p>
		</div>
		{#if !reducedMotion}
			<nav class="progress" aria-label="Act III steps">
				<ol>
					{#each Array.from({ length: STEP_COUNT }, (_, i) => i) as i (i)}
						<li>
							<button
								type="button"
								class="progress-dot"
								class:is-active={step === i}
								class:is-done={step > i}
								aria-current={step === i ? 'step' : undefined}
								aria-label={`Go to step ${i + 1} of ${STEP_COUNT}`}
								onclick={() => goToStep(i)}
							></button>
						</li>
					{/each}
				</ol>
				<span class="progress-text">
					{#if step < STEP_COUNT - 1}{step + 1} of {STEP_COUNT} · scroll on{:else}Your turn{/if}
				</span>
			</nav>
		{/if}
	</header>

	<div class="act3-layout">
		<div class="act3-stage">
			<Neatline
				title="Plate III — True-area forest footprints"
				source="Base map: Natural Earth 1:50m (world-atlas, public domain). Origins and circular loss shape are illustrative."
				background="vellum"
			>
				<div class="map-wrap">
					<svg
						bind:this={svgEl}
						class="map-svg"
						class:is-dragging={draggingId !== null}
						viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
						role="img"
						aria-labelledby="act3-svg-title act3-svg-desc"
						onpointermove={handlePointerMove}
						onpointerup={handlePointerUp}
						onpointercancel={handlePointerUp}
					>
						<title id="act3-svg-title">
							True-area footprints of 2025 tropical primary forest loss and one Biomass radar scene dragged onto Britain
						</title>
						<desc id="act3-svg-desc">
							Interactive world map comparing 2025 tropical primary forest loss and a Biomass radar scene against Britain across Equal Earth, Winkel Tripel, and Mercator projections. Moving a footprint rotates it rigidly on the sphere so its true area never changes while Mercator visually inflates high latitudes.
						</desc>

						<defs>
							<clipPath id="act3-sphere-clip">
								<path d={spherePath} />
							</clipPath>
						</defs>

						<path class="map-sea" d={spherePath} />

						<g clip-path="url(#act3-sphere-clip)">
							<path class="map-land" d={landPath} />
							<path class="map-graticule" d={graticulePath} />
							<path class="map-borders" d={bordersPath} />
							{#if ukPath}
								<path class="map-uk" d={ukPath} />
							{/if}

							{#if showLossGhost && lossGhostPath}
								<path class="footprint-ghost footprint-ghost-loss" d={lossGhostPath} />
							{/if}

							{#if showSceneGhost && sceneGhostPath}
								<path class="footprint-ghost footprint-ghost-scene" d={sceneGhostPath} />
							{/if}

							{#if lossActiveFeature && lossActivePath}
								<path
									class="footprint footprint-loss"
									class:is-selected={selectedId === 'loss-2025'}
									class:is-dimmed={lossDimmed}
									class:is-live={showControls}
									data-footprint="loss-2025"
									d={lossActivePath}
									tabindex={showControls ? 0 : -1}
									role="button"
									aria-label={`2025 tropical primary forest loss footprint at ${formatCoord(lossCenter)}. Use arrow keys to move by 1 degree, Shift plus arrows for 5 degrees, or Enter to jump to Britain.`}
									onpointerdown={(ev) => handlePointerDown('loss-2025', ev)}
									onkeydown={(ev) => handleKeyDown('loss-2025', ev)}
									onfocus={() => (selectedId = 'loss-2025')}
								/>
							{/if}

							{#if showScene && sceneActiveFeature && sceneActivePath}
								<path
									class="footprint footprint-scene"
									class:is-selected={selectedId === 'biomass-scene'}
									class:is-live={showControls}
									data-footprint="biomass-scene"
									d={sceneActivePath}
									tabindex={showControls ? 0 : -1}
									role="button"
									aria-label={`Biomass radar scene footprint at ${formatCoord(sceneCenter)}. Use arrow keys to move by 1 degree, Shift plus arrows for 5 degrees, or Enter to jump to Gloucestershire.`}
									onpointerdown={(ev) => handlePointerDown('biomass-scene', ev)}
									onkeydown={(ev) => handleKeyDown('biomass-scene', ev)}
									onfocus={() => (selectedId = 'biomass-scene')}
								/>
							{/if}
						</g>

						<path class="map-sphere-outline" d={spherePath} />

						<!-- Step 0: at world scale the footprint is small, so point at it. -->
						{#if step === 0 && !reducedMotion && lossScreen}
							<g class="callout" aria-hidden="true">
								<circle class="callout-halo" cx={lossScreen[0]} cy={lossScreen[1]} r="16">
									<animate attributeName="r" values="9;30" dur="2s" repeatCount="indefinite" />
									<animate attributeName="opacity" values="0.9;0" dur="2s" repeatCount="indefinite" />
								</circle>
								<line
									class="callout-leader"
									x1={lossScreen[0] + 10}
									y1={lossScreen[1] - 8}
									x2={lossScreen[0] + 70}
									y2={lossScreen[1] - 62}
								/>
								<text class="callout-text" x={lossScreen[0] + 76} y={lossScreen[1] - 74}>
									<tspan x={lossScreen[0] + 76} dy="0">All of 2025's tropical primary</tspan>
									<tspan x={lossScreen[0] + 76} dy="17">forest loss, in one shape</tspan>
								</text>
							</g>
						{/if}

						<!-- Open plate: invite the first drag. -->
						{#if showControls && !hasDragged && !reducedMotion && lossScreen}
							<g class="callout" aria-hidden="true">
								<circle class="callout-halo" cx={lossScreen[0]} cy={lossScreen[1]} r="40">
									<animate attributeName="r" values="30;70" dur="1.8s" repeatCount="indefinite" />
									<animate attributeName="opacity" values="0.8;0" dur="1.8s" repeatCount="indefinite" />
								</circle>
								<text class="callout-text callout-drag" x={lossScreen[0]} y={lossScreen[1] - 48} text-anchor="middle">
									Drag me
								</text>
							</g>
						{/if}

						{#if scaleBar}
							<g class="scale-bar" transform={`translate(${VIEW_W - 20}, ${VIEW_H - 22})`}>
								<line x1={-scaleBar.px} y1="0" x2="0" y2="0" class="scale-line" />
								<line x1={-scaleBar.px} y1="-4" x2={-scaleBar.px} y2="4" class="scale-line" />
								<line x1="0" y1="-4" x2="0" y2="4" class="scale-line" />
								<text x="0" y="-8" text-anchor="end" class="scale-label">
									{scaleBar.label}
								</text>
							</g>
						{/if}
					</svg>

					<div class="cartouche" aria-live="polite" data-testid="act3-cartouche">
						<div class="cartouche-title">{selectedLabel}</div>
						<dl class="cartouche-grid">
							<div>
								<dt>True area</dt>
								<dd data-testid="cartouche-area">
									{#if cartoucheTrueArea}
										{cartoucheTrueArea}
									{:else}
										<span class="todo-inline">TODO(source)</span>
									{/if}
								</dd>
							</div>
							<div>
								<dt>Projection</dt>
								<dd data-testid="cartouche-projection">{PROJECTION_LABELS[projectionId]}</dd>
							</div>
							<div>
								<dt>Scale k(φ)</dt>
								<dd data-testid="cartouche-k">
									{#if cartoucheK}
										{cartoucheK}
									{:else}
										<span class="todo-inline">TODO(source)</span>
									{/if}
								</dd>
							</div>
							<div>
								<dt>Centre</dt>
								<dd data-testid="cartouche-center">{formatCoord(selectedCenter)}</dd>
							</div>
						</dl>
						{#if showControls}
							<p class="cartouche-hint">
								Drag either shape north and south, then switch to Mercator: the true area stays the
								same, but the map swells it the further it goes from the Equator.
							</p>
						{/if}
					</div>
				</div>

				{#if showControls}
					<div class="controls-bar" role="region" aria-label="Projection and footprint controls">
						<div class="proj-group" role="group" aria-label="Map projection">
							{#each (['equal-earth', 'winkel3', 'mercator'] as const) as pid}
								<button
									type="button"
									class="ctrl-btn"
									class:is-active={projectionId === pid}
									aria-pressed={projectionId === pid}
									data-projection={pid}
									onclick={() => (projectionId = pid)}
								>
									{PROJECTION_LABELS[pid]}
								</button>
							{/each}
						</div>
						<button type="button" class="ctrl-btn" onclick={resetOpenPlate}>Reset</button>
					</div>
				{/if}
			</Neatline>
		</div>

		<div class="act3-steps" bind:this={stepsContainer}>
			<section class="step-card" class:is-active={step === 0} data-step="0">
				<p>
					In 2025 the tropics lost <Fig id="tropical-primary-loss-2025" /> of primary forest. Here
					it is gathered into a single shape of the same area, set down in the Amazon.
				</p>
				<p class="step-note">
					Same area as 2025's tropical primary forest loss. Shape and position illustrative.
				</p>
				{#if !reducedMotion}
					<p class="scroll-hint" aria-hidden="true">Scroll to carry it home</p>
				{/if}
			</section>

			<section class="step-card" class:is-active={step === 1} data-step="1">
				<p>
					Moved onto Britain, the same area spreads across the middle of England. It is
					{#if londonMultiple}
						<strong>{londonMultiple}</strong>
					{:else}
						<span class="todo-inline">TODO(source)</span>
					{/if}
					times the size of Greater London (<Fig id="greater-london-area" />).
				</p>
			</section>

			<section class="step-card" class:is-active={step === 2} data-step="2">
				<p>
					On the Mercator map most of us grew up with, Britain sits where the map inflates area by
					about
					{#if mercatorBritainK}
						<strong>{mercatorBritainK}</strong>
					{:else}
						<span class="todo-inline">TODO(source)</span>
					{/if}
					times. The shape hasn't grown: its true area is unchanged.
				</p>
			</section>

			<section class="step-card" class:is-active={step === 3} data-step="3">
				<p>
					Back on a true-area map, Britain shrinks to its real size. The radar that weighs forests
					sees in strips. Its first image covered
					<Fig id="biomass-scene-dimensions" />, about
					{#if gloucMultiple}
						<strong>{gloucMultiple}</strong>
					{:else}
						<span class="todo-inline">TODO(source)</span>
					{/if}
					times the area of ceremonial Gloucestershire (<Fig id="gloucestershire-area" />).
				</p>
				<p class="step-note">
					One Biomass radar scene, about the size of its first image over northern Brazil.
				</p>
			</section>

			<section class="step-card" class:is-active={step === 4} data-step="4">
				<p>
					Your turn. Grab the red shape and drag it south towards the Mediterranean or north
					towards Scandinavia, then switch the map to Mercator and watch the same area swell as it
					moves north.
				</p>
				<p class="step-note">
					Arrow keys move a focused shape; Enter sends it back to Britain.
				</p>
			</section>
		</div>
	</div>
</section>

<style>
	.act3 {
		margin-top: clamp(2rem, 5vw, 4rem);
		padding-top: clamp(1.5rem, 3vw, 2.5rem);
		border-top: 1px solid var(--rule-engraved);
	}

	/* The heading pins with the plate, so the two arrive together and stay in shot. */
	.act3-header {
		position: sticky;
		top: 0;
		z-index: 3;
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1.5rem;
		padding: 1rem 0 0.9rem;
		background: var(--paper-manilla);
		border-bottom: 1px solid var(--rule-engraved);
		margin-bottom: 1rem;
	}

	.act3-header h2 {
		margin-bottom: 0.25em;
	}

	.act3-lead {
		margin-bottom: 0;
		max-width: 62ch;
	}

	.progress {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.4rem;
	}

	.progress ol {
		display: flex;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.progress-dot {
		width: 1.5rem;
		height: 0.4rem;
		padding: 0;
		background: transparent;
		border: 1px solid var(--border-control);
		border-radius: 0;
		cursor: pointer;
		transition: background-color 300ms ease;
	}

	.progress-dot.is-done {
		background: color-mix(in srgb, var(--border-control) 45%, transparent);
	}

	.progress-dot.is-active {
		background: var(--ink-sepia);
		border-color: var(--ink-sepia);
	}

	.progress-dot:focus-visible {
		outline: 2px solid var(--accent-moss);
		outline-offset: 2px;
	}

	.progress-text {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: var(--ink-walnut);
	}

	.act3-layout {
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
		gap: clamp(1.25rem, 3vw, 2.5rem);
		align-items: start;
	}

	.act3-stage {
		position: sticky;
		top: var(--act3-head, 1rem);
		z-index: 2;
		background: var(--paper-manilla);
	}

	.map-wrap {
		position: relative;
		width: 100%;
	}

	.map-svg {
		display: block;
		width: 100%;
		height: auto;
		max-height: calc(100svh - var(--act3-head, 0px) - 15rem);
		background: var(--map-sea-buff);
		border-radius: 1px;
		user-select: none;
	}

	.map-svg.is-dragging {
		cursor: grabbing;
	}

	.map-sea {
		fill: var(--map-sea-buff);
	}

	.map-land {
		fill: var(--map-land-warm);
		stroke: var(--ink-walnut);
		stroke-width: 0.5;
		vector-effect: non-scaling-stroke;
	}

	.map-graticule {
		fill: none;
		stroke: var(--rule-engraved);
		stroke-width: 0.5;
		vector-effect: non-scaling-stroke;
	}

	.map-borders {
		fill: none;
		stroke: var(--ink-walnut);
		stroke-width: 0.5;
		vector-effect: non-scaling-stroke;
	}

	.map-uk {
		fill: none;
		stroke: var(--ink-sepia);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}

	.map-sphere-outline {
		fill: none;
		stroke: var(--ink-walnut);
		stroke-width: 0.75;
		vector-effect: non-scaling-stroke;
	}

	.footprint-ghost {
		fill: none;
		stroke-width: 1;
		stroke-dasharray: 4 3;
		opacity: 0.7;
		pointer-events: none;
		vector-effect: non-scaling-stroke;
	}

	.footprint-ghost-loss {
		stroke: var(--accent-sienna);
	}

	.footprint-ghost-scene {
		stroke: var(--accent-ochre);
	}

	.footprint {
		pointer-events: none;
		touch-action: none;
		stroke-width: 1.25;
		vector-effect: non-scaling-stroke;
		transition: opacity 300ms cubic-bezier(0.2, 0, 0, 1);
	}

	.footprint.is-live {
		pointer-events: auto;
		cursor: grab;
	}

	.footprint:focus {
		outline: none;
	}

	.callout-halo {
		fill: none;
		stroke: var(--accent-sienna);
		stroke-width: 1.5;
		vector-effect: non-scaling-stroke;
	}

	.callout-leader {
		stroke: var(--ink-sepia);
		stroke-width: 0.75;
		vector-effect: non-scaling-stroke;
	}

	.callout-text {
		font-family: var(--font-mono);
		font-size: 14px;
		fill: var(--ink-sepia);
		paint-order: stroke;
		stroke: var(--map-sea-buff);
		stroke-width: 4px;
		stroke-linejoin: round;
	}

	.callout-drag {
		font-size: 15px;
		pointer-events: none;
	}

	.cartouche-hint {
		margin: 0.5rem 0 0;
		padding-top: 0.4rem;
		border-top: 1px solid var(--rule-engraved);
		font-family: var(--font-sans);
		font-size: 0.85rem;
		line-height: 1.4;
		color: var(--ink-walnut);
		max-width: none;
	}

	.scroll-hint {
		margin-top: 1.5rem;
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: var(--ink-walnut);
	}

	.scroll-hint::after {
		content: ' ↓';
		display: inline-block;
		animation: nudge 1.6s ease-in-out infinite;
	}

	@keyframes nudge {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(5px);
		}
	}

	.footprint:focus-visible {
		outline: 2px solid var(--border-control);
		outline-offset: 2px;
		stroke-width: 2.25;
	}

	.footprint-loss {
		fill: color-mix(in oklab, var(--accent-sienna) 35%, transparent);
		stroke: var(--accent-sienna);
	}

	.footprint-loss.is-dimmed {
		opacity: 0.15;
	}

	.footprint-scene {
		fill: color-mix(in oklab, var(--accent-ochre) 35%, transparent);
		stroke: var(--accent-ochre);
	}

	.footprint.is-selected {
		stroke-width: 1.75;
	}

	.scale-line {
		stroke: var(--ink-walnut);
		stroke-width: 1;
	}

	.scale-label {
		font-family: var(--font-mono);
		font-size: 11px;
		fill: var(--ink-walnut);
		font-variant-numeric: tabular-nums;
	}

	.cartouche {
		margin-top: 0.65rem;
		padding: 0.55rem 0.75rem;
		background: var(--paper-vellum);
		border: 1px solid var(--border-control);
		border-radius: 2px;
		font-family: var(--font-mono);
		font-size: clamp(0.8125rem, 0.79rem + 0.08vw, 0.9375rem);
		font-variant-numeric: tabular-nums;
		line-height: 1.25;
		color: var(--ink-sepia);
	}

	.cartouche-title {
		font-family: var(--font-sans);
		font-weight: 500;
		font-size: 0.875rem;
		color: var(--ink-sepia);
		margin-bottom: 0.35rem;
		padding-bottom: 0.3rem;
		border-bottom: 1px solid var(--rule-engraved);
	}

	.cartouche-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.4rem 0.75rem;
		margin: 0;
	}

	.cartouche-grid dt {
		font-family: var(--font-sans);
		font-weight: 500;
		font-size: 0.75rem;
		color: var(--ink-walnut);
	}

	.cartouche-grid dd {
		margin: 0.1rem 0 0;
		color: var(--ink-sepia);
	}

	.controls-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
		justify-content: space-between;
		margin-top: 0.75rem;
		padding-top: 0.65rem;
		border-top: 1px solid var(--rule-engraved);
	}

	.proj-group {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}

	.ctrl-btn {
		min-height: 44px;
		padding: 0.45rem 0.8rem;
		font-family: var(--font-sans);
		font-size: clamp(0.875rem, 0.85rem + 0.08vw, 0.9375rem);
		font-weight: 500;
		line-height: 1.2;
		color: var(--ink-sepia);
		background: var(--paper-vellum);
		border: 1px solid var(--border-control);
		border-radius: 2px;
		cursor: pointer;
		transition:
			background-color 200ms cubic-bezier(0.2, 0, 0, 1),
			color 200ms cubic-bezier(0.2, 0, 0, 1);
	}

	.ctrl-btn:hover {
		background: var(--paper-cardstock);
	}

	.ctrl-btn.is-active {
		background: var(--accent-moss);
		color: var(--paper-vellum);
		border-color: var(--accent-moss);
	}

	.ctrl-btn:focus-visible {
		outline: 2px solid var(--border-control);
		outline-offset: 2px;
	}

	.act3-steps {
		display: flex;
		flex-direction: column;
		gap: 0;
		padding-top: 18vh;
		padding-bottom: 30vh;
	}

	.step-card {
		max-width: 36ch;
		min-height: 72vh;
		padding: 1.5rem 0;
		border-top: 1px solid var(--rule-engraved);
		opacity: 0.55;
		transition: opacity 300ms cubic-bezier(0.2, 0, 0, 1);
	}

	.step-card:first-child {
		border-top: none;
	}

	.step-card.is-active {
		opacity: 1;
	}

	.step-note {
		font-size: clamp(0.875rem, 0.857rem + 0.094vw, 0.9375rem);
		line-height: 1.4;
		color: var(--ink-walnut);
		margin-bottom: 0;
	}

	.todo-inline {
		color: var(--accent-sienna);
		font-family: var(--font-mono);
	}

	/* Mobile: sticky visual stage above steps, solid backdrop so step text never covers it */
	@media (max-width: 767px) {
		.act3-header {
			position: static;
			flex-direction: column;
			align-items: flex-start;
		}

		.act3-stage {
			top: 0;
		}

		.act3-steps {
			padding-top: 4vh;
		}

		.act3-layout {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.75rem;
		}

		.act3-stage {
			position: sticky;
			top: 0;
			padding-block: 0.35rem;
			z-index: 5;
			background: var(--paper-manilla);
		}

		.step-card {
			max-width: 66ch;
			min-height: 45vh;
			padding: 1rem 0;
			opacity: 1;
		}

		.cartouche-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	/* Reduced motion: stacked steps above final plate, no transitions */
	.act3.reduced-motion .act3-layout {
		grid-template-columns: minmax(0, 1fr);
		gap: 1.5rem;
	}

	.act3.reduced-motion .act3-header {
		position: static;
	}

	.act3.reduced-motion .act3-steps {
		order: 1;
		padding: 0;
	}

	.act3.reduced-motion .act3-stage {
		order: 2;
		position: static;
	}

	.act3.reduced-motion .step-card {
		max-width: 66ch;
		min-height: auto;
		padding: 0.75rem 0;
		opacity: 1;
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.act3-layout {
			grid-template-columns: minmax(0, 1fr);
			gap: 1.5rem;
		}

		.act3-header {
			position: static;
		}

		.act3-steps {
			order: 1;
			padding: 0;
		}

		.act3-stage {
			order: 2;
			position: static;
		}

		.scroll-hint::after {
			animation: none;
		}

		.step-card {
			max-width: 66ch;
			min-height: auto;
			padding: 0.75rem 0;
			opacity: 1;
			transition: none;
		}

		.footprint,
		.ctrl-btn {
			transition: none;
		}
	}
</style>
