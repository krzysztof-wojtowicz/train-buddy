<script lang="ts">
	import type { Snippet } from 'svelte';

	// The one shape of an activity or workout tile and of its placeholder (design D4).
	let {
		label,
		icon,
		name,
		date,
		meta,
		profile,
		side
	}: {
		label?: Snippet;
		icon: Snippet;
		name: Snippet;
		date: Snippet;
		meta: Snippet;
		profile?: Snippet;
		side?: Snippet; // the track
	} = $props();
</script>

<div class="tile">
	<div class="grid">
		{#if label}<div class="label">{@render label()}</div>{/if}
		<div class="icon">{@render icon()}</div>
		<div class="name">{@render name()}</div>
		<div class="date">{@render date()}</div>
		<div class="meta-area">{@render meta()}</div>
		{#if profile}<div class="profile">{@render profile()}</div>{/if}
		{#if side}<div class="side">{@render side()}</div>{/if}
	</div>
</div>

<style>
	.tile {
		container-type: inline-size;
	}
	/* no row or column gap: an absent label, profile or track must leave nothing behind */
	.grid {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas:
			'label label label'
			'icon name name'
			'. date side'
			'meta meta meta'
			'profile profile profile';
		align-items: center;
	}
	.label {
		grid-area: label;
	}
	.icon {
		grid-area: icon;
		display: flex;
		align-items: center;
		margin-right: var(--space-1);
	}
	.name {
		grid-area: name;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.date {
		grid-area: date;
		white-space: nowrap;
	}
	/* one height with text or a skeleton inside, so a tile does not grow when it loads */
	.label,
	.date {
		display: flex;
		align-items: center;
		min-height: 1.5rem;
	}
	.side {
		grid-area: side;
		justify-self: end;
	}
	.side > :global(*) {
		display: block;
		width: 3rem;
		height: 2rem;
		overflow: visible;
	}
	.meta-area {
		grid-area: meta;
		display: grid;
		gap: var(--space-1);
		margin-top: var(--space-1);
		min-width: 0;
	}
	.profile {
		grid-area: profile;
		margin-top: var(--space-1);
		min-width: 0;
	}
	.profile > :global(*) {
		display: block;
	}
	@container (min-width: 34rem) {
		.grid {
			grid-template-columns: auto minmax(0, auto) minmax(max-content, 1fr) auto auto;
			/* equal flexible rows above and below keep the text centred beside a taller track */
			grid-template-rows: 1fr auto auto auto 1fr;
			grid-template-areas:
				'. . . profile side'
				'label label label profile side'
				'icon name date profile side'
				'. meta meta profile side'
				'. . . profile side';
		}
		/* the values must not widen the date column, which would squeeze the name */
		.meta-area {
			width: 0;
			min-width: 100%;
		}
		.date {
			margin-left: var(--space-3);
		}
		.profile {
			width: 8rem;
			margin: 0 0 0 var(--space-3);
		}
		.side {
			margin-left: var(--space-3);
		}
		.side > :global(*) {
			width: 6rem;
			height: 4rem;
		}
	}
</style>
