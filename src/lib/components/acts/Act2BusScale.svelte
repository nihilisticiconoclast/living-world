<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import Neatline from '../Neatline.svelte';
	import ActHeader from '../ActHeader.svelte';
	import { trackMobileOffset } from '../../scrolly/mobileOffset';
	import Fig from '../Fig.svelte';
	import BusGlyph from '../BusGlyph.svelte';
	import { claim, claimYear, num } from '../../data/claims.ts';

	// Year of the Bunce equations, from the verified claim's sentence (rule 12: no typed years).
	const bunceYear = claimYear('wytham-agb-allometric');

	interface WythamTree {
		tree_id: string;
		x: number;
		y: number;
		dbh_cm: number;
		volume_m3: number;
		live: boolean;
	}

	interface WythamDataset {
		grain: string;
		plot: {
			area_ha: number;
			width_m?: number;
			height_m?: number;
			origin: string;
			units: string;
		};
		trees: WythamTree[];
	}

	interface BusSegment {
		id: string;
		x: number;
		y: number;
		variant: 'ghost' | 'solid' | 'extra';
		startFraction: number;
		endFraction: number;
	}

	// Fixed SVG canvas with shared metric scale (1 SVG unit = 1/WORLD_SCALE metres at zoom 1)
	const VIEW_W = 800;
	const VIEW_H = 718;
	const HECTARE_SIDE_M = 100;
	const HECTARE_AREA_M2 = HECTARE_SIDE_M * HECTARE_SIDE_M;
	const WORLD_SPAN_X_ZOOM1 = 136; // metres across VIEW_W at zoom = 1
	const WORLD_SCALE = VIEW_W / WORLD_SPAN_X_ZOOM1; // 5.882352941... SVG units per metre
	const SCALE_BAR_PX = 20 * WORLD_SCALE; // 117.647 SVG units: 20 m @ 1x, 10 m @ 2x, 25 m @ 0.8x

	// Parked bus block: 4 columns x rows with 1 m gaps, inset 10 m from the NW corner of the hectare
	// so zooming 2x onto the block keeps both the west (x = 0) and north (y = 0) hectare edges visible.
	const BUS_COLS = 4;
	const BUS_GAP_M = 1;
	const BUS_BLOCK_X = 10;
	const BUS_BLOCK_Y = 10;

	// Pure proportional radius factor: r_m = (dbh_cm / 100) * TREE_RADIUS_SCALE => area = pi * r^2 proportional to DBH^2
	const TREE_RADIUS_SCALE = 2.4;
	// Uniform map symbol for a tree in steps 1–3 (OS-style woodland ring). Illustrative size,
	// not a crown measurement: only the positions are data.
	const WOODLAND_SYMBOL_R = 1.7;

	const fmtOne = new Intl.NumberFormat('en-GB', {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1
	});

	// --- Verified claims from sources.json (null when unverified -> TODO(source) and no shapes drawn) ---
	const agbTls = num('wytham-agb-tls');
	const agbAllometric = num('wytham-agb-allometric');
	const busWeight = num('bus-unladen-weight');
	const busLength = num('bus-length');
	const busWidth = num('bus-width');
	const largeTreeDiameterCm = num('wytham-large-tree-diameter');
	const plotAreaHa = num('wytham-plot-area');
	const pitchClaim = claim('football-pitch-dimensions');

	function parseDimensionsM(val: number | string | undefined): [number, number] | null {
		if (typeof val !== 'string') return null;
		const m = /(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)/.exec(val);
		if (!m) return null;
		const a = Number(m[1]);
		const b = Number(m[2]);
		return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 ? [a, b] : null;
	}

	const pitchDims = parseDimensionsM(pitchClaim?.value);
	const pitchMultiple =
		pitchDims !== null ? HECTARE_AREA_M2 / (pitchDims[0] * pitchDims[1]) : null;
	const pitchMultipleText = pitchMultiple !== null ? fmtOne.format(pitchMultiple) : null;

	// Computed bus counts (never typed, never rounded away in geometry)
	const busesAllometric =
		agbAllometric !== null && busWeight !== null && busWeight > 0
			? agbAllometric / busWeight
			: null;
	const busesTls =
		agbTls !== null && busWeight !== null && busWeight > 0 ? agbTls / busWeight : null;
	const busesExtra =
		busesTls !== null && busesAllometric !== null ? busesTls - busesAllometric : null;

	const busesAllometricText =
		busesAllometric !== null ? fmtOne.format(busesAllometric) : null;
	const busesTlsText = busesTls !== null ? fmtOne.format(busesTls) : null;
	const busesExtraText = busesExtra !== null ? fmtOne.format(busesExtra) : null;

	const canDrawBuses = busLength !== null && busWidth !== null && busLength > 0 && busWidth > 0;

	function slotOrigin(index: number): { x: number; y: number } {
		const col = index % BUS_COLS;
		const row = Math.floor(index / BUS_COLS);
		const len = busLength ?? 0;
		const wid = busWidth ?? 0;
		return {
			x: BUS_BLOCK_X + col * (len + BUS_GAP_M),
			y: BUS_BLOCK_Y + row * (wid + BUS_GAP_M)
		};
	}

	function buildGhostSegments(count: number | null): BusSegment[] {
		if (!canDrawBuses || count === null || count <= 0) return [];
		const segs: BusSegment[] = [];
		const slots = Math.ceil(count);
		for (let i = 0; i < slots; i++) {
			const end = Math.min(1, count - i);
			if (end <= 1e-6) continue;
			const pos = slotOrigin(i);
			segs.push({
				id: `ghost-${i}`,
				x: pos.x,
				y: pos.y,
				variant: 'ghost',
				startFraction: 0,
				endFraction: end
			});
		}
		return segs;
	}

	function buildSolidSegments(baseCount: number | null, totalCount: number | null): BusSegment[] {
		if (!canDrawBuses || totalCount === null || totalCount <= 0) return [];
		const splitAt = baseCount !== null && baseCount > 0 ? Math.min(baseCount, totalCount) : totalCount;
		const segs: BusSegment[] = [];
		const slots = Math.ceil(totalCount);

		for (let i = 0; i < slots; i++) {
			const slotEnd = Math.min(1, totalCount - i);
			if (slotEnd <= 1e-6) continue;
			const pos = slotOrigin(i);

			const solidEnd = Math.max(0, Math.min(slotEnd, splitAt - i));
			if (solidEnd > 1e-6) {
				segs.push({
					id: `solid-${i}`,
					x: pos.x,
					y: pos.y,
					variant: 'solid',
					startFraction: 0,
					endFraction: solidEnd
				});
			}

			if (slotEnd - solidEnd > 1e-6) {
				segs.push({
					id: `extra-${i}`,
					x: pos.x,
					y: pos.y,
					variant: 'extra',
					startFraction: solidEnd,
					endFraction: slotEnd
				});
			}
		}
		return segs;
	}

	const ghostSegments = buildGhostSegments(busesAllometric);
	const solidSegments = buildSolidSegments(busesAllometric, busesTls);

	const gridTicks = [10, 20, 30, 40, 50, 60, 70, 80, 90];

	// --- Reactive state (Svelte 5 runes) ---
	const STEP_COUNT = 4;
	let step = $state(0);
	let headHeight = $state(0);

	function goToStep(i: number) {
		const card = stepsContainer?.querySelectorAll<HTMLElement>('[data-step]')[i];
		card?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
	}
	let reducedMotion = $state(false);
	let showBusesOnFinal = $state(false);
	let trees = $state<WythamTree[]>([]);
	let plotWidthM = $state(140);
	let plotHeightM = $state(100);
	let treesFetched = $state(false);

	let sectionEl: HTMLElement | undefined = $state();
	let stepsContainer: HTMLElement | undefined = $state();
	let pinEl: HTMLElement | undefined = $state();


	const liveTrees = $derived(trees.filter((t) => t.live));
	const giantTrees = $derived(
		largeTreeDiameterCm !== null
			? liveTrees.filter((t) => t.dbh_cm > largeTreeDiameterCm)
			: []
	);
	const regularTrees = $derived(
		largeTreeDiameterCm !== null
			? liveTrees.filter((t) => t.dbh_cm <= largeTreeDiameterCm)
			: liveTrees
	);

	// Camera framing per step:
	// - Step 0 (step 1): zoom = 1.0, full 100 x 100 m hectare + 105 x 68 m pitch centred
	// - Steps 1–2 (steps 2–3): zoom = 2.0, zoomed onto parked bus block with NW hectare edges visible
	// - Step 3 (step 4) & reduced motion: zoom = 0.8, full 140 x 100 m (1.4 ha) Wytham plot + 1 ha frame
	interface CameraSpec {
		zoom: number;
		originX: number; // world metres at left edge of SVG
		originY: number; // world metres at top edge of SVG
		scaleBarTotalM: number;
		scaleBarMidM: number | null;
		scaleBarDivisions: number;
	}

	const camera = $derived.by((): CameraSpec => {
		if (reducedMotion || step >= 3) {
			return {
				zoom: 0.8,
				originX: -15,
				originY: -18,
				scaleBarTotalM: 25,
				scaleBarMidM: null,
				scaleBarDivisions: 5
			};
		}
		if (step === 1 || step === 2) {
			return {
				zoom: 2.0,
				originX: -4,
				originY: -4,
				scaleBarTotalM: 10,
				scaleBarMidM: 5,
				scaleBarDivisions: 2
			};
		}
		return {
			zoom: 1.0,
			originX: -18,
			originY: -11,
			scaleBarTotalM: 20,
			scaleBarMidM: 10,
			scaleBarDivisions: 2
		};
	});

	const cameraTransform = $derived(
		`translate(${(-camera.originX * camera.zoom * WORLD_SCALE).toFixed(3)}px, ${(-camera.originY * camera.zoom * WORLD_SCALE).toFixed(3)}px) scale(${camera.zoom})`
	);

	const showPitch = $derived(!reducedMotion && step === 0 && pitchDims !== null);
	const showGhostLayer = $derived(!reducedMotion && step === 1);
	const showSolidLayer = $derived(
		reducedMotion ? showBusesOnFinal : step === 2 || (step === 3 && showBusesOnFinal)
	);
	const showGhostOverlayOnSolid = $derived(
		(!reducedMotion && step === 2) || ((reducedMotion || step === 3) && showBusesOnFinal)
	);
	const showTreesLayer = $derived(reducedMotion || step >= 3);
	const showWoodland = $derived(!reducedMotion && step <= 2);
	const woodlandTrees = $derived(liveTrees.filter((t) => t.x >= 0 && t.x <= HECTARE_SIDE_M));
	const showPlotExtension = $derived(reducedMotion || step >= 3);
	const showOverlayToggle = $derived(reducedMotion || step >= 3);

	async function loadWythamTrees() {
		if (treesFetched) return;
		treesFetched = true;
		try {
			const res = await fetch(asset('/data/wytham_trees.json'));
			if (!res.ok) return;
			const data = (await res.json()) as WythamDataset;
			if (Array.isArray(data.trees)) {
				trees = data.trees;
			}
			if (data.plot?.width_m && data.plot.width_m > 0) {
				plotWidthM = data.plot.width_m;
			}
			if (data.plot?.height_m && data.plot.height_m > 0) {
				plotHeightM = data.plot.height_m;
			}
		} catch {
			// If static/data/wytham_trees.json is absent or unreachable, Step 4 renders its text with no dots.
		}
	}

	const svgTitleText = $derived.by(() => {
		if (busesAllometricText && busesTlsText) {
			return `One hectare of Wytham Woods holds the weight of ${busesTlsText} London buses, compared with ${busesAllometricText} predicted by ${bunceYear} formulas`;
		}
		return 'One hectare of Wytham Woods compared by allometric formulas, terrestrial laser scanning, and individual tree diameters';
	});

	const svgDescText = $derived.by(() => {
		const parts = [
			'Plan-view plate of a 100 by 100 metre hectare of Wytham Woods, Oxfordshire, at true scale with a 10 metre grid and live scale bar.'
		];
		if (pitchDims && pitchMultipleText) {
			parts.push(
				`Step 1 overlays a ${pitchDims[0]} by ${pitchDims[1]} metre football pitch (${pitchMultipleText} pitches per hectare).`
			);
		}
		if (busesAllometricText && busesTlsText && busesExtraText) {
			parts.push(
				`Step 2 parks ${busesAllometricText} ghost New Routemaster buses for the ${bunceYear} allometric estimate; Step 3 fills ${busesTlsText} solid buses for laser scanning, highlighting the ${busesExtraText} missed buses in sienna.`
			);
		}
		if (liveTrees.length > 0 && largeTreeDiameterCm !== null) {
			parts.push(
				`Step 4 maps all ${liveTrees.length} live trees across the 1.4 hectare study plot sized by stem basal area, highlighting ${giantTrees.length} giant trees wider than ${largeTreeDiameterCm} cm in ochre.`
			);
		} else {
			parts.push(
				'Step 4 maps the live trees of the Wytham Woods plot sized by stem diameter, highlighting the largest trees that hold half the biomass.'
			);
		}
		return parts.join(' ');
	});

	onMount(() => {
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		const applyMotionPref = (matches: boolean) => {
			reducedMotion = matches;
			if (matches) {
				step = 3;
				showBusesOnFinal = true;
			}
		};
		applyMotionPref(mq.matches);

		const onMotionChange = (ev: MediaQueryListEvent) => applyMotionPref(ev.matches);
		mq.addEventListener('change', onMotionChange);

		// Lazy-load wytham_trees.json when Act II scrolls into view (never at module load)
		let fetchObserver: IntersectionObserver | null = null;
		if (sectionEl && typeof IntersectionObserver !== 'undefined') {
			fetchObserver = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) {
						void loadWythamTrees();
						fetchObserver?.disconnect();
						fetchObserver = null;
					}
				},
				{ threshold: 0.01 }
			);
			fetchObserver.observe(sectionEl);
		}

		// Scrollama drives step transitions when motion is enabled
		let scroller: { destroy: () => void; resize: () => void } | null = null;
		let onResize: (() => void) | null = null;
		let stopOffset: (() => void) | null = null;
		let destroyed = false;

		if (!mq.matches && stepsContainer) {
			import('scrollama').then(({ default: scrollama }) => {
				if (destroyed || !stepsContainer) return;
				const stepNodes = Array.from(
					stepsContainer.querySelectorAll<HTMLElement>('[data-step]')
				);
				if (stepNodes.length === 0) return;

				const instance = scrollama();
				instance
					.setup({
						step: stepNodes,
						offset: 0.5
					})
					.onStepEnter(({ index }) => {
						if (!reducedMotion) {
							step = index;
						}
					});
				scroller = instance;
				// Phones: trigger each step just below the pinned plate (P2-13).
				stopOffset = trackMobileOffset(instance, pinEl, 0.5);
				onResize = () => instance.resize();
				window.addEventListener('resize', onResize);
			});
		}

		return () => {
			destroyed = true;
			mq.removeEventListener('change', onMotionChange);
			fetchObserver?.disconnect();
			stopOffset?.();
			scroller?.destroy();
			if (onResize) window.removeEventListener('resize', onResize);
		};
	});
