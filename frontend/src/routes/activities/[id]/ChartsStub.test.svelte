<script lang="ts">
	let { series, oncursor }: { series: { label: string }[]; oncursor: (i: number | null) => void } =
		$props();
</script>

<div data-testid="charts">{series.map((s) => s.label).join(',')}</div>
<button data-testid="hover" onclick={() => oncursor(0)}>hover</button>
