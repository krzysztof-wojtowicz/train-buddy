<script lang="ts">
	import Card from './Card.svelte';
	import Skeleton from './Skeleton.svelte';
	import TileGrid from './TileGrid.svelte';

	// track: an activity tile keeps room for one; a workout never has it
	let { label = false, track = true }: { label?: boolean; track?: boolean } = $props();
</script>

<!-- Same box and shape as SportTile. -->
<Card class="tile-skeleton" aria-busy="true">
	<TileGrid label={label ? heading : undefined} side={track ? side : undefined}>
		{#snippet icon()}<Skeleton w="1.5rem" h="1.1rem" />{/snippet}
		{#snippet name()}<Skeleton w="12rem" h="1.5rem" />{/snippet}
		{#snippet date()}<Skeleton w="6rem" h="0.9rem" />{/snippet}
		{#snippet meta()}<Skeleton w="14rem" h="1.3rem" />{/snippet}
		{#snippet profile()}<Skeleton h="2rem" />{/snippet}
	</TileGrid>
</Card>

{#snippet side()}<span><Skeleton h="100%" /></span>{/snippet}
{#snippet heading()}<Skeleton w="7rem" h="1.25rem" />{/snippet}

<style>
	:global(section.card.tile-skeleton) {
		padding: var(--space-2) var(--space-3);
	}
</style>
