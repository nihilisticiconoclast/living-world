<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import {
		BUS_DECK_DEPTH,
		BUS_H,
		BUS_ROW,
		BUS_W,
		DECK_HALF,
		layout,
		stackBuses,
		tilt,
		WOOD_DECK_DEPTH
	} from '#lib/geo/balance.ts';
	import facts from '#lib/data/wytham_wood.json';
	import { whenNear } from '#lib/near.ts';

	/**
	 * The hanging balance: the Wytham plot on one side, London buses on the other. The wood, beam,
	 * platforms and bus are painted by pipeline/plates; this component hangs them up and moves them.
	 */
	interface Props {
		step: number;
		/** Buses that match the old formulas' weight, and the laser's. */
		formulas: number;
		needed: number;
		/** The giants' share of the weight, 0 to 1. */
		giants: number;
		tags: { wood: [figure: string, words: string]; buses: [figure: string, words: string] | null };
		missed: string;
		/** A note for the biggest tree, shown while the wood stands alone. */
		note: [figure: string, words: string];
		label: string;
		still?: boolean;
	}

	let { step, formulas, needed, giants, tags, missed, note, label, still = false }: Props = $props();

	let width = $state(0);
	let height = $state(0);
	let root = $state<HTMLElement>();
	let close = $state(false);
	onMount(() => whenNear(root, () => (close = true)));

	const l = $derived(layout(width, height));
	const k = $derived(l.deck);
	const loaded = $derived([0, formulas, needed, needed][step] ?? 0);
	const lean = $derived(tilt(loaded, needed));
	const drop = $derived(Math.sin((-lean * Math.PI) / 180) * l.half);
	const slots = $derived(stackBuses(needed));

	/** Buses that step back, so the ones the caption is about stand out. */
	const isFaint = (i: number) => (step === 2 && i < Math.floor(formulas)) || (step === 3 && i >= needed * giants);
	const thick = $derived(l.narrow ? 0.62 * l.scale : l.scale);
	const missedFrom = $derived(Math.floor(Math.floor(formulas) / 6));
	const rows = $derived(Math.ceil(needed / 6));
	/** The first moment shows the wood alone, as big as the space allows, before it is hung up. */
	const alone = $derived(step === 0);
	const sheet = facts.sheet;
	const zoom = $derived(Math.min((width * (l.narrow ? 1.02 : 0.94)) / (sheet.width * k), (height - 48) / (sheet.height * k)));
	const middle = $derived(Math.min(height * (l.narrow ? 0.5 : 0.53), height - (sheet.height * k * zoom) / 2 - 4));
	const lift = $derived(middle - (l.beamY + 12 * l.beam + drop) - (l.rope - 121 * k));
	const enlarge = $derived(`translate(${l.half}px, ${lift}px) scale(${zoom})`);
	/** The biggest tree, on the enlarged sheet, in page pixels. */
	const biggest = $derived({
		x: l.cx + (sheet.biggest.x - sheet.width / 2) * k * zoom,
		top: middle + (sheet.biggest.top - sheet.height / 2) * k * zoom
	});
	const rowTop = (row: number) => l.rope + (-20 - BUS_H - row * BUS_ROW) * k;
</script>

