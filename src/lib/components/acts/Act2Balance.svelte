<script lang="ts">
	import Cite from '#lib/components/Cite.svelte';
	import Fig from '#lib/components/Fig.svelte';
	import Stage from '#lib/components/Stage.svelte';
	import { claim, claimYear, num } from '#lib/data/claims.ts';
	import { about, portion } from '#lib/data/words.ts';
	import facts from '#lib/data/wytham_wood.json';
	import { plotLoad } from '#lib/geo/balance.ts';
	import Balance from './Balance.svelte';

	const hectares = num('wytham-plot-area') ?? 0;
	const bus = num('bus-unladen-weight') ?? 0;
	const laser = plotLoad(num('wytham-agb-tls') ?? 0, hectares, bus);
	const formulas = plotLoad(num('wytham-agb-allometric') ?? 0, hectares, bus);
	const giants = (num('wytham-large-tree-biomass-share') ?? 0) / 100;
	const share = portion(giants * 100);
	const formulaYear = claimYear('wytham-agb-allometric');
	const [pitchLong = NaN, pitchWide = NaN] = String(claim('football-pitch-dimensions')?.value).match(/\d+/g)?.map(Number) ?? [];
	const pitches = (hectares * 10_000) / (pitchLong * pitchWide);

	const whole = (v: number) => Math.round(v).toLocaleString('en-GB');
	const tenth = (v: number) => v.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
	// Rounded the way a reader would check it: 48 buses less 27 is 21.
	const missed = Math.round(laser.buses) - Math.round(formulas.buses);

	let step = $state(0);

	const tags = (i: number): { wood: [string, string]; buses: [string, string] | null } => ({
		wood: (
			[
				[whole(facts.trees), 'trees'],
				[`${whole(formulas.tonnes)} t`, 'said the formulas'],
				[`${whole(laser.tonnes)} t`, 'says the laser'],
				[whole(facts.giants), 'giants']
			] as [string, string][]
		)[i],
		buses: (
			[
				null,
				[tenth(formulas.buses), 'London buses'],
				[tenth(laser.buses), 'London buses'],
				[tenth(laser.buses * giants), `of the ${whole(laser.buses)}`]
			] as ([string, string] | null)[]
		)[i]
	});

	const labels = [
		`A painted slab of woodland with ${facts.trees} trees on it, from saplings to one giant that towers over the rest.`,
		`The wood hangs from one end of a balance. ${tenth(formulas.buses)} red London buses are stacked on the other. The wood's side hangs lower.`,
		`${tenth(laser.buses)} buses are stacked on the right, and the beam is level.`,
		`The beam is level. On the left, ${facts.giants} giant trees are painted in heartwood orange and the rest are pale. On the right, ${tenth(laser.buses * giants)} of the buses are bright and the rest are faint.`
	];
</script>

<section class="act2" aria-labelledby="act2-heading">
	<Stage
		id="act2-heading"
		title="The hidden weight of a wood"
		names={['The wood', 'By the old formulas', 'By laser', 'The giants']}
		bind:step
	>
		{#snippet under()}
			<p class="kicker">Act II · the balance</p>
		{/snippet}

		{#snippet picture(i, still)}
			<Balance
				step={i}
				{still}
				needed={laser.buses}
				formulas={formulas.buses}
				{giants}
				tags={tags(i)}
				missed="the {missed} the formulas missed"
				note={[`${whole(facts.biggest_share_of_wood * 100)}%`, 'of all this wood is in one tree']}
				label={labels[i]}
			/>
		{/snippet}

		{#snippet caption(i)}
			{#if i === 0}
				<p>
					This is a real corner of Wytham Woods, near Oxford. Each of its <strong>{whole(facts.trees)}</strong>
					living trees<Cite ids="wytham-trees-scanned" /> stands where a laser scanner found it, drawn as big as the
					wood it holds.
				</p>
				<p class="note">
					The plot covers <Fig id="wytham-plot-area" />, {about(pitches)} football pitches<Cite ids="football-pitch-dimensions" />. Only a tree’s place and its
					amount of wood are data. Its shape is ours.
				</p>
			{:else if i === 1}
				<p>
					For decades, foresters ran a tape round each trunk and read its weight off a formula. The {formulaYear}
					formulas<Cite ids="wytham-agb-allometric" /> say <strong>{whole(formulas.tonnes)} tonnes</strong>, or
					{whole(formulas.buses)} London buses<Cite ids="bus-unladen-weight" />. Load them on, and the wood still wins.
				</p>
			{:else if i === 2}
				<p>
					Scan every trunk and branch instead, and it comes to <strong>{whole(laser.tonnes)} tonnes</strong><Cite
						ids="wytham-agb-tls"
					/>. It takes {whole(laser.buses)} buses to balance the wood. The formulas had missed {missed} of them.
				</p>
			{:else}
				<p>
					The missing wood was in plain sight. {share[0].toUpperCase()}{share.slice(1)} the weight<Cite ids="wytham-large-tree-biomass-share" /> stands in
					<strong>{whole(facts.giants)} giants</strong>, trees wider than any the old formulas were built on<Cite
						ids="wytham-large-trees-exceed-calibration"
					/>.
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
