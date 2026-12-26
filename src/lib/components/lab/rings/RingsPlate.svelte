<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import marks from '#lib/data/ring_marks.json';
	import { whenNear } from '#lib/near.ts';
	import {
		buildCoreIndex,
		describeGrowth,
		formatRingYear,
		placeWideTags,
		resolveTags,
		ringSpan,
		yearAtPoint,
		type RingLayout,
		type RingRect,
		type RingsDataset
	} from './layout.ts';

	interface Props {
		step: number;
		still?: boolean;
		label: string;
	}

	let { step, still = false, label }: Props = $props();

	const tags = resolveTags();
	const storm993 = tags.find((t) => t.id === 'ring-date-solar-storm-993')!;
	const norse1021 = tags.find((t) => t.id === 'ring-date-lanse-aux-meadows')!;
	const countSpan = norse1021.yearFrom - storm993.yearFrom; // 28, derived from verified claims

	let root = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	let close = $state(false);
	let rings = $state.raw<RingsDataset | null>(null);

	// Moment 2 (phone/compact single-tag tour): default to Seahenge (index 3, middle of the tray).
	let activeTag = $state(3);
	// Moment 3 (count them): trigger the 28-ring sweep after the core settles into view.
	let counted = $state(false);
	// Moment 4 (magnifying glass): default to Seahenge (-2048 = 2049 BC).
	let inspectYear = $state(-2048);

	onMount(() =>
		whenNear(root, () => {
			close = true;
			fetch(asset('data/eight_thousand_rings.json'))
				.then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
				.then((d: RingsDataset) => {
					rings = d;
				})
				.catch((err: unknown) => console.error('Eight thousand rings: data failed to load', err));
		})
	);

	$effect(() => {
		if (step === 3 && !still) {
			counted = false;
			const timer = window.setTimeout(() => {
				counted = true;
			}, 260);
			return () => clearTimeout(timer);
		}
		counted = step === 3;
	});

	const phone = $derived(width > 0 && width < 760);
	const compactTags = $derived(width > 0 && width < 1020);
	const isCore = $derived(step === 0 || step === 3);
	const isTags = $derived(step === 2);
	const isLoupe = $derived(step === 4);

	const trayLayout: RingLayout = $derived(phone ? marks.phone : marks.tray);
	const coreLayout: RingLayout = marks.core;

	// Reserve clean room at top when Stage puts its absolute title + kicker in the top-left (>= 1100 px),
	// and space for the quiet toolbar/readout when interactive moments are active.
	const topReserve = $derived(width >= 1100 ? (height < 460 ? 82 : 90) : 6);
	const leftAxis = $derived(phone ? 0 : 62);
	const loupeHeadH = $derived(isLoupe ? (phone ? 74 : height < 460 ? 54 : 52) : 0);
	const controlsFootH = $derived(
		(isTags && compactTags) || (isLoupe && phone) ? 56 : 6
	);

	const availW = $derived(Math.max(160, width - leftAxis - (phone ? 16 : 32)));
	const availH = $derived(Math.max(120, height - topReserve - loupeHeadH - controlsFootH - 10));

	const trayScale = $derived(Math.min(availW / trayLayout.width, availH / trayLayout.height));
	const trayW = $derived(trayLayout.width * trayScale);
	const trayH = $derived(trayLayout.height * trayScale);
	const trayLeft = $derived(leftAxis + (width - leftAxis - trayW) / 2);
	const trayTop = $derived(topReserve + loupeHeadH + (availH - trayH) / 2);

	// Close-up core (AD 985-1030) fitting box: fits strictly inside the viewport with clean side margins.
	const coreAvailW = $derived(Math.max(200, width - (phone ? 24 : 48)));
	const coreAvailH = $derived(Math.max(110, height - topReserve - 90));
	const coreScale = $derived(
		Math.min(coreAvailW / coreLayout.width, (coreAvailH * (phone ? 0.6 : 0.56)) / coreLayout.height)
	);
	const coreW = $derived(coreLayout.width * coreScale);
	const coreH = $derived(coreLayout.height * coreScale);
	const coreLeft = $derived((width - coreW) / 2);
	const coreTop = $derived(topReserve + (height - topReserve - coreH) / 2);

	// Alignment for the zoom transition between the tray's AD 993/1021 band (rows 34-35) and the close-up core.
	const seamRowY = $derived((trayLayout.start_y + 34.5 * trayLayout.row_pitch) / trayLayout.height);
	const trayTransform = $derived.by(() => {
		if (isCore) {
			const dy = (0.5 - seamRowY) * trayH * 1.9;
			return `translate3d(0px, ${dy.toFixed(1)}px, 0) scale(1.9)`;
		}
		if (isTags && compactTags && activeTagRect) {
			// Subtle zoom towards the active tag's row on narrow screens (matching the phone sketch).
			const fx = activeTagRect.cx / trayLayout.width;
			const fy = activeTagRect.cy / trayLayout.height;
			const z = phone ? 1.55 : 1.25;
			const maxShiftX = (trayW * (z - 1)) / 2;
			const maxShiftY = (trayH * (z - 1)) / 2;
			const tx = Math.max(-maxShiftX, Math.min(maxShiftX, (0.5 - fx) * trayW * z));
			const ty = Math.max(-maxShiftY, Math.min(maxShiftY, (0.5 - fy) * trayH * z));
			return `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${z})`;
		}
		return 'translate3d(0px, 0px, 0) scale(1)';
	});

	// Recompute all 12 tag positions independently from static/data/eight_thousand_rings.json
	// (falling back to painter's ring_marks.json while the 60 KB rings JSON is still in flight).
	const tagRects = $derived.by((): RingRect[] => {
		const view = phone ? 'phone' : 'tray';
		const checks = marks.checks[view] as Record<string, RingRect>;
		return tags.map((t) =>
			rings ? ringSpan(t.yearFrom, t.yearTo, rings.first_year, rings.width, trayLayout) : checks[t.id]
		);
	});

	const activeTagRect = $derived(tagRects[activeTag] ?? null);

	const tagFontPx = $derived(width < 1180 ? 11.5 : width < 1380 ? 12.2 : 13);
	const placedWideTags = $derived(
		isTags && !compactTags && trayW > 0
			? placeWideTags(tags, tagRects, trayLayout, trayW, trayH, tagFontPx)
			: []
	);

	// Close-up core ring rects (for Moment 0 wide/narrow examples and Moment 3 28-ring count).
	const coreRect = (y0: number, y1 = y0): RingRect => {
		if (rings) return ringSpan(y0, y1, rings.first_year, rings.width, coreLayout);
		if (y0 === storm993.yearFrom && y1 === storm993.yearTo) return marks.checks.core['ring-date-solar-storm-993'];
		if (y0 === norse1021.yearFrom && y1 === norse1021.yearTo) return marks.checks.core['ring-date-lanse-aux-meadows'];
		// Approximate fallback before rings JSON loads (immediately replaced once fetched).
		const x0 = coreLayout.start_x + (y0 - coreLayout.first_year) * coreLayout.unit_px;
		const x1 = coreLayout.start_x + (y1 - coreLayout.first_year + 1) * coreLayout.unit_px;
		return {
			row: 0,
			x0,
			x1,
			cx: (x0 + x1) / 2,
			y0: coreLayout.start_y,
			y1: coreLayout.start_y + coreLayout.core_h,
			cy: coreLayout.start_y + coreLayout.core_h / 2
		};
	};

	const core993 = $derived(coreRect(storm993.yearFrom, storm993.yearFrom));
	const core1021 = $derived(coreRect(norse1021.yearFrom, norse1021.yearFrom));
	const core995 = $derived(coreRect(995, 995));
	const core1007 = $derived(coreRect(1007, 1007));

	const countTicks = $derived.by(() => {
		const marksAt = [1, 5, 10, 15, 20, 25, countSpan];
		return marksAt.map((n) => {
			const r = coreRect(storm993.yearFrom + n, storm993.yearFrom + n);
			return { n, cx: r.cx, isEnd: n === countSpan };
		});
	});

	const closeupYearTicks = $derived(
		[985, 1000, 1015, 1030].map((y) => ({ y, label: formatRingYear(y), cx: coreRect(y, y).cx }))
	);

	// Millennium labels down the left side of the wide tray (every 5 cores = 1,000 years).
	const millenniumLabels = $derived(
		Array.from({ length: 8 }, (_, k) => {
			const row = k * 5;
			const year = trayLayout.first_year + row * trayLayout.rings_per_core;
			const y = trayLayout.start_y + row * trayLayout.row_pitch + trayLayout.core_h / 2;
			return { row, label: formatRingYear(year), topPct: (y / trayLayout.height) * 100 };
		})
	);

	// Fast O(log 200) hit-testing index for Moment 4 (magnifying glass), built lazily only when active.
	const coreIndex = $derived(isLoupe && rings ? buildCoreIndex(rings.first_year, rings.width, trayLayout) : null);

	const firstYear = $derived(rings?.first_year ?? -6000);
	const lastYear = $derived(rings ? rings.first_year + rings.width.length - 1 : 1979);

	const inspected = $derived.by(() => {
		const y = Math.max(firstYear, Math.min(lastYear, inspectYear));
		const idx = y - firstYear;
		const w = rings ? rings.width[idx] : 1207;
		const s = rings ? rings.samples[idx] : 20;
		const rect =
			isLoupe && rings
				? ringSpan(y, y, rings.first_year, rings.width, trayLayout)
				: marks.checks[phone ? 'phone' : 'tray']['ring-date-seahenge'];
		const hitTag = isLoupe ? (tags.find((t) => y >= t.yearFrom && y <= t.yearTo) ?? null) : null;
		return { year: y, label: formatRingYear(y), width: w, samples: s, growth: describeGrowth(w), rect, hitTag };
	});

	// Mini 15-ring zoomed cross-section around the inspected year for the loupe strip.
	const loupeStrip = $derived.by(() => {
		if (!isLoupe || !rings) return [];
		const y = inspected.year;
		const lo = Math.max(firstYear, y - 7);
		const hi = Math.min(lastYear, y + 7);
		const items: { year: number; w: number; active: boolean }[] = [];
		let total = 0;
		for (let yr = lo; yr <= hi; yr++) {
			const w = Math.max(60, rings.width[yr - firstYear]);
			total += w;
			items.push({ year: yr, w, active: yr === y });
		}
		let x = 0;
		return items.map((it) => {
			const x0 = (x / total) * 100;
			const rw = (it.w / total) * 100;
			x += it.w;
			return { ...it, x0, rw };
		});
	});

	function moveInspect(delta: number) {
		inspectYear = Math.max(firstYear, Math.min(lastYear, inspectYear + delta));
	}

	function onLoupeKey(e: KeyboardEvent) {
		if (!isLoupe) return;
		const fast = e.shiftKey ? 10 : 1;
		if (e.key === 'ArrowLeft') {
			e.preventDefault();
			moveInspect(-fast);
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			moveInspect(fast);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			moveInspect(-trayLayout.rings_per_core);
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			moveInspect(trayLayout.rings_per_core);
		} else if (e.key === 'Home') {
			e.preventDefault();
			inspectYear = firstYear;
		} else if (e.key === 'End') {
			e.preventDefault();
			inspectYear = lastYear;
		}
	}

	// Pointer / touch handling for the magnifying glass: NEVER traps vertical page scrolling!
	// CSS sets `touch-action: pan-y`; vertical touch drags pass straight to browser scrolling.
	let trayEl = $state<HTMLElement>();
	let dragOrigin: { x: number; y: number; year: number; locked: 'none' | 'scrub' | 'scroll' } | null = null;

	function updateFromPointer(e: PointerEvent) {
		if (!trayEl || !coreIndex) return;
		const r = trayEl.getBoundingClientRect();
		const px = ((e.clientX - r.left) / r.width) * trayLayout.width;
		const py = ((e.clientY - r.top) / r.height) * trayLayout.height;
		const found = yearAtPoint(coreIndex, px, py);
		if (found !== null) inspectYear = found;
	}

	function onTrayPointerDown(e: PointerEvent) {
		if (!isLoupe) return;
		if (e.pointerType === 'mouse') {
			updateFromPointer(e);
			dragOrigin = { x: e.clientX, y: e.clientY, year: inspectYear, locked: 'scrub' };
			return;
		}
		dragOrigin = { x: e.clientX, y: e.clientY, year: inspectYear, locked: 'none' };
	}

	function onTrayPointerMove(e: PointerEvent) {
		if (!isLoupe) return;
		if (e.pointerType === 'mouse') {
			updateFromPointer(e);
			return;
		}
		if (!dragOrigin || dragOrigin.locked === 'scroll') return;
		const dx = e.clientX - dragOrigin.x;
		const dy = e.clientY - dragOrigin.y;
		if (dragOrigin.locked === 'none') {
			if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
				dragOrigin.locked = 'scroll';
				return;
			}
			if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.35) {
				dragOrigin.locked = 'scrub';
			} else {
				return;
			}
		}
		// Horizontal thumb scrub moves smoothly ring by ring along the active core without obscuring it.
		const yearsPerPx = 0.6;
		const next = Math.round(dragOrigin.year + dx * yearsPerPx);
		inspectYear = Math.max(firstYear, Math.min(lastYear, next));
	}

	function onTrayPointerUp(e: PointerEvent) {
		if (!isLoupe || !dragOrigin) return;
		if (e.pointerType !== 'mouse' && dragOrigin.locked === 'none') {
			if (Math.hypot(e.clientX - dragOrigin.x, e.clientY - dragOrigin.y) < 10) {
				updateFromPointer(e);
			}
		}
		dragOrigin = null;
	}

	let hoveredTag = $state<string | null>(null);
