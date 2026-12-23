<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { Thresholds } from './api';
	import { addDays } from './locale';
	import { ms } from './motion';
	import { THRESHOLDS, thresholdView } from './stats';
	import Card from './ui/Card.svelte';
	import Num from './ui/Num.svelte';
	import Skeleton from './ui/Skeleton.svelte';
	import WellnessChart from './WellnessChart.svelte';

	let { thresholds, from, to }: { thresholds: Thresholds | null; from: string; to: string } =
		$props();
	// every day of the range, so the trend line spans it with gaps between values
	const dates = $derived(
		Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 }, (_, i) =>
			addDays(from, i)
		)
	);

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
			<div class="cell" transition:fade={{ duration: ms() }}>
				<Card compact>
					<h2>{c.view.label}</h2>
					<p class="latest">
						<Num value={c.view.latest} />
						<span class="change" style:color="var({c.view.tone})">
							<Num value={c.view.change} />
						</span>
					</p>
					<!-- pace is plotted as speed, so a rising line is a faster threshold -->
					<WellnessChart
						{dates}
						values={dates.map((d) => c.points.find((p) => p.date === d)?.value ?? null)}
						label={c.view.label}
					/>
				</Card>
			</div>
		{/each}
	{/if}
</div>

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--space-2);
	}
	.cell {
		min-width: 0;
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
