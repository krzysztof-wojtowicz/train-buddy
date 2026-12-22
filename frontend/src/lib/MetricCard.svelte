<script lang="ts">
	import type { LoadDay } from './api';
	import type { Metric } from './metrics';
	import Card from './ui/Card.svelte';
	import Num from './ui/Num.svelte';
	import WellnessChart from './WellnessChart.svelte';

	let { days, metric }: { days: LoadDay[]; metric: Metric } = $props();

	const values = $derived(days.map(metric.pick));
	const latest = $derived(values.findLast((v) => v != null) ?? null);
</script>

<Card compact>
	<h2>{metric.label}</h2>
	{#if latest === null}
		<p>No data</p>
	{:else}
		<p class="latest">
			<Num value={metric.format ? metric.format(latest) : `${Math.round(latest)} ${metric.unit}`} />
		</p>
		<WellnessChart dates={days.map((d) => d.date)} {values} label={metric.label} />
	{/if}
</Card>

<style>
	h2,
	.latest {
		margin: 0;
	}
	.latest {
		font-size: var(--text-lg);
	}
</style>
