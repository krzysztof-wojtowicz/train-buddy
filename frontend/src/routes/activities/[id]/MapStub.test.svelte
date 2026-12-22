<script lang="ts">
	let { coords, marker, family }: { coords: unknown; marker: unknown; family: string } = $props();
</script>

<div
	data-testid="map"
	data-coords={JSON.stringify(coords)}
	data-family={family}
	data-marker={JSON.stringify(marker)}
></div>
