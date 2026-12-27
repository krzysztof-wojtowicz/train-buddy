<script lang="ts">
	import { onMount } from 'svelte';

	let {
		coords,
		marker,
		family,
		speed,
		heartrate,
		shown,
		onready
	}: {
		coords: unknown;
		marker: unknown;
		family: string;
		speed?: unknown;
		heartrate?: unknown;
		shown?: boolean;
		onready?: () => void;
	} = $props();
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
	data-speed={JSON.stringify(speed)}
	data-heartrate={JSON.stringify(heartrate)}
	data-shown={shown}
></div>
