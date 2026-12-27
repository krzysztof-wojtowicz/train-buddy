<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { getPerformance, type Performance, type Rating } from './api.js';
	import { formatClock } from './locale.js';
	import Card from './ui/Card.svelte';
	import Gauge from './ui/Gauge.svelte';
	import Message from './ui/Message.svelte';
	import Num from './ui/Num.svelte';

	let { today }: { today: string } = $props();

	const RACES: Record<number, string> = {
		5000: '5 km',
		10000: '10 km',
		21097.5: 'Half marathon',
		42195: 'Marathon'
	};
	const RATINGS: Rating[] = ['Poor', 'Fair', 'Good', 'Excellent', 'Superior'];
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
	const compared = $derived(
		vo2.some((v) => v.previous) || data?.races.some((r) => r.previous_seconds != null)
	);
	// gain above 0 is an improvement, below 0 a decline; `words` says by how much
	const trend = (gain: number, words: string) =>
		gain > 0
			? { text: `↑ ${words}`, color: 'var(--success)' }
			: gain < 0
				? { text: `↓ ${words}`, color: 'var(--warning)' }
				: { text: '→ No change', color: 'var(--muted)' };
	const vo2Trend = (value: number, previous: number) => {
		const gain = Math.round((value - previous) * 10) / 10;
		return trend(gain, gain > 0 ? `+${gain}` : String(gain));
	};
	const raceTrend = (seconds: number, previous: number) => {
		const gain = previous - seconds;
		const by = Math.abs(gain);
		return trend(
			gain,
			`${by < 60 ? `${by} s` : formatClock(by)} ${gain > 0 ? 'faster' : 'slower'}`
		);
	};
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
						<Gauge
							label="{v.sport} VO2 max"
							value={v.value}
							caption={v.rating}
							tone={v.rating ? `--rating-${RATINGS.indexOf(v.rating) + 1}` : undefined}
							limits={v.limits ?? null}
						/>
						<p class="label"><Num value={day(v.date)} />, {v.source}</p>
						{#if v.previous}
							{@const t = vo2Trend(v.value, v.previous.value)}
							<p class="label trend" style:color={t.color}><Num value={t.text} /></p>
						{/if}
					</div>
				{/each}
			</div>
			{#if vo2.some((v) => !v.limits)}
				<p class="label">
					<a href={resolve('/settings#athlete')}>Add your birth date and sex in Settings</a> for a rating
				</p>
			{/if}
		{/if}
		{#if data.races.length}
			<p class="label">Estimate from threshold pace</p>
			<dl>
				{#each data.races as r (r.distance_m)}
					<dt>{RACES[r.distance_m]}</dt>
					<dd><Num value={formatClock(r.seconds)} /></dd>
					<dd class="label">
						{#if r.previous_seconds != null}
							{@const t = raceTrend(r.seconds, r.previous_seconds)}
							<span class="trend" style:color={t.color}><Num value={t.text} /></span>
						{/if}
					</dd>
				{/each}
			</dl>
		{/if}
		{#if compared}<p class="label note">Changes compare with 14 days ago</p>{/if}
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
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
		max-width: 24rem;
		margin-bottom: var(--space-3);
	}
	dl {
		display: grid;
		grid-template-columns: auto auto auto;
		justify-content: start;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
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
	dd.label {
		text-align: left;
	}
	.note {
		margin-top: var(--space-2);
	}
</style>
