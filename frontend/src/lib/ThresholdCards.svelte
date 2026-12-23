<script lang="ts">
	import type { Thresholds } from './api';
	import { THRESHOLDS, thresholdView } from './stats';
	import Card from './ui/Card.svelte';
	import Num from './ui/Num.svelte';
	import Skeleton from './ui/Skeleton.svelte';
	import WellnessChart from './WellnessChart.svelte';

	let { thresholds }: { thresholds: Thresholds | null } = $props();

	const cards = $derived(
		THRESHOLDS.flatMap((k) => {
			const points = thresholds?.[k] ?? [];
			const view = thresholdView(k, points);
			return view ? [{ k, points, view }] : [];
		})
	);
</script>

<div class="cards">
	{#if thresholds === null}
		{#each [0, 1, 2, 3] as i (i)}
			<Card compact><Skeleton w="40%" h="0.9rem" /><Skeleton h="5rem" /></Card>
		{/each}
	{:else}
		{#each cards as c (c.k)}
			<Card compact>
				<h2>{c.view.label}</h2>
				<p class="latest">
					<Num value={c.view.latest} />
					<span class="change" style:color="var({c.view.tone})"><Num value={c.view.change} /></span>
				</p>
				<!-- pace is plotted as speed, so a rising line is a faster threshold -->
				<WellnessChart
					dates={c.points.map((p) => p.date)}
					values={c.points.map((p) => p.value)}
					label={c.view.label}
				/>
			</Card>
		{/each}
	{/if}
</div>

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--space-2);
	}
	h2,
	.latest {
		margin: 0;
	}
	.latest {
		font-size: var(--text-lg);
	}
	.change {
		font-size: var(--text-sm);
		margin-left: var(--space-1);
	}
</style>
