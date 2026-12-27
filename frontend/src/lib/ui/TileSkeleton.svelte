<script lang="ts">
	import Card from './Card.svelte';
	import Skeleton from './Skeleton.svelte';
	import TileGrid from './TileGrid.svelte';

	let { label = false }: { label?: boolean } = $props();
</script>

<!-- Same box and shape as SportTile. -->
<Card class="tile-skeleton" aria-busy="true">
	<TileGrid label={label ? heading : undefined}>
		{#snippet icon()}<Skeleton w="1.5rem" h="1.1rem" />{/snippet}
		{#snippet name()}<Skeleton w="12rem" h="1.5rem" />{/snippet}
		{#snippet date()}<Skeleton w="6rem" h="0.9rem" />{/snippet}
		{#snippet meta()}<Skeleton w="14rem" h="1.5rem" />{/snippet}
		{#snippet profile()}<Skeleton h="2rem" />{/snippet}
		{#snippet side()}<span><Skeleton h="100%" /></span>{/snippet}
	</TileGrid>
</Card>

{#snippet heading()}<Skeleton w="7rem" h="1.25rem" />{/snippet}

<style>
	:global(section.card.tile-skeleton) {
		padding: var(--space-2) var(--space-3);
	}
</style>
