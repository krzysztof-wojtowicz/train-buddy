<script lang="ts">
	let { coords, marker }: { coords: unknown; marker: unknown } = $props();
</script>

<div
	data-testid="map"
	data-coords={JSON.stringify(coords)}
	data-marker={JSON.stringify(marker)}
></div>
