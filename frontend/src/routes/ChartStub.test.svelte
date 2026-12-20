<script lang="ts">
	let {
		days,
		dates,
		values,
		label
	}: { days?: unknown[]; dates?: string[]; values?: unknown[]; label?: string } = $props();
</script>

<div
	data-testid="chart"
	data-label={label ?? 'fitness'}
	data-n={(days ?? dates)?.length}
	data-values={JSON.stringify(values ?? null)}
></div>
