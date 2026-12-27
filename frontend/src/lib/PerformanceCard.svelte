<script lang="ts">
	import { onMount } from 'svelte';
	import { getPerformance, type Performance } from './api.js';
	import { formatClock } from './locale.js';
	import Card from './ui/Card.svelte';
	import Message from './ui/Message.svelte';
	import Num from './ui/Num.svelte';

	let { today }: { today: string } = $props();

	const RACES: Record<number, string> = {
		5000: '5 km',
		10000: '10 km',
		21097.5: 'Half marathon',
		42195: 'Marathon'
	};
	let data = $state<Performance | null>(null);
	let failed = $state(false);

	const vo2 = $derived(
		(
			[
				['Running', data?.vo2max_run],
				['Cycling', data?.vo2max_ride]
			] as const
		).flatMap(([sport, v]) => (v ? [{ sport, ...v }] : []))
	);
	const day = (iso: string) =>
		new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

	onMount(() => {
		getPerformance(today).then(
			(p) => (data = p),
			() => (failed = true)
		);
	});
</script>

{#if failed}
	<Message kind="error">Could not load performance.</Message>
{:else if data && (vo2.length || data.races.length)}
	<Card class="performance">
		<h2>Performance</h2>
		{#if vo2.length}
			<div class="vo2">
				{#each vo2 as v (v.sport)}
					<div>
						<p class="label">{v.sport} VO2 max</p>
						<p class="figure"><Num value={String(Math.round(v.value))} /></p>
						<p class="label"><Num value={day(v.date)} />, {v.source}</p>
					</div>
				{/each}
			</div>
		{/if}
		{#if data.races.length}
			<p class="label">Estimate from threshold pace</p>
			<dl>
				{#each data.races as r (r.distance_m)}
					<dt>{RACES[r.distance_m]}</dt>
					<dd><Num value={formatClock(r.seconds)} /></dd>
				{/each}
			</dl>
		{/if}
	</Card>
{/if}

<style>
	h2,
	.label {
		margin: 0;
		color: var(--muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}
	h2 {
		margin-bottom: var(--space-2);
	}
	.vo2 {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
		margin-bottom: var(--space-3);
	}
	.figure {
		margin: 0;
		font-size: var(--text-xl);
	}
	dl {
		display: grid;
		grid-template-columns: auto auto;
		justify-content: start;
		gap: var(--space-1) var(--space-4);
		margin: var(--space-1) 0 0;
	}
	dt {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	dd {
		margin: 0;
		text-align: right;
	}
</style>
