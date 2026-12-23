<script lang="ts">
	import Card from './Card.svelte';
	import Skeleton from './Skeleton.svelte';
</script>

<!-- Same box as ActivityTile: padding, and a text column of name, date and meta lines. -->
<Card class="tile-skeleton" aria-busy="true">
	<Skeleton w="60%" h="1.1rem" />
	<Skeleton w="35%" h="0.9rem" />
	<Skeleton w="50%" h="0.9rem" />
</Card>

<style>
	:global(.tile-skeleton) {
		display: grid;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3);
	}
</style>
