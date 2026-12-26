<script lang="ts">
	import Cite from '#lib/components/Cite.svelte';
	import Fig from '#lib/components/Fig.svelte';
	import Stage from '#lib/components/Stage.svelte';
	import { claimYear } from '#lib/data/claims.ts';
	import facts from '#lib/data/eight_thousand_rings.json';
	import marks from '#lib/data/ring_marks.json';
	import RingsPlate from './rings/RingsPlate.svelte';
	import { formatRingYear, resolveTags } from './rings/layout.ts';

	const tags = resolveTags();
	const storm993 = tags.find((t) => t.id === 'ring-date-solar-storm-993')!;
	const norse1021 = tags.find((t) => t.id === 'ring-date-lanse-aux-meadows')!;
	const countSpan = norse1021.yearFrom - storm993.yearFrom;

	const coreStart = formatRingYear(marks.core.first_year);
	const coreEnd = marks.core.first_year + marks.core.rings_per_core - 1;
	const renfrewYear = claimYear('bristlecone-corrected-radiocarbon');

	const fmtInt = (v: number | string) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

	let step = $state(0);

	const labels = [
		`One core of bristlecone pine from Methuselah Walk, close up from ${coreStart} to ${coreEnd}: wide pale bands are good years, narrow dark ones are dry years.`,
		`A shallow walnut tray holding ${marks.tray.cores} tree-ring cores, ${fmtInt(facts.years)} annual rings from ${facts.first_year.label} to ${facts.last_year.label} with none missing.`,
		`The same walnut tray with ${tags.length} paper tags pinned to individual rings, from ${tags[0].dateLabel} to ${tags[tags.length - 1].dateLabel}.`,
		`Close up on the core from ${coreStart} to ${coreEnd}: ${countSpan} rings counted from the ${formatRingYear(storm993.yearFrom)} solar storm to Norse wood cut in ${norse1021.dateLabel}.`,
		`The full tray of ${marks.tray.cores} cores with a sliding magnifying glass reading each year's growth against normal.`
	];
</script>

<div class="rings-act">
	<Stage
		id="rings-heading"
		title="Eight thousand rings"
		names={['One core', 'The whole tray', 'Twelve dates', 'Count them', 'Your turn']}
		bind:step
	>
		{#snippet under()}
			<p class="kicker">Methuselah Walk, California · {facts.first_year.label} to {facts.last_year.label}</p>
		{/snippet}

		{#snippet picture(i, still)}
			<RingsPlate step={i} {still} label={labels[i]} />
		{/snippet}

		{#snippet caption(i)}
			{#if i === 0}
				<p>
					One core of bristlecone pine, close up: <strong>{coreStart} to {coreEnd}</strong>. Each band is a year. A wide
					ring was a good year; a narrow one usually means a dry year<Cite ids="methuselah-walk-rain" />.
				</p>
				<p class="note">
					Each ring averages {facts.samples.min} to {facts.samples.max} samples against what was expected of a tree that
					age, not millimetres. Width is data; wood colour, grain and the tray are ours.
				</p>
			{:else if i === 1}
				<p>
					Forty cores in one tray: <strong><Fig id="methuselah-walk-rings" format={fmtInt} /></strong> from {facts.first_year.label} to
					{facts.last_year.label}, none missing. No single tree is that old; records like this join living pines up to
					<Fig id="bristlecone-living-and-dead" format={fmtInt} /> old with dead wood beside them.
				</p>
				<p class="note">
					Each core holds {marks.tray.rings_per_core} years. Sample depth never drops below {facts.samples.min}; the
					thinnest stretch is {marks.thinnest_millennium.label}.
				</p>
			{:else if i === 2}
				<p>
					Twelve dates, each pinned to its own ring. Every one of them was worked out by counting rings, in this wood or
					another.
				</p>
				<p class="note">
					In <Fig id="natgeo-beam-expedition" format={String} /> the National Geographic Society sent its First Beam
					Expedition to Mesa Verde; its {renfrewYear} article told how bristlecones showed radiocarbon dates before
					<Fig id="bristlecone-corrected-radiocarbon" /> were too young.
				</p>
			{:else if i === 3}
				<p>
					Back to the same core. A storm on the sun marked <Fig id="ring-date-solar-storm-993" />. In wood cut with metal
					tools in Newfoundland, the bark sits <strong>{countSpan} rings</strong> further out — fixing Norse presence to
					<Fig id="ring-date-lanse-aux-meadows" />.
				</p>
				<p class="note">These are the California pines’ own rings for those years, not the Newfoundland wood’s.</p>
			{:else}
				<p>
					Your turn. Slide the magnifying glass along the cores — or use the arrow keys — to name any year and see how its
					growth compared with normal.
				</p>
				<p class="note">
					Left and right move one ring; up and down move one core ({marks.tray.rings_per_core} years). On a touch screen,
					swipe up or down to keep scrolling.
				</p>
			{/if}
		{/snippet}
	</Stage>
</div>

<style>
	.kicker {
		margin: 0.35rem 0 0;
		font-family: var(--font-mono);
		font-size: 0.8rem;
		color: var(--accent-sienna);
	}
</style>
