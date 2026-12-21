<script lang="ts">
	import type { LoadDay } from './api';
	import type { Metric } from './metrics';
	import Num from './ui/Num.svelte';
	import WellnessChart from './WellnessChart.svelte';

	let { days, metric }: { days: LoadDay[]; metric: Metric } = $props();

	const values = $derived(days.map(metric.pick));
	const latest = $derived(values.findLast((v) => v != null) ?? null);
</script>

<section class="card">
	<h2>{metric.label}</h2>
	{#if latest === null}
		<p>No data</p>
	{:else}
		<p class="latest">
			<Num value={metric.format ? metric.format(latest) : `${Math.round(latest)} ${metric.unit}`} />
		</p>
		<WellnessChart
			dates={days.map((d) => d.date)}
			{values}
			label={metric.label}
			unit={metric.unit}
		/>
	{/if}
</section>

<style>
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: var(--space-2);
	}
	h2,
	.latest {
		margin: 0;
	}
	.latest {
		font-size: var(--text-lg);
	}
</style>
