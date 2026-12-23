<script lang="ts">
	import { onMount } from 'svelte';

	let {
		coords,
		marker,
		family,
		onready
	}: { coords: unknown; marker: unknown; family: string; onready?: () => void } = $props();
	// A test holds the map back by setting a gate promise; without one the map is ready at once.
	onMount(() => {
		void ((globalThis as { __mapGate?: Promise<void> }).__mapGate ?? Promise.resolve()).then(() =>
			onready?.()
		);
	});
</script>

<div
	data-testid="map"
	data-coords={JSON.stringify(coords)}
	data-family={family}
	data-marker={JSON.stringify(marker)}
></div>
