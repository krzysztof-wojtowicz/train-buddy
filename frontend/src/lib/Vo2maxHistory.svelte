<script lang="ts">
	import { onMount } from 'svelte';
	import { getVo2maxHistory, type Vo2maxHistory } from './api.js';
	import { presetRange } from './stats.js';
	import Card from './ui/Card.svelte';
	import Message from './ui/Message.svelte';
	import Segmented from './ui/Segmented.svelte';
	import Vo2maxChart from './Vo2maxChart.svelte';

	let { today }: { today: string } = $props();

	const ALL = 0;
	const RANGES = [
		{ value: 30, label: 'Last month' },
		{ value: 365, label: '1 year' },
		{ value: ALL, label: 'All' }
	];
	let days = $state(ALL);
	let data = $state.raw<Vo2maxHistory | null>(null);
	let failed = $state(false);

	const shown = $derived.by(() => {
		const from = days === ALL ? '' : presetRange(days, today).from;
		const within = (p: { date: string }) => p.date >= from;
		return data && { run: data.run.filter(within), ride: data.ride.filter(within) };
	});

	onMount(() => {
		getVo2maxHistory().then(
			(h) => (data = h),
			() => (failed = true)
		);
	});
</script>

{#if failed}
	<Message kind="error">Could not load the VO2 max history.</Message>
{:else if shown && (data!.run.length || data!.ride.length)}
	<Card class={['metric', 'wide', 'vo2max-history']}>
		<header>
			<h2>VO2 max history</h2>
			<Segmented label="VO2 max history range" options={RANGES} bind:value={days} />
		</header>
		{#if shown.run.length || shown.ride.length}
			<Vo2maxChart history={shown} />
		{:else}
			<p>No VO2 max in this range</p>
		{/if}
	</Card>
{/if}

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	h2,
	p {
		margin: 0;
		color: var(--muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}
</style>
