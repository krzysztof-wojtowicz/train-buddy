<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		getPlanWeek,
		getSyncStatus,
		listSports,
		pushWeek,
		updateWorkout,
		type PlanWeek,
		type PushResult,
		type Sport,
		type WeekWorkout
	} from '#lib/api.js';
	import { addDays, formatDuration, formatWeekRange, isoDate, weekStart } from '#lib/locale.js';
	import Button from '#lib/ui/Button.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import WorkoutForm from '#lib/WorkoutForm.svelte';

	const today = isoDate(new Date());
	const thisWeek = isoDate(weekStart(new Date()));

	let week = $state(thisWeek);
	let data = $state<PlanWeek>();
	let sports = $state<Sport[]>([]);
	let configured = $state(true);
	let failed = $state('');
	let form = $state<{ workout: WeekWorkout | null; date: string }>();
	let dragId: number | null = null;
	let pushing = $state(false);
	let pushError = $state('');
	let pushFailed = $state<PushResult['failed']>([]);

	// The URL is the source of truth, so reload and back/forward keep working.
	$effect(() => {
		const w = page.url.searchParams.get('week');
		week = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : thisWeek;
	});

	async function load() {
		const w = week;
		try {
			const d = await getPlanWeek(w, today);
			if (w === week) data = d;
			failed = '';
		} catch {
			failed = 'Could not load the week';
		}
	}
	$effect(() => {
		void week;
		pushFailed = [];
		pushError = '';
		void load();
	});

	$effect(() => {
		listSports().then(
			(s) => (sports = s),
			() => (failed = 'Could not load sports')
		);
		getSyncStatus().then(
			(s) => (configured = s.configured),
			() => {}
		);
	});

	function go(to: string) {
		week = to;
		void goto(resolve(`/planner?week=${to}`));
	}

	const sportName = (key: string) => sports.find((s) => s.key === key)?.name ?? key;
	const dayLabel = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			weekday: 'short',
			day: 'numeric',
			month: 'short'
		});

	async function drop(date: string) {
		const w = data?.days.flatMap((d) => d.workouts).find((x) => x.id === dragId);
		dragId = null;
		if (!w || w.date === date) return;
		try {
			await updateWorkout(w.id, {
				date,
				sport_key: w.sport_key,
				name: w.name,
				description: w.description,
				manual_duration_s: w.manual_duration_s,
				manual_load: w.manual_load
			});
			await load();
		} catch {
			failed = 'Could not move the workout';
		}
	}

	async function push() {
		pushing = true;
		pushError = '';
		try {
			pushFailed = (await pushWeek(week)).failed;
			await load();
		} catch (e) {
			pushError = e instanceof Error ? e.message : 'Push failed';
		} finally {
			pushing = false;
		}
	}

	function saved() {
		form = undefined;
		void load();
	}

	const pushText = $derived(
		!data
			? ''
			: data.push_state === 'pushed'
				? `Pushed${data.pushed_at ? ` ${new Date(data.pushed_at).toLocaleString()}` : ''}`
				: data.push_state === 'not_pushed'
					? 'Not pushed'
					: 'Nothing to push'
	);
	const empty = $derived(data?.days.every((d) => !d.workouts.length && !d.unplanned.length));
	const sunday = $derived(data?.days[6]);
</script>

<h1>Planner</h1>
<nav class="weeknav" aria-label="Week">
	<button onclick={() => go(addDays(week, -7))}>Previous week</button>
	<button onclick={() => go(thisWeek)}>This week</button>
	<button onclick={() => go(addDays(week, 7))}>Next week</button>
	<strong>{formatWeekRange(week)}</strong>
</nav>

