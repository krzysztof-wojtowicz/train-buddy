<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		getCheckIn,
		getLoadDaily,
		getLoadWeeks,
		getReadiness,
		getRecovery,
		getSyncStatus,
		listActivities,
		listPlanWeeks,
		listSports,
		type ActivitySummary,
		type LoadDay,
		type LoadWeek,
		type PlanWeek,
		type Readiness,
		type Recovery,
		type Sport
	} from '#lib/api.js';
	import RecoveryCard from '#lib/Recovery.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import LastActivity from '#lib/LastActivity.svelte';
	import MonthCalendar from '#lib/MonthCalendar.svelte';
	import FormWidget from '#lib/FormWidget.svelte';
	import GoalsCard from '#lib/GoalsCard.svelte';
	import NextWorkout from '#lib/NextWorkout.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import TileSkeleton from '#lib/ui/TileSkeleton.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import Totals from '#lib/ui/Totals.svelte';
	import WeekPicker from '#lib/ui/WeekPicker.svelte';
	import {
		addDays,
		formatDistance,
		formatDuration,
		isoDate,
		mondayOf,
		sundayOf,
		weekLabel
	} from '#lib/locale.js';
	import { GROUPS, groupTotals, familyOf as familyOfKey } from '#lib/form.js';

	const RANGES = [
		{ label: '4 weeks', value: 28 },
		{ label: '3 months', value: 91 },
		{ label: '1 year', value: 365 }
	];

	let rangeDays = $state(91);
	let empty = $state(false);
	let failed = $state(false);
	let rangeFailed = $state(false);
	let latest = 0;
	let days = $state<LoadDay[]>([]);
	const current = mondayOf(new Date());
	let weekStart = $state(addDays(current, -7));
	let weekFailed = $state(false);
	let latestWeek = 0;
	let week = $state<LoadWeek>();
	let sports = $state<Sport[]>([]);
	let last = $state<ActivitySummary>();
	let recovery = $state<Recovery>();
	let readiness = $state<Readiness | null>(); // undefined while loading, null on failure
	let ready = $state(false);
	let recoveryPending = $state(true);
	let checkInOpen = $state(false);

	const dist = (m: number | null) => (m === null ? '–' : formatDistance(m));
	const todayIso = isoDate(new Date());
	let plan = $state<PlanWeek[] | null>(); // undefined while loading, null on failure
	const planDays = $derived((plan ?? []).flatMap((w) => w.days));
	const projection = $derived(
		planDays.filter((d) => d.date > (days.at(-1)?.date ?? todayIso)).slice(0, 14)
	);
	const next = $derived(
		planDays
			.filter((d) => d.date >= todayIso)
			.flatMap((d) => d.workouts)
			.find((w) => w.status === 'planned') ?? null
	);
	const familyOf = (key: string) => familyOfKey(key, sports);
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

	async function pickWeek(monday: string) {
		const before = weekStart;
		weekStart = monday;
		const mine = ++latestWeek;
		try {
			const [w] = await getLoadWeeks(sundayOf(monday), 1);
			if (mine !== latestWeek) return; // drop stale responses
			week = w;
			weekFailed = false;
		} catch {
			if (mine === latestWeek) {
				weekFailed = true;
				weekStart = week?.week_start ?? before; // never a week that did not render
			}
		}
	}

	onMount(async () => {
		getCheckIn(todayIso)
			.then((c) => (checkInOpen = c.updated_at === null))
			.catch(() => {}); // no mark on failure
		try {
			if ((await getSyncStatus()).activity_count === 0) {
				empty = true;
				return;
			}
			getRecovery(isoDate(new Date()))
				.then((r) => (recovery = r))
				.catch(() => {}) // no card on failure
				.finally(() => (recoveryPending = false));
			getReadiness(todayIso)
				.then((r) => (readiness = r))
				.catch(() => (readiness = null));
			listPlanWeeks(current, 3, todayIso)
				.then((w) => (plan = w))
				.catch(() => (plan = null)); // no projection, no next workout
			[
				,
				,
				sports,
				{
					items: [last]
				}
			] = await Promise.all([
				loadDaily(rangeDays),
				pickWeek(weekStart),
				listSports(),
				listActivities(0, 1)
			]);
		} catch {
			failed = true;
		} finally {
			ready = true;
		}
	});
</script>

