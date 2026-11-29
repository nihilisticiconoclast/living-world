<script lang="ts">
	import Neatline from '#lib/components/Neatline.svelte';
</script>

<main class="atlas-demo">
	<h1>Weighing the Living World</h1>
	<p>
		An interactive atlas, styled like an old National Geographic map and hosted on GitHub Pages,
		about how satellites are now measuring <strong>how much the world's forests weigh</strong>.
	</p>

	<Neatline title="Plate I" source="Source line placeholder">
		<div class="plate-placeholder" role="img" aria-label="Empty archival sea-buff map plate placeholder"></div>
	</Neatline>
</main>

<style>
	.atlas-demo {
		max-width: 72rem;
		margin-inline: auto;
		padding: clamp(1.5rem, 4vw, 3.5rem) clamp(1rem, 4vw, 2.5rem);
	}

	.plate-placeholder {
		width: 100%;
		aspect-ratio: 16 / 9;
		background: var(--map-sea-buff);
		border-radius: 1px;
	}
</style>