{#if failed}<Message kind="error">{failed}</Message>{/if}

{#if data}
	<section class="summary" aria-label="Week summary">
		<p>
			Planned <Num value={formatDuration(data.planned.moving_time_s)} />, load
			<Num value={String(Math.round(data.planned.load))} />
		</p>
		<p>
			Done <Num value={formatDuration(data.done.moving_time_s)} />, load
			<Num value={String(Math.round(data.done.load))} />
		</p>
		{#if sunday}
			<p>
				End of week{sunday.projected ? ' (projected)' : ''}: Fitness
				<Num value={String(Math.round(sunday.ctl))} />, Fatigue
				<Num value={String(Math.round(sunday.atl))} />, Form
				<Num value={String(Math.round(sunday.tsb))} />
			</p>
		{/if}
		<p>{pushText}</p>
		<Button
			variant="primary"
			style="justify-self: start"
			disabled={!configured || pushing}
			onclick={push}
		>
			Push
		</Button>
		{#if !configured}
			<p>Sync is not configured. See <a href={resolve('/settings')}>Settings</a>.</p>
		{/if}
		{#if pushError}<Message kind="error">{pushError}</Message>{/if}
		{#if pushFailed.length}
			<Message kind="error">Not sent: {pushFailed.map((f) => f.name).join(', ')}</Message>
		{/if}
	</section>

	{#if empty}<p>Nothing planned this week. Add a workout to a day.</p>{/if}

	<div class="grid">
		{#each data.days as d (d.date)}
			<section
				class="day"
				class:today={d.date === today}
				aria-label={dayLabel(d.date)}
				aria-current={d.date === today ? 'date' : undefined}
				ondragover={(e) => e.preventDefault()}
				ondrop={(e) => {
					e.preventDefault();
					void drop(d.date);
				}}
			>
				<h2>
					{dayLabel(d.date)}
					<span class="tsb" class:projected={d.projected}>
						Form <Num value={String(Math.round(d.tsb))} />{d.projected ? ' (projected)' : ''}
					</span>
				</h2>
				{#each d.workouts as w (w.id)}
					<article class="card" class:skipped={w.status === 'skipped'}>
						<button
							class="open"
							draggable="true"
							ondragstart={() => (dragId = w.id)}
							onclick={() => (form = { workout: w, date: w.date })}
						>
							<strong>{w.name}</strong>
							<span>{sportName(w.sport_key)}</span>
							<span>
								<Num value={w.duration_s ? formatDuration(w.duration_s) : '-'} />, load
								<Num value={w.load == null ? '-' : String(w.load)} />
							</span>
							<span class="chip">{w.status}</span>
						</button>
						{#if w.activity}
							<a href={resolve('/activities/[id]', { id: w.activity.id })}>
								{w.activity.name}: <Num value={formatDuration(w.activity.moving_time_s)} />, load
								<Num value={String(Math.round(w.activity.load))} />
							</a>
						{/if}
					</article>
				{/each}
				{#each d.unplanned as a (a.id)}
					<a class="unplanned" href={resolve('/activities/[id]', { id: a.id })}>
						{a.name}: <Num value={formatDuration(a.moving_time_s)} />, load
						<Num value={String(Math.round(a.load))} /> (unplanned)
					</a>
				{/each}
				<Button variant="ghost" onclick={() => (form = { workout: null, date: d.date })}>
					Add workout
				</Button>
			</section>
		{/each}
	</div>
{/if}

{#if form}
	<WorkoutForm
		workout={form.workout}
		date={form.date}
		{sports}
		onsaved={saved}
		oncancel={() => (form = undefined)}
	/>
{/if}

<style>
	.weeknav {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: center;
	}
	.summary {
		display: grid;
		gap: var(--space-1);
		margin: var(--space-3) 0;
	}
	.summary p {
		margin: 0;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.day {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		padding: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		min-width: 0;
	}
	.day.today {
		border-color: var(--primary);
	}
	h2 {
		margin: 0;
		font-size: var(--text-md);
	}
	.tsb {
		display: block;
		font-size: var(--text-sm);
	}
	.projected,
	.skipped {
		color: var(--muted);
		font-style: italic;
	}
	.card {
		background: var(--surface);
		border-radius: var(--radius);
		padding: var(--space-2);
		display: grid;
		gap: var(--space-1);
	}
	.open {
		display: grid;
		text-align: left;
		gap: var(--space-1);
		background: none;
		border: 0;
		color: inherit;
		padding: 0;
		cursor: grab;
	}
	.chip {
		font-size: var(--text-sm);
		color: var(--primary);
	}
	.skipped .chip {
		color: var(--muted);
	}
	.unplanned {
		font-size: var(--text-sm);
		color: var(--muted);
	}
	@media (max-width: 767px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
