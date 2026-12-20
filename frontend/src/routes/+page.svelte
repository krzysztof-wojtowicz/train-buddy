<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		getLoadDaily,
		getLoadWeeks,
		getSyncStatus,
		listSports,
		type LoadDay,
		type LoadWeek,
		type Sport
	} from '#lib/api.js';
	import FitnessChart from '#lib/FitnessChart.svelte';
	import WellnessChart from '#lib/WellnessChart.svelte';
	import { formatDuration, formatWeekRange, isoDate } from '#lib/locale.js';

	const RANGES = [
		{ label: '6 weeks', days: 42 },
		{ label: '3 months', days: 91 },
		{ label: '1 year', days: 365 }
	];

	let rangeDays = $state(91);
	let empty = $state(false);
	let failed = $state(false);
	let rangeFailed = $state(false);
	let latest = 0;
	let days = $state<LoadDay[]>([]);
	let weeks = $state<LoadWeek[]>([]);
	let sports = $state<Sport[]>([]);
	let ready = $state(false);

	const sportName = (key: string) => sports.find((s) => s.key === key)?.name ?? key;
	const today = $derived(days.at(-1));
	const wellness = $derived([
		{ label: 'HRV', unit: 'ms', values: days.map((d) => d.hrv) },
		{ label: 'Resting HR', unit: 'bpm', values: days.map((d) => d.resting_hr) },
		{
			label: 'Sleep',
			unit: 'h',
			values: days.map((d) => (d.sleep_s == null ? null : d.sleep_s / 3600))
		}
	]);

	async function loadDaily(n: number) {
		const end = new Date();
		const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - n);
		const mine = ++latest;
		try {
			const d = await getLoadDaily(isoDate(start), isoDate(end));
			if (mine === latest) days = d; // drop stale responses
		} catch (e) {
			if (mine === latest) throw e;
		}
		return mine === latest;
	}

	async function pick(n: number) {
		rangeDays = n;
		try {
			if (await loadDaily(n)) rangeFailed = false;
		} catch {
			rangeFailed = true;
		}
	}

	onMount(async () => {
		try {
			if ((await getSyncStatus()).activity_count === 0) {
				empty = true;
				return;
			}
			[, weeks, sports] = await Promise.all([
				loadDaily(rangeDays),
				getLoadWeeks(isoDate(new Date()), 8),
				listSports()
			]);
		} catch {
			failed = true;
		} finally {
			ready = true;
		}
	});
</script>

<h1>Dashboard</h1>

{#if empty}
	<p>
		No activities yet. Connect intervals.icu and sync in <a href={resolve('/settings')}>
			Settings
		</a>.
	</p>
{:else if failed}
	<p role="alert">Could not load the dashboard.</p>
{:else if ready}
	{#if today}
		<dl class="current">
			<div>
				<dt>Fitness</dt>
				<dd>{Math.round(today.ctl)}</dd>
			</div>
			<div>
				<dt>Fatigue</dt>
				<dd>{Math.round(today.atl)}</dd>
			</div>
			<div>
				<dt>Form</dt>
				<dd>{Math.round(today.tsb)}</dd>
			</div>
		</dl>
	{/if}

	<div class="ranges">
		{#each RANGES as r (r.days)}
			<button aria-pressed={rangeDays === r.days} onclick={() => pick(r.days)}>{r.label}</button>
		{/each}
	</div>

	{#if rangeFailed}<p role="alert">Could not load this range.</p>{/if}

	<FitnessChart {days} />

	{#each wellness as w (w.label)}
		<h2>{w.label}</h2>
		{#if w.values.every((v) => v == null)}
			<p>No data</p>
		{:else}
			<WellnessChart
				dates={days.map((d) => d.date)}
				values={w.values}
				label={w.label}
				unit={w.unit}
			/>
		{/if}
	{/each}

	<h2>Weeks</h2>
	<div class="row cols"><span></span><span>Time</span><span>Load</span></div>
	<ul class="weeks">
		{#each weeks as w (w.week_start)}
			<li class:rest={w.sports.length === 0}>
				<div class="row head">
					<strong>{formatWeekRange(w.week_start)}</strong>
					<span>{formatDuration(w.moving_time_s)}</span>
					<span>{Math.round(w.load)}</span>
				</div>
				{#each w.sports as s (s.sport_key)}
					<div class="row sport">
						<span>{sportName(s.sport_key)}</span>
						<span>{formatDuration(s.moving_time_s)}</span>
						<span>{Math.round(s.load)}</span>
						<span class="bar" style:--share="{w.load > 0 ? (s.load / w.load) * 100 : 0}%"></span>
					</div>
				{:else}
					<p class="none">No training</p>
				{/each}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.current {
		display: flex;
		gap: var(--space-4);
		margin: 0 0 var(--space-3);
	}
	.current dt {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
	.current dd {
		margin: 0;
		font-size: var(--text-xl);
	}
	.ranges {
		display: flex;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
	}
	.ranges button {
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: var(--space-1) var(--space-3);
	}
	.ranges button[aria-pressed='true'] {
		border-color: var(--accent);
		color: var(--accent);
	}
	.weeks {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: var(--space-2);
	}
	.weeks li {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: var(--space-2) var(--space-3);
	}
	.row {
		display: grid;
		grid-template-columns: 1fr 6rem 3rem;
		gap: var(--space-2);
	}
	.row span:nth-child(n + 2) {
		text-align: right;
	}
	.cols {
		color: var(--text-muted);
		font-size: var(--text-sm);
		padding: 0 calc(var(--space-3) + 1px) var(--space-1);
	}
	.rest {
		color: var(--text-muted);
	}
	.head {
		padding-bottom: var(--space-1);
	}
	.sport {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
	.bar {
		grid-column: 1 / -1;
		height: 3px;
		width: var(--share);
		background: var(--chart-load);
		border-radius: 2px;
		margin-bottom: var(--space-1);
		text-align: left;
	}
	.none {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
</style>