<header>
	<h1>Dashboard</h1>
	<div class="actions">
		{#if !empty && !failed}
			<Segmented
				label="Range"
				disabled={!ready && !days.length}
				options={RANGES}
				bind:value={() => rangeDays, (n) => n !== null && void pick(n)}
			/>
		{/if}
		<Button href={resolve('/today')} aria-label={checkInOpen ? 'Today, check-in open' : undefined}>
			Today{#if checkInOpen}<span class="dot" aria-hidden="true"></span>{/if}
		</Button>
	</div>
</header>

{#if empty}
	<p>
		No activities yet. Connect intervals.icu and sync in <a href={resolve('/settings')}>
			Settings
		</a>.
	</p>
{:else if failed}
	<Message kind="error">Could not load the dashboard.</Message>
{:else}
	{#if rangeFailed}<Message kind="error">Could not load this range.</Message>{/if}

	<div class="widgets">
		<div class="a-form"><FormWidget {days} {projection} {ready} /></div>
		<div class="a-rest">
			{#if recovery || recoveryPending}
				<RecoveryCard recovery={recovery ?? null} {readiness} />
			{/if}
			<div class="pair">
				{#if last}
					<LastActivity activity={last} family={familyOf(last.sport_key)} />
				{:else if !ready}
					<TileSkeleton label />
				{/if}
				{#if plan}
					<NextWorkout workout={next} {sports} />
				{:else if plan === undefined}
					<TileSkeleton label track={false} />
				{/if}
			</div>
			<Card class="dash-week">
				<div class="row head">
					<strong>{weekLabel(week?.week_start ?? weekStart, current)}</strong>
					<span class="picker">
						<WeekPicker bind:value={() => weekStart, (m) => void pickWeek(m)} {current} />
					</span>
				</div>
				{#if weekFailed}<Message kind="error">Could not load this week</Message>{/if}
				{#if !week && !weekFailed}
					<div class="skeletons" aria-busy="true">
						{#each [0, 1, 2] as i (i)}<Skeleton h="1.25rem" />{/each}
					</div>
				{:else if week}
					<div class="row totals">
						<span>Total</span>
						<Totals
							aligned
							time={formatDuration(week.moving_time_s)}
							distance={dist(week.distance_m)}
							load={String(Math.round(week.load))}
						/>
					</div>
					{@const groups = groupTotals(week, sports)}
					<div class="stack" aria-hidden="true">
						{#each groups.filter((g) => g.pct > 0) as g (g.group)}
							<span style:width="{g.pct}%" style:background="var({GROUPS[g.group].color})"></span>
						{/each}
					</div>
					{#each groups as g (g.group)}
						<div class="row sport">
							<span class="name">
								<i style:background="var({GROUPS[g.group].color})"></i>
								<span title={GROUPS[g.group].label}>{GROUPS[g.group].label}</span>
							</span>
							<Totals
								aligned
								time={formatDuration(g.moving_time_s)}
								distance={dist(g.distance_m)}
								load={String(Math.round(g.load))}
							/>
						</div>
					{:else}
						<p class="none">No training</p>
					{/each}
				{/if}
			</Card>
		</div>
		<div class="a-cal"><MonthCalendar {sports} /></div>
		<div class="a-goals"><GoalsCard /></div>
	</div>
{/if}

<style>
	/* the two cards of a pair are equally tall: their labels line up at the top */
	.pair :global(a.card.activity-tile) {
		justify-content: flex-start;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
	}
	header h1 {
		margin: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.actions :global(.btn) {
		position: relative;
	}
	/* on a phone: title and Today in one row, the toggle across the page below */
	@media (max-width: 767px) {
		.actions {
			display: contents;
		}
		.actions :global(.track) {
			order: 1;
			width: 100%;
		}
	}
	/* out of flow: the mark arrives late and must not move the header */
	.dot {
		position: absolute;
		top: 3px;
		right: 3px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--warning);
	}
	.widgets,
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.a-form,
	.a-cal,
	.a-goals {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
	}
	.a-rest {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	@media (min-width: 768px) {
		.pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.widgets {
			grid-template-columns: minmax(0, 2fr) minmax(17rem, 1fr);
			grid-template-areas:
				'form cal'
				'rest goals';
		}
		.a-form {
			grid-area: form;
		}
		.a-cal {
			grid-area: cal;
		}
		.a-rest {
			grid-area: rest;
			align-self: start;
		}
		/* the card is out of flow, so the left column alone sets the height */
		.a-goals {
			grid-area: goals;
			position: relative;
			min-height: 18rem;
		}
		.a-goals :global(.goals-card) {
			position: absolute;
			inset: 0;
		}
	}
	i {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: var(--space-1);
	}
	.stack {
		display: flex;
		height: 8px;
		border-radius: var(--radius-sm);
		overflow: hidden;
		margin-bottom: var(--space-1);
	}
	.name {
		display: flex;
		align-items: center;
		min-width: 0;
	}
	.name span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.row {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-2);
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding-bottom: var(--space-1);
	}
	.totals {
		padding-bottom: var(--space-1);
	}
	.sport {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.skeletons {
		display: grid;
		gap: var(--space-2);
	}
	.none {
		margin: 0;
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