{#snippet rope(x0: number, y0: number, x1: number, y1: number)}
	{@const d = `M${x0} ${y0}L${x1} ${y1}`}
	<path {d} class="rope-edge" stroke-width={4.4 * thick} />
	<path {d} class="rope-core" stroke-width={2.9 * thick} />
	<path {d} class="rope-twist" stroke-width={2.9 * thick} stroke-dasharray="{1.3 * thick} {3.2 * thick}" />
{/snippet}

{#snippet ropes(depth: number, front: boolean)}
	<svg class="ropes" aria-hidden="true">
		{#each [-1, 1] as side (side)}
			{#if front}
				{@render rope(0, 3 * thick, side * (DECK_HALF + 3) * k, l.rope + 8 * k)}
			{:else}
				{@render rope(0, 3 * thick, side * (DECK_HALF - 8) * k, l.rope - depth * k)}
			{/if}
		{/each}
	</svg>
{/snippet}

{#snippet deck(file: 'plates/balance-deck.webp' | 'plates/balance-deck-low.webp', depth: number)}
	<img src={asset(file)} alt="" class="part" style:width="{600 * k}px" style:left="{-300 * k}px" style:top="{l.rope - (depth + 8) * k}px" />
{/snippet}

{#snippet tag(text: [string, string])}
	<div class="tag" style:top="{l.rope + (l.narrow ? 30 * k + 6 : 40 * k)}px" style:font-size="{l.tag}px">
		<b>{text[0]}</b> <i>{text[1]}</i>
	</div>
{/snippet}

<div
	class="balance"
	class:is-still={still}
	class:is-alone={alone}
	role="img"
	aria-label={label}
	bind:this={root}
	bind:clientWidth={width}
	bind:clientHeight={height}
>
	<noscript><img src={asset('plates/wood-all.webp')} alt="" class="plain" /></noscript>
	{#if width > 0 && close}
		<div class="side" style:left="{l.cx - l.half}px" style:top="{l.beamY + 12 * l.beam}px" style:transform="translateY({drop}px)">
			{@render ropes(WOOD_DECK_DEPTH, false)}
			{@render deck('plates/balance-deck.webp', WOOD_DECK_DEPTH)}
			{#each ['all', 'giants'] as const as state (state)}
				<img
					src={asset(`plates/wood-${state}.webp`)}
					srcset="{asset(`plates/wood-${state}-640.webp`)} 640w, {asset(`plates/wood-${state}.webp`)} 1280w{state === 'all' ? `, ${asset('plates/wood-all-2400.webp')} 2400w` : ''}"
					sizes="{Math.round(640 * k * (state === 'all' ? zoom : 1))}px"
					alt=""
					class="part wood"
					class:is-hidden={state === 'giants' && step < 3}
					style:width="{640 * k}px"
					style:left="{-320 * k}px"
					style:top="{l.rope - 266 * k}px"
					style:transform={alone ? enlarge : 'none'}
				/>
			{/each}
			{@render ropes(WOOD_DECK_DEPTH, true)}
			{@render tag(tags.wood)}
		</div>

		<div class="side" style:left="{l.cx + l.half}px" style:top="{l.beamY + 12 * l.beam}px" style:transform="translateY({-drop}px)">
			{@render ropes(BUS_DECK_DEPTH, false)}
			{@render deck('plates/balance-deck-low.webp', BUS_DECK_DEPTH)}
			{#each slots as bus (bus.index)}
				{@const part = Math.max(0, Math.min(bus.part, loaded - bus.index))}
				<div
					class="bus"
					class:is-waiting={part <= 0}
					class:is-faint={isFaint(bus.index)}
					style:width="{BUS_W * k}px"
					style:height="{BUS_H * k}px"
					style:left="{(bus.column - 3) * BUS_W * k}px"
					style:top="{rowTop(bus.row)}px"
					style:background-image="url({asset('plates/bus.webp')})"
					style:clip-path={part > 0 && part < 1 ? `inset(0 ${100 - part * 100}% 0 0)` : undefined}
					style:transition-delay="{part > 0 ? (bus.index % 27) * 26 : 0}ms"
				></div>
			{/each}
			{@render ropes(BUS_DECK_DEPTH, true)}
			{#if tags.buses}{@render tag(tags.buses)}{/if}
			{#if !l.narrow}
				{@const x = -3 * BUS_W * k - 8 * l.scale}
				{@const y0 = rowTop(rows - 1)}
				{@const y1 = rowTop(missedFrom) + BUS_H * k}
				<div class="missed" class:is-hidden={step !== 2} style:right="{-x + 20 * l.scale}px" style:top="{(y0 + y1) / 2}px" style:font-size="{Math.max(14, 20 * l.scale)}px">
					{missed}
				</div>
				<svg class="ropes brace" class:is-hidden={step !== 2} aria-hidden="true">
					<path d="M{x} {y0}q{-8 * l.scale} 0 {-8 * l.scale} {10 * l.scale}V{(y0 + y1) / 2 - 7 * l.scale}l{-6 * l.scale} {7 * l.scale}l{6 * l.scale} {7 * l.scale}V{y1 - 10 * l.scale}q0 {10 * l.scale} {8 * l.scale} {10 * l.scale}" />
				</svg>
			{/if}
		</div>

		<img
			src={asset('plates/balance-beam.webp')}
			alt=""
			class="part beam"
			style:width="{950 * l.beam}px"
			style:left="{l.cx - 475 * l.beam}px"
			style:top="{l.beamY - 100 * l.beam}px"
			style:transform="rotate({lean}deg)"
		/>
		<img
			src={asset('plates/balance-hanger.webp')}
			alt=""
			class="part"
			style:width="{120 * l.hanger}px"
			style:left="{l.cx - 60 * l.hanger}px"
			style:top="{l.beamY - 112 * l.hanger}px"
		/>
		<div class="note" class:is-hidden={!alone} style:left="{biggest.x}px" style:top="{biggest.top - 6}px" style:font-size="{l.narrow ? 14 : Math.max(15, 21 * l.scale)}px">
			<span><b>{note[0]}</b> <i>{note[1]}</i></span>
		</div>
	{/if}
</div>

<style>
	.balance {
		--swing: 1.5s cubic-bezier(0.32, 1.62, 0.46, 1);
		position: absolute;
		inset: 0;
		overflow: hidden;
	}

	.plain {
		display: block;
		width: min(100%, 640px);
		margin: 0 auto;
	}

	.part,
	.side,
	.bus,
	.tag,
	.missed,
	.ropes {
		position: absolute;
	}

	.part {
		display: block;
		height: auto;
		max-width: none;
	}

	.side {
		width: 0;
		height: 0;
		transition: transform var(--swing);
	}

	.beam {
		transform-origin: 50% 66.67%;
	}

	.wood {
		transition:
			opacity 700ms ease,
			transform 1.15s cubic-bezier(0.6, 0, 0.2, 1);
	}

	/* While the wood stands alone, everything it will hang from waits out of sight. */
	.part:not(.wood),
	.ropes,
	.tag {
		transition: opacity 500ms ease 500ms;
	}

	.beam {
		transition:
			transform var(--swing),
			opacity 500ms ease 500ms;
	}

	.is-alone .part:not(.wood),
	.is-alone .ropes,
	.is-alone .tag {
		opacity: 0;
		transition-delay: 0s;
	}

	.note {
		position: absolute;
		transform: translate(-50%, -100%);
		padding-bottom: 1.9em;
		text-align: center;
		white-space: nowrap;
		color: var(--ink-sepia);
		transition: opacity 500ms ease 600ms;
	}

	.note::after {
		content: '';
		position: absolute;
		left: 50%;
		bottom: 0.2em;
		height: 1.5em;
		border-left: 1.4px solid var(--ink-walnut);
	}

	.note span {
		display: inline-block;
		padding: 0.15em 0.5em 0.2em;
		background: color-mix(in srgb, var(--paper-manilla) 82%, transparent);
	}

	.note b {
		font-family: var(--font-mono);
		font-weight: 600;
		letter-spacing: -0.03em;
	}

	.note i {
		font-family: var(--font-place);
	}

	.note.is-hidden {
		transition-delay: 0s;
		transition-duration: 200ms;
	}

	.is-hidden {
		opacity: 0;
	}

	.ropes {
		left: 0;
		top: 0;
		width: 1px;
		height: 1px;
		overflow: visible;
		pointer-events: none;
		fill: none;
		stroke-linecap: round;
	}

	.rope-edge {
		stroke: var(--ink-umber);
	}

	.rope-core {
		stroke: var(--ramp-change-2);
	}

	.rope-twist {
		stroke: var(--ramp-change-1);
		stroke-linecap: butt;
	}

	.bus {
		background-size: 100% auto;
		background-repeat: no-repeat;
		transition:
			transform 720ms cubic-bezier(0.5, 0, 0.8, 0.62),
			opacity 240ms ease;
	}

	.bus.is-waiting {
		transform: translateY(-26rem);
		opacity: 0;
		transition-duration: 380ms, 200ms;
	}

	.bus.is-faint {
		opacity: 0.36;
	}

	.tag {
		left: 0;
		transform: translateX(-50%);
		padding: 0.34em 0.8em 0.4em 1.5em;
		/* a luggage label: card, with a hole punched in it */
		background: radial-gradient(
			circle at 0.76em 50%,
			var(--paper-vellum) 0.19em,
			var(--border-control) 0.22em 0.28em,
			var(--paper-cardstock) 0.31em
		);
		border: 1.2px solid var(--border-control);
		white-space: nowrap;
		line-height: 1.1;
		color: var(--ink-sepia);
	}

	.tag b {
		font-family: var(--font-mono);
		font-weight: 600;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}

	.tag i {
		font-family: var(--font-place);
		font-size: 0.82em;
	}

	.missed {
		width: 6.2em;
		transform: translateY(-50%);
		text-align: right;
		font-family: var(--font-place);
		font-style: italic;
		line-height: 1.15;
		color: var(--accent-sienna);
		transition: opacity 400ms ease 700ms;
	}

	.brace {
		stroke: var(--accent-sienna);
		stroke-width: 1.6;
		transition: opacity 400ms ease 700ms;
	}

	.missed.is-hidden,
	.brace.is-hidden {
		transition-delay: 0s;
	}

	.is-still * {
		transition: none !important;
	}
</style>
