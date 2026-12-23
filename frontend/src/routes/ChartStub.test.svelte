<script lang="ts">
	let {
		days,
		dates,
		values,
		label,
		average,
		band,
		color,
		kind,
		scores,
		hours
	}: {
		days?: unknown[];
		dates?: string[];
		values?: unknown[];
		label?: string;
		average?: unknown[];
		band?: object;
		color?: string;
		kind?: string;
		scores?: unknown[];
		hours?: unknown[];
	} = $props();
</script>

<div
	data-testid="chart"
	data-label={label ?? 'fitness'}
	data-n={(days ?? dates)?.length}
	data-values={JSON.stringify(values ?? hours ?? null)}
	data-scores={JSON.stringify(scores ?? null)}
	data-color={color}
	data-kind={kind}
	data-average={JSON.stringify(average ?? null)}
	data-band={JSON.stringify(band ?? null)}
></div>
