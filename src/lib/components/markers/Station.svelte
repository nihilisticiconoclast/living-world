<script lang="ts">
	/** A numbered survey station, as on a map: a button that takes the reader to one story of a plate. */
	interface Props {
		n: number;
		on?: boolean;
		label: string;
		onclick?: () => void;
	}

	let { n, on = false, label, onclick }: Props = $props();
</script>

<button type="button" class="station" class:is-on={on} aria-pressed={on} aria-label={label} {onclick}>{n}</button>

<style>
	.station {
		/* --station: how big, if the plate says so */
		position: relative;
		width: var(--station, 1.9rem);
		height: var(--station, 1.9rem);
		padding: 0;
		font: 600 calc(var(--station, 1.9rem) / 2) / 1 var(--font-serif);
		font-variant-numeric: lining-nums;
		color: var(--ink-umber);
		background: var(--paper-vellum);
		border: 1.5px solid var(--ink-walnut);
		border-radius: 50%;
		cursor: pointer;
		transition:
			background-color 300ms ease,
			color 300ms ease;
	}

	.station::before {
		/* the survey ring */
		content: '';
		position: absolute;
		inset: -5px;
		border: 1px solid var(--ink-walnut);
		border-radius: 50%;
		opacity: 0.55;
	}

	.station::after {
		/* 44 px of touch around a small mark */
		content: '';
		position: absolute;
		inset: calc((100% - 2.75rem) / 2);
	}

	.station:hover,
	.station.is-on {
		color: var(--paper-vellum);
		background: var(--ink-umber);
	}

	.station:focus-visible {
		outline: 2px solid var(--ink-sepia);
		outline-offset: 7px;
	}
</style>
