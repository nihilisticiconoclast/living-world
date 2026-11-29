<script lang="ts">
	import { num } from '../data/claims.ts';

	interface Props {
		/** Left edge of the bus in metres (plate coordinate system). */
		x: number;
		/** Top edge of the bus in metres (plate coordinate system). */
		y: number;
		/** Visual role: ghost outline (B1), solid moss (B1), or missed extra (B2 - B1). */
		variant: 'ghost' | 'solid' | 'extra';
		/** Start of the visible longitudinal slice in [0, 1]. */
		startFraction?: number;
		/** End of the visible longitudinal slice in [0, 1]. */
		endFraction?: number;
		/** Optional unique suffix for the clipPath ID when drawing a fractional slice. */
		clipId?: string;
	}

	let {
		x,
		y,
		variant,
		startFraction = 0,
		endFraction = 1,
		clipId
	}: Props = $props();

	const busLength = num('bus-length');
	const busWidth = num('bus-width');

	const start = $derived(Math.max(0, Math.min(1, startFraction)));
	const end = $derived(Math.max(start, Math.min(1, endFraction)));
	const visibleFraction = $derived(end - start);
	const isPartial = $derived(start > 1e-6 || end < 1 - 1e-6);
	const canDraw = $derived(
		busLength !== null && busWidth !== null && busLength > 0 && busWidth > 0 && visibleFraction > 1e-6
	);

	const fallbackId = `bus-clip-${Math.random().toString(36).slice(2, 9)}`;
	const resolvedClipId = $derived(clipId ?? fallbackId);
</script>

{#if canDraw && busLength !== null && busWidth !== null}
	<g
		class={`bus-glyph bus-${variant}`}
		transform={`translate(${x}, ${y})`}
		data-bus-variant={variant}
		data-bus-start={start.toFixed(6)}
		data-bus-end={end.toFixed(6)}
		data-bus-fraction={visibleFraction.toFixed(6)}
		data-bus-length={busLength}
		data-bus-width={busWidth}
	>
		{#if isPartial}
			<defs>
				<clipPath id={resolvedClipId}>
					<rect
						x={start * busLength}
						y={-0.15}
						width={visibleFraction * busLength}
						height={busWidth + 0.3}
					/>
				</clipPath>
			</defs>
		{/if}

		<g clip-path={isPartial ? `url(#${resolvedClipId})` : undefined}>
			<!-- Plan-view roof silhouette of a New Routemaster (length x width in metres) -->
			<rect
				class="bus-body"
				x="0"
				y="0"
				width={busLength}
				height={busWidth}
				rx="0.42"
				ry="0.42"
			/>

			<!-- Subtle roof architectural details: cant rails, windscreen cowl, rear deck, roof pods -->
			<rect
				class="bus-roof-inset"
				x="0.45"
				y="0.24"
				width={busLength - 0.9}
				height={busWidth - 0.48}
				rx="0.22"
				ry="0.22"
			/>
			<!-- Front curved windscreen cowl (right end = front of bus) -->
			<line
				class="bus-detail"
				x1={busLength - 0.95}
				y1="0.28"
				x2={busLength - 0.95}
				y2={busWidth - 0.28}
			/>
			<!-- Rear open-platform / staircase roof glazing line -->
			<line class="bus-detail" x1="1.15" y1="0.28" x2="1.15" y2={busWidth - 0.28} />
			<!-- Two roof ventilation / hybrid cooling pods along the centreline -->
			<rect
				class="bus-pod"
				x={busLength * 0.24}
				y={busWidth * 0.26}
				width={busLength * 0.19}
				height={busWidth * 0.48}
				rx="0.12"
				ry="0.12"
			/>
			<rect
				class="bus-pod"
				x={busLength * 0.56}
				y={busWidth * 0.26}
				width={busLength * 0.19}
				height={busWidth * 0.48}
				rx="0.12"
				ry="0.12"
			/>
		</g>

		{#if isPartial}
			<!-- Engraved cut line marking the exact fractional crop boundary -->
			{#if end < 1 - 1e-6}
				<line
					class="bus-cut"
					x1={end * busLength}
					y1="0"
					x2={end * busLength}
					y2={busWidth}
				/>
			{/if}
			{#if start > 1e-6}
				<line
					class="bus-cut"
					x1={start * busLength}
					y1="0"
					x2={start * busLength}
					y2={busWidth}
				/>
			{/if}
		{/if}
	</g>
{/if}

<style>
	.bus-body,
	.bus-roof-inset,
	.bus-detail,
	.bus-pod,
	.bus-cut {
		vector-effect: non-scaling-stroke;
	}

	/* Ghost buses (Step 2): 0.5 px --ink-walnut outlines */
	.bus-ghost .bus-body {
		fill: none;
		stroke: var(--ink-walnut);
		stroke-width: 0.5;
	}

	.bus-ghost .bus-roof-inset,
	.bus-ghost .bus-detail,
	.bus-ghost .bus-pod {
		fill: none;
		stroke: var(--ink-walnut);
		stroke-width: 0.35;
		opacity: 0.55;
	}

	.bus-ghost .bus-cut {
		stroke: var(--ink-walnut);
		stroke-width: 0.75;
		stroke-dasharray: 2 1.5;
	}

	/* Solid allometric buses (Step 3, up to B1): --accent-moss fill */
	.bus-solid .bus-body {
		fill: var(--accent-moss);
		stroke: var(--ink-sepia);
		stroke-width: 0.5;
	}

	.bus-solid .bus-roof-inset,
	.bus-solid .bus-detail {
		fill: none;
		stroke: var(--paper-vellum);
		stroke-width: 0.45;
		opacity: 0.45;
	}

	.bus-solid .bus-pod {
		fill: color-mix(in oklab, var(--paper-vellum) 18%, transparent);
		stroke: var(--paper-vellum);
		stroke-width: 0.4;
		opacity: 0.5;
	}

	.bus-solid .bus-cut {
		stroke: var(--paper-vellum);
		stroke-width: 1;
	}

	/* Extra missed buses beyond B1 (Step 3): --accent-sienna fill + distinct inner linework */
	.bus-extra .bus-body {
		fill: var(--accent-sienna);
		stroke: var(--ink-sepia);
		stroke-width: 0.5;
	}

	.bus-extra .bus-roof-inset,
	.bus-extra .bus-detail {
		fill: none;
		stroke: var(--paper-vellum);
		stroke-width: 0.5;
		opacity: 0.55;
	}

	.bus-extra .bus-pod {
		fill: color-mix(in oklab, var(--paper-vellum) 26%, transparent);
		stroke: var(--paper-vellum);
		stroke-width: 0.45;
		opacity: 0.65;
	}

	.bus-extra .bus-cut {
		stroke: var(--paper-vellum);
		stroke-width: 1;
	}
</style>
