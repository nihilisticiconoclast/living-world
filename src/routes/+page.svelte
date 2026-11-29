<script lang="ts">
	import Act2BusScale from '#lib/components/acts/Act2BusScale.svelte';
	import Act3TrueSizeDrag from '#lib/components/acts/Act3TrueSizeDrag.svelte';
</script>

<main class="atlas-demo">
	<h1>Weighing the Living World</h1>
	<p>
		An interactive atlas, styled like an old National Geographic map and hosted on GitHub Pages,
		about how satellites are now measuring <strong>how much the world's forests weigh</strong>.
	</p>

	<Act2BusScale />
	<Act3TrueSizeDrag />
</main>

<style>
	.atlas-demo {
		max-width: 72rem;
		margin-inline: auto;
		padding: clamp(1.5rem, 4vw, 3.5rem) clamp(1rem, 4vw, 2.5rem);
	}
</style>
