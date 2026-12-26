<script lang="ts">
	import Cite from '#lib/components/Cite.svelte';
	import Stage from '#lib/components/Stage.svelte';
	import { claim, claimYear, claimYears, num } from '#lib/data/claims.ts';
	import { parseCounts } from '#lib/geo/pledge.ts';
	import PledgeMap from './PledgeMap.svelte';

	// "38 million of 3 billion": one mark on the map for every million.
	const MARK = 1_000_000;
	const [plantedTrees = 0, pledgedTrees = 0] = parseCounts(String(claim('eu-trees-planted')?.value ?? ''));
	const planted = Math.round(plantedTrees / MARK);
	const promised = Math.round(pledgedTrees / MARK);

	const sink: [number, number, number] = [num('eu-sink-2010') ?? 0, num('eu-sink-2030-target') ?? 0, num('eu-sink-2030-projected') ?? 0];
	const years: [string, string] = [claimYear('eu-sink-2010'), claimYear('eu-sink-2030-target')];
	const cut = num('eu-harvest-cut-needed');
	const harvestShare = String(claim('europe-harvest-share-of-losses')?.value ?? '').match(/\d+/)?.[0];
	const [harvestFrom, harvestTo] = claimYears('europe-harvest-share-of-losses') ?? [];
	const spruce = claimYears('europe-spruce-disturbance-fivefold') ?? [];

	const whole = (v: number) => v.toLocaleString('en-GB');
	const inWords = (n: number) => (n >= 1e9 ? `${whole(n / 1e9)} billion` : `${whole(n / 1e6)} million`);

	let step = $state(0);
	const labels = [
		`A painted map of the European Union as bare brown ground, scattered evenly with ${whole(promised)} small pale trees.`,
		`The same map. ${planted} of the trees have turned green. The rest are still pale.`,
		`The cut end of a great log. It stands for ${sink[0]} million tonnes of carbon dioxide a year, in ${years[0]}.`,
		`The log has lost its outer rings. Its face has shrunk to ${sink[2]}, well inside a dashed ring marking the target of ${sink[1]}.`
	];
</script>

<section class="pledge-act" aria-labelledby="pledge-heading">
	<Stage id="pledge-heading" title="The promise and the planting" names={['The promise', 'The planting', 'The great log', 'What it is losing']} cartouche bind:step>
		{#snippet under()}
			<p class="kicker">Act II · Europe</p>
		{/snippet}

		{#snippet picture(i, still)}
			<PledgeMap step={i} {still} {promised} {planted} {sink} {years} label={labels[i]} />
		{/snippet}

		{#snippet caption(i)}
			{#if i === 0}
				<p>
					The EU has promised to plant <strong>{inWords(pledgedTrees)} trees</strong><Cite ids="eu-trees-planted" />. Here
					is that promise on bare ground: {whole(promised)} pale young trees, one for every million.
				</p>
			{:else if i === 1}
				<p>
					When the study behind these figures came out, <strong>{inWords(plantedTrees)}</strong> had been planted<Cite
						ids="eu-trees-planted"
					/>. On this map, that is {planted} trees.
				</p>
				<p class="note">
					How many turn green is data. Which ones do, and what kind of tree they are, is not. Overseas regions are left out.
				</p>
			{:else if i === 2}
				<p>
					The forests already standing soak up carbon as they grow. In {years[0]} the EU’s took in the equivalent of
					<strong>{sink[0]} million tonnes</strong> of carbon dioxide<Cite ids="eu-sink-2010" />. Picture that as the end of
					one great log.
				</p>
			{:else}
				<p>
					Now it is losing its outer rings. By {years[1]} it is heading for <strong>{sink[2]}</strong><Cite
						ids="eu-sink-2030-projected"
					/>, against a target of {sink[1]}<Cite ids="eu-sink-2030-target" />. Closing the gap would take every promised
					tree, and {cut}% less felling<Cite ids="eu-harvest-cut-needed" />.
				</p>
				<p class="note">
					Felling for timber caused about {harvestShare}% of the biomass Europe’s forests lost between {harvestFrom} and
					{harvestTo}<Cite ids="europe-harvest-share-of-losses" />. Spruce lost to storms and beetles rose fivefold between
					{spruce[0]}–{spruce[1]} and {spruce[2]}–{spruce[3]}<Cite ids="europe-spruce-disturbance-fivefold" />.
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