</script>

<div
	class="rings-plate"
	class:is-still={still}
	class:is-core={isCore}
	class:is-phone={phone}
	bind:this={root}
	bind:clientWidth={width}
	bind:clientHeight={height}
>
	<noscript>
		<img src={asset('plates/rings-tray-1440.webp')} alt={label} class="fallback" />
	</noscript>

	{#if width > 0}
		{#if isLoupe}
			<div class="loupe-bar" style:top="{topReserve}px" aria-live="polite">
				<div class="loupe-strip" aria-hidden="true">
					<svg viewBox="0 0 100 22" preserveAspectRatio="none">
						{#each loupeStrip as r (r.year)}
							<rect
								x={r.x0}
								y="1"
								width={Math.max(0.4, r.rw - 0.35)}
								height="20"
								class:is-active={r.active}
								class="strip-ring"
							/>
						{/each}
					</svg>
				</div>
				<div class="loupe-readout">
					<strong class="loupe-year">{inspected.label}</strong>
					<span class="loupe-growth">{inspected.growth}</span>
					<span class="loupe-samples">({inspected.samples} samples)</span>
					{#if inspected.hitTag}
						<span class="loupe-tag">· {inspected.hitTag.words}</span>
					{/if}
				</div>
			</div>
		{/if}

		<!-- Full 40-core walnut tray layer -->
		<div
			class="layer tray-layer"
			class:is-shown={!isCore}
			style:left="{trayLeft}px"
			style:top="{trayTop}px"
			style:width="{trayW}px"
			style:height="{trayH}px"
			aria-hidden={isCore}
		>
			{#if !phone && !isCore}
				<div class="axis" aria-hidden="true">
					{#each millenniumLabels as m (m.row)}
						<span style:top="{m.topPct}%">{m.label}</span>
					{/each}
				</div>
			{/if}

			<div class="tray-viewport">
				<!-- svelte-ignore a11y_no_static_element_interactions (pointing/dragging on the tray mirrors the keyboard slider handle below) -->
				<div
					class="tray-frame"
					class:is-zoomed={isTags && compactTags}
					style:transform={trayTransform}
					bind:this={trayEl}
					onpointerdown={onTrayPointerDown}
					onpointermove={onTrayPointerMove}
					onpointerup={onTrayPointerUp}
					onpointercancel={() => (dragOrigin = null)}
				>
				{#if close}
					<picture>
						<source media="(max-width: 760px)" srcset={asset('plates/rings-tray-phone.webp')} />
						<img
							src={asset('plates/rings-tray-1440.webp')}
							srcset="{asset('plates/rings-tray-1440.webp')} 1440w, {asset('plates/rings-tray.webp')} 2880w"
							sizes="100vw"
							alt={label}
							decoding="async"
							draggable="false"
						/>
					</picture>
				{/if}

				<!-- Ring highlights and leader lines -->
				<svg class="overlay" viewBox="0 0 {trayLayout.width} {trayLayout.height}" aria-hidden="true">
					{#if isTags}
						{#each tags as tag, i (tag.id)}
							{@const r = tagRects[i]}
							{@const active = compactTags ? i === activeTag : hoveredTag === tag.id}
							<rect
								x={r.x0 - 3}
								y={r.y0 - 3}
								width={Math.max(8, r.x1 - r.x0) + 6}
								height={r.y1 - r.y0 + 6}
								rx="2"
								class="ring-pin is-{tag.kind}"
								class:is-active={active}
							/>
						{/each}
						{#if !compactTags}
							{#each placedWideTags as item (item.tag.id)}
								<line
									x1={item.pinX}
									y1={item.pinY}
									x2={item.boxX}
									y2={item.boxY}
									class="leader"
									class:is-active={hoveredTag === item.tag.id}
								/>
							{/each}
						{/if}
					{/if}

					{#if isLoupe}
						<!-- Active core faint band + magnifying glass reticle on the exact year -->
						<rect
							x={trayLayout.frame}
							y={inspected.rect.y0}
							width={trayLayout.width - trayLayout.frame * 2}
							height={inspected.rect.y1 - inspected.rect.y0}
							class="loupe-row"
						/>
						<rect
							x={inspected.rect.x0 - 3}
							y={inspected.rect.y0 - 5}
							width={Math.max(8, inspected.rect.x1 - inspected.rect.x0) + 6}
							height={inspected.rect.y1 - inspected.rect.y0 + 10}
							rx="2"
							class="loupe-ring"
						/>
						<circle
							cx={inspected.rect.cx}
							cy={inspected.rect.cy}
							r={phone ? 20 : 34}
							class="loupe-glass"
						/>
					{/if}
				</svg>

				{#if isLoupe}
					<div
						class="loupe-handle"
						role="slider"
						tabindex="0"
						aria-label="Magnifying glass along the tree-ring cores (left and right move one ring, up and down move one core)"
						aria-valuemin={firstYear}
						aria-valuemax={lastYear}
						aria-valuenow={inspected.year}
						aria-valuetext={`${inspected.label}: ${inspected.growth}, ${inspected.samples} samples`}
						style:left="{(inspected.rect.cx / trayLayout.width) * 100}%"
						style:top="{(inspected.rect.cy / trayLayout.height) * 100}%"
						onkeydown={onLoupeKey}
					></div>
				{/if}

				{#if isTags && !compactTags}
					{#each placedWideTags as item (item.tag.id)}
						<button
							type="button"
							class="tag-card is-{item.tag.kind}"
							class:is-active={hoveredTag === item.tag.id}
							style:left="{(item.boxX / trayLayout.width) * 100}%"
							style:top="{(item.boxY / trayLayout.height) * 100}%"
							style:font-size="{tagFontPx}px"
							onpointerenter={() => (hoveredTag = item.tag.id)}
							onpointerleave={() => (hoveredTag = null)}
							onfocus={() => (hoveredTag = item.tag.id)}
							onblur={() => (hoveredTag = null)}
							onclick={() => (hoveredTag = hoveredTag === item.tag.id ? null : item.tag.id)}
						>
							<span class="tag-words">{item.tag.words}</span>
							<span class="tag-date" data-claim-id={item.tag.id}>{item.tag.dateLabel}</span>
						</button>
					{/each}
				{/if}
			</div>
			</div>

			{#if isTags && compactTags && activeTagRect}
				{@const t = tags[activeTag]}
				{@const placeBelow = activeTagRect.cy / trayLayout.height < 0.32}
				<div class="phone-tag-card is-{t.kind}" class:is-below={placeBelow}>
					<span class="tag-words">{t.words}</span>
					<span class="tag-date" data-claim-id={t.id}>{t.dateLabel}</span>
				</div>
			{/if}
		</div>

		<!-- Close-up single core layer (Moment 0: AD 985-1030; Moment 3: count 28 from 993 to 1021) -->
		<div
			class="layer core-layer"
			class:is-shown={isCore}
			style:left="{coreLeft}px"
			style:top="{coreTop}px"
			style:width="{coreW}px"
			style:height="{coreH}px"
			aria-hidden={!isCore}
		>
			{#if step === 0}
				<div class="core-note" style:left="{(core995.cx / coreLayout.width) * 100}%">
					<span class="core-note-words">Dry year</span>
					<span class="core-note-date">{formatRingYear(995)}</span>
				</div>
				<div class="core-note" style:left="{(core1007.cx / coreLayout.width) * 100}%">
					<span class="core-note-words">Good year</span>
					<span class="core-note-date">{formatRingYear(1007)}</span>
				</div>
			{:else if step === 3}
				<div class="core-tag is-storm is-left" style:left="{(core993.cx / coreLayout.width) * 100}%">
					<span class="tag-words">{storm993.words}</span>
					<span class="tag-date" data-claim-id={storm993.id}>{formatRingYear(storm993.yearFrom)}</span>
				</div>
				<div class="core-tag is-wood is-right" style:left="{(core1021.cx / coreLayout.width) * 100}%">
					<span class="tag-words">{norse1021.words}</span>
					<span class="tag-date" data-claim-id={norse1021.id}>{norse1021.dateLabel}</span>
				</div>
			{/if}

			<div class="core-img-wrap">
				{#if close}
					<picture>
						<source media="(max-width: 760px)" srcset={asset('plates/rings-core-960.webp')} />
						<img src={asset('plates/rings-core.webp')} alt={label} decoding="async" draggable="false" />
					</picture>
				{/if}

				{#if step === 3}
					<!-- Smooth GPU-composited counting sweep from AD 993's outer edge to AD 1021's outer edge -->
					<div
						class="count-sweep"
						class:is-counted={counted || still}
						style:left="{(core993.x1 / coreLayout.width) * 100}%"
						style:width="{((core1021.x1 - core993.x1) / coreLayout.width) * 100}%"
					></div>
				{/if}

				<svg class="overlay" viewBox="0 0 {coreLayout.width} {coreLayout.height}" aria-hidden="true">
					{#if step === 0}
						<rect
							x={core995.x0 - 2}
							y={coreLayout.start_y - 4}
							width={Math.max(8, core995.x1 - core995.x0) + 4}
							height={coreLayout.core_h + 8}
							class="core-frame is-wood"
						/>
						<rect
							x={core1007.x0 - 2}
							y={coreLayout.start_y - 4}
							width={core1007.x1 - core1007.x0 + 4}
							height={coreLayout.core_h + 8}
							class="core-frame is-moss"
						/>
					{:else if step === 3}
						<rect
							x={core993.x0}
							y={coreLayout.start_y - 6}
							width={core993.x1 - core993.x0}
							height={coreLayout.core_h + 12}
							class="core-frame is-storm"
						/>
						<rect
							x={core1021.x0}
							y={coreLayout.start_y - 6}
							width={core1021.x1 - core1021.x0}
							height={coreLayout.core_h + 12}
							class="core-frame is-wood"
						/>
					{/if}
				</svg>
			</div>

			<div class="core-ticks" aria-hidden="true">
				{#if step === 0}
					{#each closeupYearTicks as tick, idx (tick.y)}
						<span
							class="tick"
							class:is-first={idx === 0}
							class:is-last={idx === closeupYearTicks.length - 1}
							style:left="{(tick.cx / coreLayout.width) * 100}%">{tick.label}</span
						>
					{/each}
				{:else if step === 3}
					{#each countTicks as tick (tick.n)}
						<span class="tick" class:is-end={tick.isEnd} style:left="{(tick.cx / coreLayout.width) * 100}%">{tick.n}</span>
					{/each}
				{/if}
			</div>
		</div>

		<!-- Touch / narrow-screen controls strictly below the tray -->
		{#if isTags && compactTags}
			<div class="controls-bar">
				<button
					type="button"
					class="ctrl-btn"
					aria-label="Previous dated ring"
					onclick={() => (activeTag = (activeTag - 1 + tags.length) % tags.length)}
				>
					<span aria-hidden="true">‹</span> Previous
				</button>
				<span class="ctrl-status">{activeTag + 1} / {tags.length}</span>
				<button
					type="button"
					class="ctrl-btn"
					aria-label="Next dated ring"
					onclick={() => (activeTag = (activeTag + 1) % tags.length)}
				>
					Next <span aria-hidden="true">›</span>
				</button>
			</div>
		{:else if isLoupe && phone}
			<div class="controls-bar">
				<button type="button" class="ctrl-btn" aria-label="Back 1 year" onclick={() => moveInspect(-1)}>
					<span aria-hidden="true">←</span> 1 year
				</button>
				<button type="button" class="ctrl-btn" aria-label="Forward 1 year" onclick={() => moveInspect(1)}>
					1 year <span aria-hidden="true">→</span>
				</button>
				<button type="button" class="ctrl-btn" aria-label="Up 1 core" onclick={() => moveInspect(-200)}>
					<span aria-hidden="true">↑</span> 1 core
				</button>
				<button type="button" class="ctrl-btn" aria-label="Down 1 core" onclick={() => moveInspect(200)}>
					<span aria-hidden="true">↓</span> 1 core
				</button>
			</div>
		{/if}
	{/if}
</div>

<style>
	.rings-plate {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: clip;
		user-select: none;
	}

	.fallback {
		display: block;
		width: 100%;
		height: auto;
	}

	.layer {
		position: absolute;
		transition:
			opacity 680ms cubic-bezier(0.22, 1, 0.36, 1),
			transform 850ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.tray-layer {
		opacity: 0;
		pointer-events: none;
	}

	.tray-layer.is-shown {
		opacity: 1;
		pointer-events: auto;
	}

	.core-layer {
		opacity: 0;
		transform: scale(0.66);
		pointer-events: none;
	}

	.core-layer.is-shown {
		opacity: 1;
		transform: scale(1);
		pointer-events: auto;
	}

	.is-still .layer,
	.is-still .tray-frame,
	.is-still .count-sweep {
		transition: none;
	}

	.tray-viewport {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: clip;
	}

	.tray-frame {
		position: relative;
		width: 100%;
		height: 100%;
		transform-origin: center center;
		transition: transform 850ms cubic-bezier(0.22, 1, 0.36, 1);
		touch-action: pan-y;
	}

	.tray-frame:focus-visible {
		outline: 2px solid var(--border-control);
		outline-offset: 2px;
	}

	.tray-frame img,
	.core-img-wrap img {
		display: block;
		width: 100%;
		height: 100%;
	}

	.overlay {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}

	/* Left-hand millennium ticks */
	.axis {
		position: absolute;
		top: 0;
		bottom: 0;
		left: -60px;
		width: 54px;
		pointer-events: none;
	}

	.axis span {
		position: absolute;
		right: 0;
		transform: translateY(-50%);
		font-family: var(--font-mono);
		font-size: 0.72rem;
		font-variant-numeric: tabular-nums;
		color: var(--ink-walnut);
		white-space: nowrap;
	}

	/* Tagged ring outlines and leaders */
	.ring-pin {
		fill: color-mix(in oklab, var(--paper-vellum) 24%, transparent);
		stroke-width: 5;
	}

	.ring-pin.is-storm {
		stroke: var(--accent-ochre);
	}

	.ring-pin.is-wood {
		stroke: var(--accent-sienna);
	}

	.ring-pin.is-active {
		fill: color-mix(in oklab, var(--paper-vellum) 48%, transparent);
		stroke-width: 8;
	}

	.leader {
		stroke: var(--ink-sepia);
		stroke-width: 2.2;
		opacity: 0.82;
	}

	.leader.is-active {
		stroke: var(--accent-sienna);
		stroke-width: 3.4;
		opacity: 1;
	}

	.tag-card {
		position: absolute;
		transform: translate(-50%, -50%);
		display: inline-flex;
		align-items: baseline;
		gap: 0.45em;
		padding: 0.24em 0.55em;
		background: var(--paper-vellum);
		border: 1px solid var(--border-control);
		border-radius: 2px;
		color: var(--ink-sepia);
		white-space: nowrap;
		cursor: pointer;
		line-height: 1.25;
	}

	.tag-card.is-storm {
		border-left: 3px solid var(--accent-ochre);
	}

	.tag-card.is-wood {
		border-left: 3px solid var(--accent-sienna);
	}

	.tag-card.is-active,
	.tag-card:hover {
		background: var(--paper-cardstock);
		border-color: var(--ink-sepia);
		z-index: 4;
	}

	.tag-card:focus-visible {
		outline: 2px solid var(--border-control);
		outline-offset: 2px;
		z-index: 5;
	}

	.tag-words {
		font-family: var(--font-place);
		font-style: italic;
		font-weight: 500;
		color: var(--ink-sepia);
	}

	.tag-date {
		font-family: var(--font-mono);
		font-size: 0.88em;
		font-variant-numeric: tabular-nums;
		color: var(--ink-walnut);
	}

	/* Focused single-tag panel on phones and tablets */
	.phone-tag-card {
		position: absolute;
		left: 50%;
		top: 0.5rem;
		transform: translateX(-50%);
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		justify-content: center;
		align-items: baseline;
		gap: 0.15rem 0.5rem;
		width: max-content;
		max-width: calc(100% - 1rem);
		padding: 0.35rem 0.65rem;
		background: var(--paper-vellum);
		border: 1px solid var(--border-control);
		border-radius: 2px;
		text-align: center;
		font-size: 0.84rem;
		line-height: 1.25;
		z-index: 5;
	}

	.phone-tag-card.is-below {
		top: auto;
		bottom: 0.5rem;
	}

	.phone-tag-card.is-storm {
		border-left: 3px solid var(--accent-ochre);
	}

	.phone-tag-card.is-wood {
		border-left: 3px solid var(--accent-sienna);
	}

	/* Close-up core (Moments 0 and 3) */
	.core-img-wrap {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: clip;
	}

	.count-sweep {
		position: absolute;
		top: 10%;
		bottom: 10%;
		background: color-mix(in oklab, var(--accent-sienna) 18%, transparent);
		border-bottom: 3px solid var(--accent-sienna);
		transform-origin: left center;
		transform: scaleX(0);
		transition: transform 1350ms cubic-bezier(0.22, 1, 0.36, 1);
		pointer-events: none;
	}

	.count-sweep.is-counted {
		transform: scaleX(1);
	}

	.core-frame {
		fill: none;
		stroke-width: 7;
	}

	.core-frame.is-storm {
		stroke: var(--ink-sepia);
	}

	.core-frame.is-wood {
		stroke: var(--accent-sienna);
	}

	.core-frame.is-moss {
		stroke: var(--accent-moss);
	}

	.core-note,
	.core-tag {
		position: absolute;
		bottom: calc(100% + 0.55rem);
		transform: translateX(-50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.1rem;
		white-space: nowrap;
		font-size: clamp(0.78rem, 0.7rem + 0.5vw, 1.05rem);
	}

	.core-note-words {
		font-family: var(--font-place);
		font-style: italic;
		font-weight: 500;
		color: var(--ink-sepia);
	}

	.core-note-date {
		font-family: var(--font-mono);
		font-size: 0.82em;
		font-variant-numeric: tabular-nums;
		color: var(--ink-walnut);
	}

	.core-ticks {
		position: relative;
		width: 100%;
		height: 1.8rem;
		margin-top: 0.35rem;
	}

	.tick {
		position: absolute;
		top: 0;
		transform: translateX(-50%);
		font-family: var(--font-mono);
		font-size: clamp(0.72rem, 0.65rem + 0.35vw, 0.9rem);
		font-variant-numeric: tabular-nums;
		color: var(--ink-walnut);
		white-space: nowrap;
	}

	.tick.is-first {
		transform: translateX(0);
	}

	.tick.is-last {
		transform: translateX(-100%);
	}

	.tick.is-end {
		font-family: var(--font-serif);
		font-weight: 700;
		font-size: clamp(1rem, 0.85rem + 0.6vw, 1.35rem);
		color: var(--accent-sienna);
		top: -0.15rem;
	}

	/* Moment 4: magnifying glass readout bar (above the tray, never covered by a thumb) */
	.loupe-bar {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 0.65rem;
		width: max-content;
		max-width: calc(100% - 1rem);
		padding: 0.3rem 0.65rem;
		background: var(--paper-vellum);
		border: 1px solid var(--border-control);
		border-radius: 2px;
		z-index: 6;
	}

	.loupe-strip {
		width: 80px;
		height: 20px;
		flex-shrink: 0;
		background: var(--ink-umber);
		border: 1px solid var(--ink-sepia);
		border-radius: 1px;
	}

	.loupe-strip svg {
		display: block;
		width: 100%;
		height: 100%;
	}

	.strip-ring {
		fill: var(--paper-cardstock);
	}

	.strip-ring.is-active {
		fill: var(--accent-sienna);
	}

	.loupe-readout {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: center;
		gap: 0.15rem 0.4rem;
		font-family: var(--font-sans);
		font-size: clamp(0.76rem, 0.72rem + 0.22vw, 0.9rem);
		line-height: 1.25;
		color: var(--ink-sepia);
	}

	.loupe-year {
		font-family: var(--font-mono);
		font-variant-numeric: tabular-nums;
		font-weight: 600;
		color: var(--ink-sepia);
	}

	.loupe-samples {
		color: var(--ink-walnut);
	}

	.loupe-tag {
		font-family: var(--font-place);
		font-style: italic;
		color: var(--accent-sienna);
	}

	.loupe-row {
		fill: color-mix(in oklab, var(--paper-vellum) 14%, transparent);
	}

	.loupe-ring {
		fill: color-mix(in oklab, var(--paper-vellum) 36%, transparent);
		stroke: var(--accent-sienna);
		stroke-width: 6;
	}

	.loupe-glass {
		fill: color-mix(in oklab, var(--paper-vellum) 10%, transparent);
		stroke: var(--paper-vellum);
		stroke-width: 4;
	}

	.loupe-handle {
		position: absolute;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
		border-radius: 2px;
		cursor: grab;
		touch-action: pan-y;
		z-index: 4;
	}

	.loupe-handle:focus-visible {
		outline: 2px solid var(--border-control);
		outline-offset: 2px;
	}

	/* Quiet 44px touch controls strictly below the tray */
	.controls-bar {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 4px;
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 0.4rem;
		z-index: 6;
	}

	.ctrl-btn {
		min-width: 44px;
		min-height: 44px;
		padding: 0 0.65rem;
		font-family: var(--font-sans);
		font-size: 0.84rem;
		font-weight: 500;
		color: var(--ink-sepia);
		background: var(--paper-vellum);
		border: 1px solid var(--border-control);
		border-radius: 2px;
		cursor: pointer;
	}

	.ctrl-btn:hover {
		background: var(--paper-cardstock);
	}

	.ctrl-btn:focus-visible {
		outline: 2px solid var(--border-control);
		outline-offset: 2px;
	}

	.ctrl-status {
		font-family: var(--font-mono);
		font-size: 0.82rem;
		font-variant-numeric: tabular-nums;
		color: var(--ink-walnut);
		padding: 0 0.25rem;
	}

	@media (max-width: 760px) {
		.loupe-bar {
			width: calc(100% - 1rem);
			justify-content: center;
			padding: 0.28rem 0.5rem;
		}
		.loupe-strip {
			display: none;
		}
		.core-tag {
			font-size: 0.74rem;
		}
		.core-tag.is-left {
			transform: translateX(-30%);
		}
		.core-tag.is-right {
			transform: translateX(-76%);
		}
	}
</style>
