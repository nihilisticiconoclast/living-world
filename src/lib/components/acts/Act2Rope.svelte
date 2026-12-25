<script lang="ts">
	import Cite from '#lib/components/Cite.svelte';
	import Fig from '#lib/components/Fig.svelte';
	import Stage from '#lib/components/Stage.svelte';
	import { num } from '#lib/data/claims.ts';
	import facts from '#lib/data/wytham_wood.json';
	import Rope from './Rope.svelte';

	const threshold = num('wytham-large-tree-diameter') ?? Infinity;
	const others = facts.trees - facts.giants;
	const giantShare = Math.round(facts.giants_share_of_wood * 100);
	const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
	const ten = WORDS[facts.few.biggest] ?? String(facts.few.biggest);

	let step = $state(0);
	const labels = [
		`A painted slab of woodland. A thread rises from every tree: thick rust-coloured ones from ${facts.giants} giants, fine green ones from the rest.`,
		'The threads have twisted into one rope, with a rust stripe and a green stripe winding round it.',
		`The rope has parted in two. The cut end of one half shows ${facts.giants} thick rust threads. The other shows ${others} fine green ones.`,
		`Most of the rope has gone pale. ${facts.few.biggest} thick threads and ${facts.few.smallest} fine ones keep their colour.`
	];
</script>

<section class="rope-act" aria-labelledby="rope-heading">
	<Stage id="rope-heading" title="One rope, two halves" names={['A thread from every tree', 'One rope', 'Two halves', `The ${ten} biggest`]} cartouche bind:step>
		{#snippet under()}
			<p class="kicker">Act II · the rope</p>
		{/snippet}

		{#snippet picture(i, still)}
			<Rope step={i} {still} {threshold} label={labels[i]} />
		{/snippet}

		{#snippet caption(i)}
			{#if i === 0}
				<p>
					Here is the same wood once more. A thread runs from every one of its <strong>{facts.trees}</strong> trees<Cite
						ids="wytham-trees-scanned"
					/>, as thick as the wood that tree holds.
				</p>
				<p class="note">
					Rust threads come from the giants, trees more than <Fig id="wytham-large-tree-diameter" /> across. Green ones come
					from all the rest.
				</p>
			{:else if i === 1}
				<p>
					Twist them together, and the whole wood makes one rope. The rust stripe and the green stripe wind round it, each
					as wide as the other.
				</p>
			{:else if i === 2}
				<p>
					Now pull it apart. One half is <strong>{facts.giants} giants</strong>. The other half is the
					<strong>{others} trees</strong> left over.
				</p>
				<p class="note">
					By volume of wood the halves are {giantShare}% and {100 - giantShare}%. The study puts the giants at
					<Fig id="wytham-large-tree-biomass-share" /> of the weight.
				</p>
			{:else}
				<p>
					It goes further. The {ten} biggest trees hold as much wood as the <strong>{facts.few.smallest} smallest</strong>
					put together. Touch any thread to meet its tree.
				</p>
				<p class="note">Where each tree stands and how much wood it holds is data. The rope is ours.</p>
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
