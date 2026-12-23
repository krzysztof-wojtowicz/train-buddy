<script lang="ts">
	let {
		days,
		dates,
		values,
		label,
		average,
		band
	}: {
		days?: unknown[];
		dates?: string[];
		values?: unknown[];
		label?: string;
		average?: unknown[];
		band?: object;
	} = $props();
</script>

<div
	data-testid="chart"
	data-label={label ?? 'fitness'}
	data-n={(days ?? dates)?.length}
	data-values={JSON.stringify(values ?? null)}
	data-average={JSON.stringify(average ?? null)}
	data-band={JSON.stringify(band ?? null)}
></div>
