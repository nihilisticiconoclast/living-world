<script lang="ts">
	import Cite from '#lib/components/Cite.svelte';
	import Stage from '#lib/components/Stage.svelte';
	import { claim, claimYear, num } from '#lib/data/claims.ts';
	import clearing from '#lib/data/clearing.json';
	import places from '#lib/data/places.json';
	import { inflation, radiusKm, sentence, townsWithin, type LonLat, type Place } from '#lib/geo/sheets.ts';
	import LossMap from './LossMap.svelte';

	const TOWNS = ([...places.printed, ...places.listed] as Place[]).sort((a, b) => b[3] - a[3]);
	const TROPICS: LonLat = [-62, -7];
	const HOME: LonLat = [-1.5, 52.5];

	const lossMha = num('tropical-primary-loss-2025') ?? 0;
	const km2 = lossMha * 10_000;
	const km = radiusKm(km2);
	const lossYear = claimYear('tropical-primary-loss-2025');
	const fall = Math.abs(num('tropical-primary-loss-change-2025') ?? 0);
	const londons = km2 / (num('greater-london-area') ?? NaN);
	const print = (String(claim('biomass-scene-dimensions')?.value).match(/\d+/g) ?? ['100', '60']).slice(0, 2).map(Number) as [number, number];
	const printKm2 = print[0] * print[1];
	const prints = km2 / printKm2;
	const counties = printKm2 / (num('gloucestershire-area') ?? NaN);
	const swell = inflation(HOME[1]);
	const atHome = townsWithin(TOWNS, HOME, km).map((t) => t[0]);

	const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
	const tenth = (v: number) => v.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
	const whole = (v: number) => Math.round(v).toLocaleString('en-GB');

	let step = $state(0);
	let place = $state.raw<LonLat>([2.5, 48.6]);
	let sheet = $state<'home' | 'mercator'>('home');
	const beneath = $derived(townsWithin(TOWNS, place, km).map((t) => t[0]));
	const shown = $derived(beneath.slice(0, 4));

	const labels = $derived([
		'A painted map of the world, its forests green. A dot in the Amazon is shown again through a lens: a round clearing full of tree stumps.',
		`A painted map of Britain. The clearing covers the middle of England, with ${sentence(atHome.slice(0, 6))} inside it.`,
		'The same map drawn in Mercator’s projection. The clearing is much bigger, and a dashed ring inside it shows its size in the Amazon.',
		`Radar pictures laid like photographs over the clearing. ${WORDS[Math.round(prints)]} of them almost cover it.`,
		`A painted map of Europe with the clearing on it. It covers ${shown.length ? sentence(shown) : 'no big town'}.`
	]);
</script>

<section class="act3" aria-labelledby="act3-heading">
	<Stage
		id="act3-heading"
		title="Drag the loss across home"
		names={['In the Amazon', 'At home', 'On Mercator’s map', 'From space', 'Your turn']}
		cartouche
		bind:step
	>
		{#snippet under()}
			<p class="kicker">Act III · the same hole, moved</p>
		{/snippet}

		{#snippet picture(i, still)}
			<LossMap step={i} {still} {km} {print} {prints} tropics={TROPICS} home={HOME} bind:place under={beneath} named={atHome.slice(0, 4)} bind:sheet label={labels[i]} />
		{/snippet}

		{#snippet caption(i)}
			{#if i === 0}
				<p>
					In {lossYear} the tropics lost <strong>{lossMha} million hectares</strong> of primary forest<Cite
						ids="tropical-primary-loss-2025"
					/>. Gather it all in one place, and it leaves a hole this big in the Amazon.
				</p>
				<p class="note">
					Each stump stands for {clearing.km2_per_stump} km². And this was the better year: {fall}% less than the year before<Cite
						ids="tropical-primary-loss-change-2025"
					/>.
				</p>
			{:else if i === 1}
				<p>
					Now bring that hole home. It swallows {atHome.slice(0, 4).join(', ')} and the wood we just weighed. It is
					<strong>{whole(londons)} times</strong> the size of Greater London<Cite ids="greater-london-area" />.
				</p>
			{:else if i === 2}
				<p>
					On the map most of us grew up with, it would be drawn <strong>{tenth(swell)} times</strong> as big here as in the
					Amazon. The hole hasn’t grown. Mercator’s map shrinks the tropics, and everything they lose.
				</p>
			{:else if i === 3}
				<p>
					The satellite that weighs forests takes pictures {print[0]} km by {print[1]} km<Cite ids="biomass-scene-dimensions" />.
					One is almost twice Gloucestershire<Cite ids="gloucestershire-area" />. A year’s loss would fill
					<strong>{WORDS[Math.round(prints)]}</strong> of them.
				</p>
				<p class="note">The pictures here are painted. Only their size is data.</p>
			{:else}
				<p>
					Your turn. Drag the hole anywhere, or tap the map. Here it would cover
					<strong aria-live="polite">{shown.length ? sentence(shown) : 'no big town'}</strong>{beneath.length > shown.length
						? `, and ${beneath.length - shown.length} more ${beneath.length - shown.length === 1 ? 'town' : 'towns'}`
						: ''}.
				</p>
			{/if}
		{/snippet}
	</Stage>
</section>

<style>
	.kicker {
		margin: 0.35rem 0 0;
		font-family: var(--font-mono);
		font-size: 0.8rem;
		color: var(--accent-sienna);
	}
</style>
