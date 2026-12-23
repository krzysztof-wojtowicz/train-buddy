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
	import { formatDuration, isoDate, weekStart } from '#lib/locale.js';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import WeekActivityTile from '#lib/ui/WeekActivityTile.svelte';
	import WeekPicker from '#lib/ui/WeekPicker.svelte';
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

	const family = (key: string) => sports.find((s) => s.key === key)?.family ?? 'other';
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
		if (!w || w.date === date || date < today || w.date < today) return;
		try {
			await updateWorkout(
				w.id,
				{
					date,
					sport_key: w.sport_key,
					name: w.name,
					description: w.description,
					manual_duration_s: w.manual_duration_s,
					manual_load: w.manual_load
				},
				today
			);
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

<header class="bar">
	<h1>Planner</h1>
	<WeekPicker bind:value={() => week, go} current={thisWeek} count={5} after={8} limit={false} />
	<span class="push">
		{#if data}<span class="chip">{pushText}</span>{/if}
		<Button variant="primary" disabled={!configured || pushing} onclick={push}>Push</Button>
	</span>
	{#if data}
		<div class="summary" aria-label="Week summary">
			<span>
				Planned <Num value={formatDuration(data.planned.moving_time_s)} />, load
				<Num value={String(Math.round(data.planned.load))} />
			</span>
			<span>
				Done <Num value={formatDuration(data.done.moving_time_s)} />, load
				<Num value={String(Math.round(data.done.load))} />
			</span>
			{#if sunday}
				<span>
					End of week{sunday.projected ? ' (projected)' : ''}: Fitness
					<Num value={String(Math.round(sunday.ctl))} />, Fatigue
					<Num value={String(Math.round(sunday.atl))} />, Form
					<Num value={String(Math.round(sunday.tsb))} />
				</span>
			{/if}
		</div>
	{/if}
</header>

{#if failed}<Message kind="error">{failed}</Message>{/if}
{#if !configured}
	<p>Sync is not configured. See <a href={resolve('/settings')}>Settings</a>.</p>
{/if}
{#if pushError}<Message kind="error">{pushError}</Message>{/if}
{#if pushFailed.length}
	<Message kind="error">Not sent: {pushFailed.map((f) => f.name).join(', ')}</Message>
{/if}

{#if data}
	{#if empty && data.days.some((d) => d.date >= today)}
		<p>Nothing planned this week. Add a workout to a day.</p>
	{/if}

	<div class="grid">
		{#each data.days as d (d.date)}
			<section
				class="day"
				class:today={d.date === today}
				aria-label={dayLabel(d.date)}
				aria-current={d.date === today ? 'date' : undefined}
				ondragover={(e) => d.date >= today && e.preventDefault()}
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
					{#if w.activity}
						<WeekActivityTile
							activity={w.activity}
							family={family(w.activity.sport_key)}
							planned={w.name}
						/>
					{:else}
						<Card tag="article" compact dashed muted={w.status === 'skipped'}>
							<button
								class="open"
								draggable={w.date >= today}
								ondragstart={() => (dragId = w.id)}
								onclick={() => (form = { workout: w, date: w.date })}
							>
								<strong>
									<span class="icon" style:color="var(--sport-{family(w.sport_key)})">
										<SportIcon key={w.sport_key} size={16} />
									</span>
									{w.name}
								</strong>
								{#if w.duration_s || w.load != null}
									<span>
										{#if w.duration_s}<Num value={formatDuration(w.duration_s)} />{/if}
										{#if w.load != null}<Num value={String(w.load)} />{/if}
									</span>
								{/if}
								<span class="chip">{w.status}</span>
							</button>
						</Card>
					{/if}
				{/each}
				{#each d.unplanned as a (a.id)}
					<WeekActivityTile activity={a} family={family(a.sport_key)} />
				{/each}
				{#if d.date >= today}
					<Button
						variant="ghost"
						aria-label="Add workout"
						onclick={() => (form = { workout: null, date: d.date })}
					>
						+ Add
					</Button>
				{/if}
			</section>
		{/each}
	</div>
{/if}

{#if form}
	<WorkoutForm
		workout={form.workout}
		date={form.date}
		{sports}
		{today}
		onsaved={saved}
		oncancel={() => (form = undefined)}
	/>
{/if}

<style>
	.bar {
		position: sticky;
		top: 0;
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-2) 0;
		background: var(--bg);
	}
	h1 {
		margin: 0;
		font-size: var(--text-lg);
	}
	.push {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		flex-basis: 100%;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: var(--space-2);
	}
	.day {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		padding: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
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
		color: var(--muted);
	}
	.projected {
		font-style: italic;
	}
	.open {
		display: grid;
		width: 100%;
		text-align: left;
		gap: var(--space-1);
		background: none;
		border: 0;
		color: inherit;
		font: inherit;
		padding: 0;
		cursor: pointer;
	}
	.open[draggable='true'] {
		cursor: grab;
	}
	.open strong {
		display: flex;
		align-items: center;
		min-width: 0;
	}
	.icon {
		display: flex;
		flex: none;
		margin-right: var(--space-1);
	}
	.chip {
		font-size: var(--text-sm);
		color: var(--primary);
	}
	:global(.muted) .chip {
		color: var(--muted);
	}
	@media (min-width: 1100px) {
		.bar {
			position: static;
		}
		.grid {
			grid-template-columns: repeat(7, minmax(0, 1fr));
		}
	}
</style>
