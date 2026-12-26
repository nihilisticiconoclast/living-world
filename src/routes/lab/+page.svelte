<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount, type Component } from 'svelte';
	import { describePlate } from '#lib/lab.ts';
	import { whenNear } from '#lib/near.ts';

	type PlateModule = { default: Component };
	type Plate = ReturnType<typeof describePlate> & {
		load: () => Promise<PlateModule>;
	};

	const modules = import.meta.glob<PlateModule>('/src/lib/components/lab/*.svelte');
	const plates: Plate[] = Object.entries(modules)
		.map(([file, load]) => ({ ...describePlate(file), load }))
		.sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
	const roots = new Map<string, HTMLElement>();
	const requested = new Set<string>();
	let components = $state<Record<string, Component>>({});
	let failures = $state<Record<string, boolean>>({});

	function register(node: HTMLElement, address: string) {
		roots.set(address, node);
		return {
			destroy() {
				roots.delete(address);
			}
		};
	}

	async function openPlate(plate: Plate) {
		if (requested.has(plate.address)) return;
		requested.add(plate.address);
		try {
			const module = await plate.load();
			components[plate.address] = module.default;
		} catch (error) {
			failures[plate.address] = true;
			console.error(`Sketchbook: ${plate.name} failed to load`, error);
		}
	}

	onMount(() => {
		if (typeof IntersectionObserver === 'undefined') {
			plates.forEach((plate) => void openPlate(plate));
			return;
		}
		const cleanups = plates.map((plate) =>
			whenNear(roots.get(plate.address), () => void openPlate(plate), '100% 0px')
		);
		return () => cleanups.forEach((cleanup) => cleanup?.());
	});
</script>

<svelte:head>
	<title>Sketchbook · Heartwood</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="lab">
	<header class="intro">
		<h1>Sketchbook</h1>
		<p>New plates are tried here first. The good ones move to the atlas.</p>
		<a href={resolve('/')} class="back">Back to the atlas</a>
	</header>

	{#if plates.length === 0}
		<p class="empty">Nothing here yet.</p>
	{:else}
		<div class="plates">
			{#each plates as plate (plate.address)}
				<section
					id={plate.address}
					class="plate"
					aria-labelledby={`${plate.address}-heading`}
					use:register={plate.address}
				>
					<h2 id={`${plate.address}-heading`}>{plate.name}</h2>
					<div class="plate-body">
						{#if failures[plate.address]}
							<p class="message error" role="alert">This sketch didn't load.</p>
						{:else if components[plate.address]}
							{@const Sketch = components[plate.address]}
							<svelte:boundary>
								<Sketch />
								{#snippet failed()}
									<p class="message error" role="alert">This sketch didn't load.</p>
								{/snippet}
							</svelte:boundary>
						{:else}
							<p class="message">Opening this sketch…</p>
						{/if}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</main>

<style>
	.lab {
		width: 100%;
	}

	.intro {
		padding: clamp(2.5rem, 6vw, 6rem) clamp(1rem, 4vw, 4rem) clamp(2rem, 4vw, 4rem);
		border-bottom: 1px solid var(--rule-engraved);
	}

	.intro h1 {
		margin-bottom: 1rem;
	}

	.intro p {
		max-width: 66ch;
		margin-bottom: 1.5rem;
	}

	.back {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--accent-moss);
		text-decoration-thickness: 1px;
		text-underline-offset: 0.25em;
	}

	.empty {
		padding: clamp(2rem, 4vw, 4rem);
	}

	.plate {
		width: 100%;
		padding-top: clamp(1.5rem, 3vw, 3rem);
		border-bottom: 1.5px solid var(--ink-walnut);
		scroll-margin-top: 1rem;
	}

	.plate h2 {
		padding-inline: clamp(1rem, 4vw, 4rem);
		margin-bottom: 1.5rem;
	}

	.plate-body {
		width: 100%;
		min-height: max(30rem, 100svh);
	}

	.message {
		padding: clamp(1rem, 4vw, 4rem);
		font-family: var(--font-mono);
		font-size: 0.875rem;
	}

	.error {
		color: var(--ink-umber);
	}
</style>