</script>

<section
	bind:this={sectionEl}
	class="act2"
	class:reduced-motion={reducedMotion}
	aria-labelledby="act2-heading"
	data-act2-step={step}
	data-act2-zoom={camera.zoom}
	style:--act2-head={`${headHeight}px`}
>
	<ActHeader
		id="act2-heading"
		title="Act II: The hidden weight of a hectare"
		{step}
		count={STEP_COUNT}
		{reducedMotion}
		onGo={goToStep}
		lastLabel="4 of 4"
		bind:height={headHeight}
	>
		<p>
			The old formulas missed almost half the wood in Wytham Woods, and it was hiding in a few giant
			trees.
		</p>
	</ActHeader>

	<div class="act2-layout">
		<div class="act2-stage">
			<Neatline
				title="Plate II — One hectare of Wytham Woods, Oxfordshire"
				source="Trees: Calders et al. (2022), Zenodo 10.5281/zenodo.7307956 (CC BY 4.0); 1 Mg = 1 t. New Routemaster dimensions and unladen weight: TfL / Wrightbus specification. Pitch: FIFA Stadium Guidelines."
				background="vellum"
			>
				<div class="plate-wrap" bind:this={pinEl}>
					<svg
						class="plate-svg"
						viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
						role="img"
						aria-labelledby="act2-svg-title act2-svg-desc"
					>
						<title id="act2-svg-title">{svgTitleText}</title>
						<desc id="act2-svg-desc">{svgDescText}</desc>

						<!-- Paper background of the planimetric plate -->
						<rect class="plate-paper" x="0" y="0" width={VIEW_W} height={VIEW_H} />

						<!-- Metric world stage: CSS transform handles zoom cleanly (transform only) -->
						<g
							class="stage-camera"
							style:transform={cameraTransform}
							style={`--stage-zoom: ${camera.zoom};`}
						>
							<g transform={`scale(${WORLD_SCALE})`}>
								<!-- Optional 1.4 ha study plot extension (100..140 m) visible in Step 4 / reduced motion -->
								<g class="layer-fade" class:is-visible={showPlotExtension}>
									<rect
										class="plot-extension"
										x={HECTARE_SIDE_M}
										y="0"
										width={Math.max(0, plotWidthM - HECTARE_SIDE_M)}
										height={plotHeightM}
									/>
									{#each [110, 120, 130] as gx}
										{#if gx < plotWidthM}
											<line class="hectare-grid-ext" x1={gx} y1="0" x2={gx} y2={plotHeightM} />
										{/if}
									{/each}
									{#each gridTicks as gy}
										<line
											class="hectare-grid-ext"
											x1={HECTARE_SIDE_M}
											y1={gy}
											x2={plotWidthM}
											y2={gy}
										/>
									{/each}
									<text class="plot-annotation" x={plotWidthM} y="-3.2" text-anchor="end">
										{#if plotAreaHa !== null}
											Full {plotAreaHa} ha study plot ({plotWidthM} × {plotHeightM} m)
										{:else}
											Study plot extension
										{/if}
									</text>
								</g>

								<!-- 100 m x 100 m hectare reference square -->
								<rect
									class="hectare-fill"
									data-hectare-square="true"
									x="0"
									y="0"
									width={HECTARE_SIDE_M}
									height={HECTARE_SIDE_M}
								/>

								<!-- 10 m engraved grid -->
								{#each gridTicks as t}
									<line class="hectare-grid" x1={t} y1="0" x2={t} y2={HECTARE_SIDE_M} />
									<line class="hectare-grid" x1="0" y1={t} x2={HECTARE_SIDE_M} y2={t} />
								{/each}

								<!-- Steps 1–3: the hectare's real trees as faint woodland rings, so the square reads as a wood -->
								<g class="layer-fade woodland-layer" class:is-visible={showWoodland} data-layer="woodland">
									{#each woodlandTrees as tree (tree.tree_id)}
										<circle class="woodland-ring" cx={tree.x} cy={plotHeightM - tree.y} r={WOODLAND_SYMBOL_R} />
									{/each}
								</g>

								<!-- Hectare outer boundary (remains visible as reference when zoomed 2x) -->
								<rect
									class="hectare-border"
									x="0"
									y="0"
									width={HECTARE_SIDE_M}
									height={HECTARE_SIDE_M}
								/>

								<!-- Hectare dimension labels along north & west margins -->
								<text class="hectare-label" x="0" y="-2.2" text-anchor="start">
									One hectare of Wytham Woods · 100 × 100 m
								</text>
								<text class="axis-tick" x="50" y="104.2" text-anchor="middle">100 m</text>

								<!-- Step 1: Football pitch outline (105 m x 68 m) centred on the hectare -->
								{#if pitchDims}
									{@const pw = pitchDims[0]}
									{@const ph = pitchDims[1]}
									{@const px = (HECTARE_SIDE_M - pw) / 2}
									{@const py = (HECTARE_SIDE_M - ph) / 2}
									<g class="layer-fade pitch-layer" class:is-visible={showPitch} data-layer="pitch">
										<rect class="pitch-outline" x={px} y={py} width={pw} height={ph} />
										<!-- Halfway line & centre circle (9.15 m radius, FIFA standard markings) -->
										<line
											class="pitch-marking"
											x1={HECTARE_SIDE_M / 2}
											y1={py}
											x2={HECTARE_SIDE_M / 2}
											y2={py + ph}
										/>
										<circle
											class="pitch-marking"
											cx={HECTARE_SIDE_M / 2}
											cy={HECTARE_SIDE_M / 2}
											r="9.15"
										/>
										<!-- Penalty boxes (16.5 m deep x 40.32 m wide) -->
										<rect
											class="pitch-marking"
											x={px}
											y={HECTARE_SIDE_M / 2 - 20.16}
											width="16.5"
											height="40.32"
										/>
										<rect
											class="pitch-marking"
											x={px + pw - 16.5}
											y={HECTARE_SIDE_M / 2 - 20.16}
											width="16.5"
											height="40.32"
										/>
										<text class="pitch-label" x={HECTARE_SIDE_M / 2} y={py - 2.4} text-anchor="middle">
											Football pitch · {pw} × {ph} m
										</text>
									</g>
								{/if}

								<!-- Step 4 & reduced motion: live trees from wytham_trees.json (area proportional to DBH^2) -->
								<g
									class="layer-fade trees-layer"
									class:is-visible={showTreesLayer}
									data-layer="trees"
									data-live-count={liveTrees.length}
									data-giant-count={giantTrees.length}
								>
									{#each regularTrees as tree (tree.tree_id)}
										<circle
											class="tree-dot tree-regular"
											cx={tree.x}
											cy={plotHeightM - tree.y}
											r={(tree.dbh_cm / 100) * TREE_RADIUS_SCALE}
										/>
									{/each}
									{#each giantTrees as tree (tree.tree_id)}
										<circle
											class="tree-dot tree-giant"
											data-tree-giant="true"
											data-dbh-cm={tree.dbh_cm}
											cx={tree.x}
											cy={plotHeightM - tree.y}
											r={(tree.dbh_cm / 100) * TREE_RADIUS_SCALE}
										/>
									{/each}
								</g>

								<!-- Step 2: Ghost buses (allometric B1) -->
								<g
									class="layer-fade buses-layer"
									class:is-visible={showGhostLayer}
									data-layer="ghost-buses"
								>
									{#each ghostSegments as seg (seg.id)}
										<BusGlyph
											x={seg.x}
											y={seg.y}
											variant="ghost"
											startFraction={seg.startFraction}
											endFraction={seg.endFraction}
											clipId={`act2-${seg.id}`}
										/>
									{/each}
								</g>

								<!-- Step 3 (and final plate overlay): Solid buses (B1 moss + extra sienna = B2) -->
								<g
									class="layer-fade buses-layer"
									class:is-visible={showSolidLayer}
									data-layer="solid-buses"
								>
									{#each solidSegments as seg (seg.id)}
										<BusGlyph
											x={seg.x}
											y={seg.y}
											variant={seg.variant}
											startFraction={seg.startFraction}
											endFraction={seg.endFraction}
											clipId={`act2-${seg.id}`}
										/>
									{/each}
									{#if showGhostOverlayOnSolid}
										<!-- Subtle dashed reference contour around the allometric ghost boundary -->
										{#each ghostSegments as seg (seg.id)}
											<BusGlyph
												x={seg.x}
												y={seg.y}
												variant="ghost"
												startFraction={seg.startFraction}
												endFraction={seg.endFraction}
												clipId={`act2-over-${seg.id}`}
											/>
										{/each}
									{/if}
								</g>
							</g>
						</g>

						<!-- Fixed-pixel-width scale bar HUD: length updates with zoom (20 m -> 10 m -> 25 m) -->
						<g
							class="scale-bar"
							data-testid="act2-scale-bar"
							data-scale-metres={camera.scaleBarTotalM}
							transform={`translate(24, ${VIEW_H - 30})`}
						>
							<rect
								class="scale-bar-bg"
								x="-10"
								y="-26"
								width={SCALE_BAR_PX + 54}
								height="38"
								rx="2"
								ry="2"
							/>
							{#each Array.from({ length: camera.scaleBarDivisions }, (_, i) => i) as idx}
								{@const segW = SCALE_BAR_PX / camera.scaleBarDivisions}
								<rect
									class={idx % 2 === 0 ? 'scale-seg-dark' : 'scale-seg-light'}
									x={idx * segW}
									y="-4"
									width={segW}
									height="6"
								/>
							{/each}
							<line class="scale-tick" x1="0" y1="-8" x2="0" y2="2" />
							{#if camera.scaleBarMidM !== null}
								<line
									class="scale-tick"
									x1={SCALE_BAR_PX / 2}
									y1="-8"
									x2={SCALE_BAR_PX / 2}
									y2="2"
								/>
							{/if}
							<line class="scale-tick" x1={SCALE_BAR_PX} y1="-8" x2={SCALE_BAR_PX} y2="2" />

							<text class="scale-label" x="0" y="-12" text-anchor="start">0</text>
							{#if camera.scaleBarMidM !== null}
								<text class="scale-label" x={SCALE_BAR_PX / 2} y="-12" text-anchor="middle">
									{camera.scaleBarMidM}
								</text>
							{/if}
							<text class="scale-label" x={SCALE_BAR_PX} y="-12" text-anchor="start" dx="-6">
								{camera.scaleBarTotalM} m
							</text>
						</g>
					</svg>

					<!-- Plate legend strip (colour + form; updates with active step) -->
					<div class="plate-legend" aria-live="polite">
						<div class="legend-items">
							{#if showPitch && pitchDims}
								<span class="legend-item">
									<span class="swatch swatch-pitch" aria-hidden="true"></span>
									<span>Football pitch ({pitchDims[0]} × {pitchDims[1]} m)</span>
								</span>
							{/if}

							{#if showGhostLayer}
								<span class="legend-item">
									<span class="swatch swatch-ghost" aria-hidden="true"></span>
									<span>
										{bunceYear} formulas:
										{#if busesAllometricText}
											<span class="mono-val">{busesAllometricText} buses</span>
										{:else}
											<span class="todo-inline">TODO(source)</span>
										{/if}
									</span>
								</span>
							{/if}

							{#if showSolidLayer}
								<span class="legend-item">
									<span class="swatch swatch-moss" aria-hidden="true"></span>
									<span>
										Old formulas:
										{#if busesAllometricText}
											<span class="mono-val">{busesAllometricText}</span>
										{:else}
											<span class="todo-inline">TODO(source)</span>
										{/if}
									</span>
								</span>
								<span class="legend-item">
									<span class="swatch swatch-sienna" aria-hidden="true"></span>
									<span>
										Missed wood:
										{#if busesExtraText}
											<span class="mono-val">+{busesExtraText}</span>
										{:else}
											<span class="todo-inline">TODO(source)</span>
										{/if}
									</span>
								</span>
							{/if}

							{#if showTreesLayer}
								<span class="legend-item">
									<svg class="swatch-dot" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
										<circle cx="7" cy="7" r="5" class="tree-giant" />
									</svg>
									<span>
										{#if largeTreeDiameterCm !== null}
											Giants (&gt; {largeTreeDiameterCm} cm DBH{#if giantTrees.length > 0}:
												<span class="mono-val">{giantTrees.length}</span>{/if})
										{:else}
											Giants (<span class="todo-inline">TODO(source)</span>)
										{/if}
									</span>
								</span>
								<span class="legend-item">
									<svg class="swatch-dot" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
										<circle cx="6" cy="6" r="4" class="tree-regular" />
									</svg>
									<span>
										Other live stems{#if regularTrees.length > 0}{' '}(<span class="mono-val"
												>{regularTrees.length}</span
											>){/if}
									</span>
								</span>
							{/if}
						</div>

						{#if showOverlayToggle}
							<button
								type="button"
								class="ctrl-btn"
								class:is-active={showBusesOnFinal}
								aria-pressed={showBusesOnFinal}
								onclick={() => (showBusesOnFinal = !showBusesOnFinal)}
							>
								{showBusesOnFinal ? 'Hide buses' : 'Overlay buses'}
							</button>
						{/if}
					</div>
				</div>
			</Neatline>
		</div>

		<div class="act2-steps" bind:this={stepsContainer}>
			<section class="step-card" class:is-active={step === 0} data-step="0">
				<p class="step-kicker"><b>01</b> · One hectare</p>
				<p>
					This square is one hectare of Wytham Woods, Oxfordshire. Each faint ring is one of its
					trees, where the laser found it. It is 100 metres a side, about
					{#if pitchMultipleText}
						<strong>{pitchMultipleText}</strong>
					{:else}
						<span class="todo-inline">TODO(source)</span>
					{/if}
					football pitches (<Fig id="football-pitch-dimensions" /> each).
				</p>
			</section>

			<section class="step-card" class:is-active={step === 1} data-step="1">
				<p class="step-kicker"><b>02</b> · The old formulas</p>
				<p>
					Weighed with Bunce's {bunceYear} formulas, its trees come to
					<Fig id="wytham-agb-allometric" />: the weight of
					{#if busesAllometricText}
						<strong>{busesAllometricText}</strong>
					{:else}
						<span class="todo-inline">TODO(source)</span>
					{/if}
					London buses (<Fig id="bus-unladen-weight" /> unladen each).
				</p>
			</section>

			<section class="step-card" class:is-active={step === 2} data-step="2">
				<p class="step-kicker"><b>03</b> · The laser count</p>
				<p>
					Laser scanning of every tree found <Fig id="wytham-agb-tls" />:
					{#if busesTlsText}
						<strong>{busesTlsText}</strong>
					{:else}
						<span class="todo-inline">TODO(source)</span>
					{/if}
					buses. The formulas missed
					{#if busesExtraText}
						<strong>{busesExtraText}</strong>
					{:else}
						<span class="todo-inline">TODO(source)</span>
					{/if}
					of them.
				</p>
			</section>

			<section class="step-card" class:is-active={step === 3} data-step="3">
				<p class="step-kicker"><b>04</b> · The giants</p>
				<p>
					<Fig id="wytham-large-tree-biomass-share" /> of that weight stands in the trees wider than
					<Fig id="wytham-large-tree-diameter" />, which make up
					<Fig id="wytham-large-tree-stem-share" /> of all stems: giants,
					<Fig
						id="wytham-large-trees-exceed-calibration"
						format={() => 'larger than any tree the old formulas were built on'}
					/>.
				</p>
				<p class="step-note">
					Every live stem in the <Fig id="wytham-plot-area" /> study plot is drawn with dot area
					proportional to stem basal area (DBH²), enlarged uniformly for legibility.
				</p>
			</section>
		</div>
	</div>
</section>

<style>
	.act2 {
		margin-top: clamp(2rem, 5vw, 4rem);
		padding-top: clamp(1.5rem, 3vw, 2.5rem);
		border-top: 1px solid var(--rule-engraved);
	}

	.act2-layout {
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
		gap: clamp(1.25rem, 3vw, 2.5rem);
		align-items: start;
	}

	.act2-stage {
		position: sticky;
		top: var(--act2-head, 1rem);
		z-index: 2;
		background: var(--paper-manilla);
	}

	.plate-wrap {
		width: 100%;
	}

	.plate-svg {
		display: block;
		width: 100%;
		height: auto;
		/* Keep the whole plate, legend and source on screen under the pinned heading. */
		max-height: calc(100svh - var(--act2-head, 0px) - 13rem);
		background: var(--paper-vellum);
		border-radius: 1px;
		user-select: none;
	}

	.plate-paper {
		fill: var(--paper-vellum);
	}

	.stage-camera {
		transform-origin: 0 0;
		transition: transform 300ms cubic-bezier(0.2, 0, 0, 1);
	}

	.layer-fade {
		opacity: 0;
		pointer-events: none;
		transition: opacity 300ms cubic-bezier(0.2, 0, 0, 1);
	}

	.layer-fade.is-visible {
		opacity: 1;
		pointer-events: auto;
	}

	.hectare-fill {
		fill: var(--map-land-warm);
		stroke: none;
	}

	.plot-extension {
		fill: color-mix(in oklab, var(--map-land-warm) 65%, transparent);
		stroke: var(--ink-walnut);
		stroke-width: 0.75;
		stroke-dasharray: 4 3;
		vector-effect: non-scaling-stroke;
	}

	.hectare-grid {
		stroke: var(--rule-engraved);
		stroke-width: 0.5;
		vector-effect: non-scaling-stroke;
	}

	.hectare-grid-ext {
		stroke: var(--rule-engraved);
		stroke-width: 0.5;
		opacity: 0.65;
		vector-effect: non-scaling-stroke;
	}

	.hectare-border {
		fill: none;
		stroke: var(--ink-sepia);
		stroke-width: 1.25;
		vector-effect: non-scaling-stroke;
	}

	.hectare-label {
		font-family: var(--font-sans);
		font-size: calc(3.2px / var(--stage-zoom, 1));
		font-weight: 600;
		fill: var(--ink-sepia);
	}

	.plot-annotation {
		font-family: var(--font-sans);
		font-size: 2.5px;
		font-weight: 400;
		fill: var(--ink-walnut);
	}

	.axis-tick {
		font-family: var(--font-mono);
		font-size: 2.2px;
		fill: var(--ink-walnut);
		font-variant-numeric: tabular-nums;
	}

	.pitch-outline {
		fill: color-mix(in oklab, var(--ink-walnut) 6%, transparent);
		stroke: var(--ink-walnut);
		stroke-width: 1.25;
		stroke-dasharray: 5 3;
		vector-effect: non-scaling-stroke;
	}

	.pitch-marking {
		fill: none;
		stroke: var(--ink-walnut);
		stroke-width: 0.6;
		opacity: 0.75;
		vector-effect: non-scaling-stroke;
	}

	.pitch-label {
		font-family: var(--font-sans);
		font-size: 3.4px;
		font-weight: 600;
		fill: var(--ink-sepia);
		paint-order: stroke;
		stroke: var(--map-land-warm);
		stroke-width: 1px;
	}

	.woodland-ring {
		fill: color-mix(in srgb, var(--accent-sage) 14%, transparent);
		stroke: var(--accent-sage);
		stroke-width: 0.6;
		stroke-opacity: 0.55;
		vector-effect: non-scaling-stroke;
	}

	.tree-regular {
		fill: var(--accent-moss);
		opacity: 0.3;
		stroke: none;
	}

	.tree-giant {
		fill: var(--accent-ochre);
		opacity: 0.88;
		stroke: var(--ink-sepia);
		stroke-width: 0.75;
		vector-effect: non-scaling-stroke;
	}

	.scale-bar-bg {
		fill: color-mix(in oklab, var(--paper-vellum) 92%, transparent);
		stroke: var(--rule-engraved);
		stroke-width: 0.75;
	}

	.scale-seg-dark {
		fill: var(--ink-walnut);
		stroke: var(--ink-walnut);
		stroke-width: 0.75;
	}

	.scale-seg-light {
		fill: var(--paper-vellum);
		stroke: var(--ink-walnut);
		stroke-width: 0.75;
	}

	.scale-tick {
		stroke: var(--ink-walnut);
		stroke-width: 1;
	}

	.scale-label {
		font-family: var(--font-mono);
		font-size: 12px;
		fill: var(--ink-walnut);
		font-variant-numeric: tabular-nums;
	}

	.plate-legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		align-items: center;
		justify-content: space-between;
		margin-top: 0.65rem;
		padding-top: 0.55rem;
		border-top: 1px solid var(--rule-engraved);
		font-family: var(--font-sans);
		font-size: clamp(0.8125rem, 0.79rem + 0.08vw, 0.9375rem);
		font-weight: 500;
		line-height: 1.25;
		color: var(--ink-umber);
	}

	.legend-items {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem 1rem;
		align-items: center;
	}

	.legend-item {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}

	.mono-val {
		font-family: var(--font-mono);
		font-weight: 400;
		font-variant-numeric: tabular-nums;
		color: var(--ink-sepia);
	}

	.swatch {
		display: inline-block;
		flex: none;
	}

	.swatch-pitch {
		width: 18px;
		height: 11px;
		border: 1.25px dashed var(--ink-walnut);
		border-radius: 1px;
		background: color-mix(in oklab, var(--ink-walnut) 8%, transparent);
	}

	.swatch-ghost {
		width: 18px;
		height: 9px;
		border: 1px solid var(--ink-walnut);
		border-radius: 2px;
		background: transparent;
	}

	.swatch-moss {
		width: 18px;
		height: 9px;
		border: 1px solid var(--ink-sepia);
		border-radius: 2px;
		background: var(--accent-moss);
	}

	.swatch-sienna {
		width: 18px;
		height: 9px;
		border: 1px solid var(--ink-sepia);
		border-radius: 2px;
		background: var(--accent-sienna);
	}

	.swatch-dot {
		display: block;
		flex: none;
	}

	.ctrl-btn {
		min-height: 44px;
		padding: 0.45rem 0.85rem;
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

	.act2-steps {
		display: flex;
		flex-direction: column;
		gap: 0;
		padding-top: 18vh;
		padding-bottom: 30vh;
	}

	.step-card {
		max-width: 40ch;
		min-height: 72vh;
		padding: 1.5rem 0;
		border-top: 1px solid var(--rule-engraved);
	}

	.step-card:first-child {
		border-top: none;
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
		.act2-layout {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.75rem;
		}

		.act2-stage {
			position: sticky;
			top: 0;
			padding-block: 0.35rem;
			z-index: 5;
			background: var(--paper-manilla);
		}

		.plate-svg {
			max-height: 36vh;
			width: 100%;
		}

		.plate-legend {
			margin-top: 0.4rem;
			padding-top: 0.4rem;
			gap: 0.35rem 0.75rem;
		}

		.act2-steps {
			padding-top: 4vh;
		}

		.step-card {
			max-width: 66ch;
			min-height: 48vh;
			padding: 1rem 0;
		}
	}

	/*
	 * Phones with motion (P2-13): pin only the drawing and its legend, at most 42% of the screen.
	 * The stage and neatline wrappers dissolve (display: contents) so the plate's title sits above,
	 * the drawing pins, the steps scroll beneath it, and the source line follows the last step.
	 */
	@media (max-width: 767px) and (prefers-reduced-motion: no-preference) {
		.act2:not(.reduced-motion) .act2-layout {
			gap: 0;
		}

		.act2:not(.reduced-motion) .act2-stage,
		.act2:not(.reduced-motion) .act2-stage :global(.neatline),
		.act2:not(.reduced-motion) .act2-stage :global(.neatline-inner),
		.act2:not(.reduced-motion) .act2-stage :global(.neatline-body) {
			display: contents;
		}

		.act2:not(.reduced-motion) .act2-stage :global(.neatline-title) {
			margin-bottom: 0;
		}

		.act2:not(.reduced-motion) .plate-wrap {
			position: sticky;
			top: 0;
			z-index: 5;
			padding: 0.4rem 0 0.35rem;
			background: var(--paper-manilla);
			border-bottom: 1px solid var(--rule-engraved);
		}

		.act2:not(.reduced-motion) .plate-svg {
			max-height: 27svh;
		}

		/*
		 * The legend gains lines in step 4. Reserve that room from the start so the pinned plate
		 * never grows after a step has fired (which would push it over the step's first line).
		 */
		.act2:not(.reduced-motion) .plate-legend {
			flex-wrap: nowrap;
			align-items: flex-start;
			min-height: 3.4rem;
			gap: 0.75rem;
			font-size: 0.8125rem;
		}

		.act2:not(.reduced-motion) .legend-items {
			flex-direction: column;
			align-items: flex-start;
			gap: 0.3rem;
		}

		.act2:not(.reduced-motion) .plate-legend .ctrl-btn {
			flex-shrink: 0;
		}

		.act2:not(.reduced-motion) .act2-steps {
			order: 1;
			padding-top: 1rem;
		}

		.act2:not(.reduced-motion) .act2-stage :global(.neatline-source) {
			order: 2;
			margin: 0 0 2rem;
		}

		.act2:not(.reduced-motion) .step-card {
			position: relative;
			background: var(--paper-manilla);
		}
	}

	/* Reduced motion: stacked step text above final plate (Step 3 buses + Step 4 giants), no motion */
	.act2.reduced-motion .act2-layout {
		grid-template-columns: minmax(0, 1fr);
		gap: 1.5rem;
	}

	.act2.reduced-motion .act2-steps {
		order: 1;
		padding: 0;
	}

	.act2.reduced-motion .act2-stage {
		order: 2;
		position: static;
	}

	.act2.reduced-motion .step-card {
		max-width: 66ch;
		min-height: auto;
		padding: 0.75rem 0;
	}

	.act2.reduced-motion .stage-camera,
	.act2.reduced-motion .layer-fade,
	.act2.reduced-motion .ctrl-btn {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.act2-layout {
			grid-template-columns: minmax(0, 1fr);
			gap: 1.5rem;
		}

		.act2-steps {
			order: 1;
			padding: 0;
		}

		.act2-stage {
			order: 2;
			position: static;
		}

		.step-card {
			max-width: 66ch;
			min-height: auto;
			padding: 0.75rem 0;
		}

		.stage-camera,
		.layer-fade,
		.ctrl-btn {
			transition: none;
		}
	}
</style>
