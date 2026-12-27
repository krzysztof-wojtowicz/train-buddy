<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		getReadiness,
		getWeather,
		listPlanWeeks,
		listSports,
		type PlanWeek,
		type Readiness,
		type Sport,
		type Weather,
		type WeekWorkout
	} from '#lib/api.js';
	import CheckInCard from '#lib/CheckInCard.svelte';
	import { familyOf, READINESS_TONES } from '#lib/form.js';
	import { formatLocalDate, mondayOf } from '#lib/locale.js';
	import ActivityMeta from '#lib/ui/ActivityMeta.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { weatherIcon } from '#lib/weather.js';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import SportTile from '#lib/ui/SportTile.svelte';
	import TileSkeleton from '#lib/ui/TileSkeleton.svelte';

	// `returns` counts returns to the window: each one reloads (the check-in form does its own).
	let { today, returns }: { today: string; returns: number } = $props();

	const PARTS = [
		['hrv', 'HRV'],
		['sleep', 'Sleep'],
		['load', 'Load'],
		['rhr', 'Resting HR'],
		['check_in', 'Check-in']
	] as const;
	const STATUS = { planned: 'Planned', done: 'Done', modified: 'Modified', skipped: 'Skipped' };

	// Each part: undefined while loading, null when it failed (weather: null also without a place).
	let readiness = $state<Readiness | null>();
	let plan = $state<PlanWeek[] | null>();
	let sports = $state<Sport[]>([]);
	let weather = $state<Weather | null>();
	let weatherFailed = $state(false);
	let asked = 0;

	const days = $derived((plan ?? []).flatMap((w) => w.days));
	const workouts = $derived(days.find((d) => d.date === today)?.workouts ?? []);
	// shortcut: the next workout is looked up 3 weeks ahead, as on the Dashboard
	const next = $derived(
		days
			.filter((d) => d.date > today)
			.flatMap((d) => d.workouts)
			.find((w) => w.status === 'planned')
	);
	const round = (v: number | null) => (v === null ? '–' : String(Math.round(v)));

	function loadReadiness() {
		const mine = ++asked;
		getReadiness(today).then(
			(r) => mine === asked && (readiness = r),
			() => mine === asked && (readiness = null)
		);
	}

	$effect(() => {
		void returns;
		loadReadiness();
		listSports().then(
			(s) => (sports = s),
			() => {} // tiles fall back to the neutral colour
		);
		listPlanWeeks(mondayOf(new Date(`${today}T00:00`)), 3, today).then(
			(w) => (plan = w),
			() => (plan = null)
		);
		getWeather().then(
			(w) => ((weather = w), (weatherFailed = false)),
			() => (weatherFailed = true)
		);
	});
</script>

{#snippet tile(w: WeekWorkout, date: string, label?: string)}
	<SportTile
		href={resolve(`/planner?week=${mondayOf(new Date(`${today}T00:00`))}`)}
		{label}
		name={w.name}
		sportKey={w.sport_key}
		family={familyOf(w.sport_key, sports)}
		{date}
		profile={w.estimate?.segments ?? []}
	>
		<ActivityMeta time={w.duration_s || null} load={w.load || null} minutes />
	</SportTile>
{/snippet}

<div class="today">
	<header>
		<h1>Today</h1>
		<p class="muted">{formatLocalDate(today, 0)}</p>
	</header>

	<Card aria-busy={readiness === undefined}>
		<h2>Readiness</h2>
		{#if readiness === undefined}
			<Skeleton w="5rem" h="2.625rem" />
		{:else if readiness === null}
			<Message kind="error">Readiness unavailable</Message>
		{:else}
			<div class="score">
				<span class="figure">
					{#if readiness.score !== null}<Num value={String(readiness.score)} />{:else}–{/if}
				</span>
				{#if readiness.level}
					<span style:color="var({READINESS_TONES[readiness.level]})">{readiness.level}</span>
				{/if}
				{#if readiness.score !== null && readiness.provisional}
					<span class="muted">Provisional</span>
				{/if}
			</div>
			<dl>
				{#each PARTS as [key, label] (key)}
					<div>
						<dt>{label}</dt>
						<dd><Num value={round(readiness.parts[key])} /></dd>
					</div>
				{/each}
			</dl>
		{/if}
	</Card>

	<section aria-label="Training">
		{#if plan === undefined}
			<TileSkeleton />
		{:else if plan === null}
			<Message kind="error">Training unavailable</Message>
		{:else}
			{#each workouts as w (w.id)}
				{@render tile(w, STATUS[w.status])}
			{:else}
				<p class="muted">Nothing planned</p>
				{#if next}{@render tile(next, formatLocalDate(next.date, 0), 'Next workout')}{/if}
			{/each}
		{/if}
	</section>

	<CheckInCard date={today} onsaved={loadReadiness} />

	<Card aria-busy={weather === undefined && !weatherFailed}>
		<h2>Weather</h2>
		{#if weatherFailed}
			<Message kind="error">Weather unavailable</Message>
		{:else if weather === undefined}
			<Skeleton w="12rem" />
		{:else if weather === null}
			<p>No town chosen. <a href={resolve('/settings')}>Choose one in Settings</a></p>
		{:else}
			<p class="place">
				<strong>{weather.place}</strong>
				{#if weather.condition}
					{@const icon = weatherIcon(weather.condition)}
					<span class="condition">
						{#if icon}<Icon name={icon} size={20} />{/if}{weather.condition}
					</span>
				{/if}
			</p>
			<dl>
				<div>
					<dt>Temperature</dt>
					<dd>
						<Num value={`${round(weather.temp_min)}° to ${round(weather.temp_max)}°`} />
					</dd>
				</div>
				<div>
					<dt>Chance of rain</dt>
					<dd><Num value={`${round(weather.rain_pct)}%`} /></dd>
				</div>
				<div>
					<dt>Wind up to</dt>
					<dd><Num value={`${round(weather.wind_kmh)} km/h`} /></dd>
				</div>
			</dl>
		{/if}
	</Card>
</div>

<style>
	.today {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		max-width: 36rem;
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	h1,
	p {
		margin: 0;
	}
	h2 {
		margin: 0 0 var(--space-2);
		color: var(--muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}
	.place,
	.condition {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
	}
	.place {
		column-gap: var(--space-2);
	}
	.score {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	.figure {
		font-size: var(--text-xl);
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		margin: 0;
	}
	dd {
		margin: 0;
	}
	dt,
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
