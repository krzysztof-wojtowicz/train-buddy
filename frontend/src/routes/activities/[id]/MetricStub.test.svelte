<script lang="ts">
	let {
		series,
		average,
		index,
		oncursor
	}: {
		series: { key: string; label: string };
		average: number | null;
		index: number | null;
		oncursor: (i: number | null) => void;
	} = $props();
</script>

<div data-testid="metric" data-key={series.key} data-average={average} data-index={index}>
	{series.label}
</div>
<button data-testid="metric-hover" onclick={() => oncursor(1)}>hover metric</button>
