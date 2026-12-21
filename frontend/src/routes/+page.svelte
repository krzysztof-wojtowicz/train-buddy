<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		getLoadDaily,
		getLoadWeeks,
		getRecovery,
		getStreams,
		getSyncStatus,
		listActivities,
		listSports,
		type ActivitySummary,
		type LoadDay,
		type LoadWeek,
		type Recovery,
		type Sport
	} from '#lib/api.js';
	import RecoveryCard from '#lib/Recovery.svelte';
	import LastActivity from '#lib/LastActivity.svelte';
	import MonthCalendar from '#lib/MonthCalendar.svelte';
	import FitnessChart from '#lib/FitnessChart.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import WeekPicker from '#lib/ui/WeekPicker.svelte';
	import { trackPath } from '#lib/streams.js';
	import {
		addDays,
		formatDistance,
		formatDuration,
		isoDate,
		mondayOf,
		sundayOf,
		weekLabel
	} from '#lib/locale.js';
	import {
		GROUPS,
		groupTotals,
		familyOf as familyOfKey,
		changeTone,
		formZone,
		weekAgo,
		weekChange
	} from '#lib/form.js';

	const RANGES = [
		{ label: '6 weeks', value: 42 },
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
	let track = $state('');
	let recovery = $state<Recovery>();
	let ready = $state(false);

	const dist = (m: number | null) => (m === null ? '–' : formatDistance(m));
	const today = $derived(days.at(-1));
	const familyOf = (key: string) => familyOfKey(key, sports);
	const tiles = $derived(
		today
			? (
					[
						['ctl', 'Fitness'],
						['atl', 'Fatigue'],
						['tsb', 'Form']
					] as const
				).map(([k, label]) => {
					const c = weekChange(days, k);
					return {
						label,
						tone: c === null ? '--muted' : changeTone(k, c, today.tsb, weekAgo(days)!.tsb),
						value: String(Math.round(today[k])),
						change: c === null ? null : c > 0 ? `+${c}` : String(c),
						zone: k === 'tsb' ? formZone(today.tsb) : null
					};
				})
			: []
	);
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
		try {
			if ((await getSyncStatus()).activity_count === 0) {
				empty = true;
				return;
			}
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
				listActivities(0, 1, null)
			]);
			getRecovery(isoDate(new Date()))
				.then((r) => (recovery = r))
				.catch(() => {}); // no card on failure
			if (last && sports.find((s) => s.key === last!.sport_key)?.has_gps) {
				getStreams(last.id)
					.then(({ channels: c }) => (track = trackPath(c.lat ?? [], c.lng ?? [], 96, 64)))
					.catch(() => {}); // no thumbnail on failure
			}
		} catch {
			failed = true;
		} finally {
			ready = true;
		}
	});
</script>

<header>
	<h1>Dashboard</h1>
	{#if ready && !empty && !failed}
		<Segmented
			label="Range"
			options={RANGES}
			bind:value={() => rangeDays, (n) => n !== null && void pick(n)}
		/>
	{/if}
</header>

{#if empty}
	<p>
		No activities yet. Connect intervals.icu and sync in <a href={resolve('/settings')}>
			Settings
		</a>.
	</p>
{:else if failed}
	<Message kind="error">Could not load the dashboard.</Message>
{:else if ready}
	{#if rangeFailed}<Message kind="error">Could not load this range.</Message>{/if}

	<div class="overview">
		{#if today}
			<dl class="tiles">
				{#each tiles as t (t.label)}
					<div>
						<dt>{t.label}</dt>
						<dd>
							<Num value={t.value} />
							{#if t.change !== null}
								<span class="change" style:color="var({t.tone})">
									<Num value={t.change} /> <small>vs 7d</small>
								</span>
							{/if}
						</dd>
						{#if t.zone}<div class="zone" style:color="var({t.zone.color})">{t.zone.name}</div>{/if}
					</div>
				{/each}
			</dl>
		{/if}
		<div class="card"><FitnessChart {days} /></div>
	</div>

	<div class="widgets">
		<div class="left">
			{#if recovery}<RecoveryCard {recovery} />{/if}
			{#if last}<LastActivity activity={last} family={familyOf(last.sport_key)} {track} />{/if}
			<section class="card week">
				<div class="row head">
					<strong>{weekLabel(week?.week_start ?? weekStart, current)}</strong>
					<span class="picker">
						<WeekPicker bind:value={() => weekStart, (m) => void pickWeek(m)} {current} />
					</span>
				</div>
				{#if weekFailed}<Message kind="error">Could not load this week</Message>{/if}
				{#if week}
					<div class="row totals">
						<span>Total</span>
						<span><Num value={formatDuration(week.moving_time_s)} /></span>
						<span><Num value={dist(week.distance_m)} /></span>
						<span><Num value={String(Math.round(week.load))} /></span>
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
								<i style:background="var({GROUPS[g.group].color})"></i>{GROUPS[g.group].label}
							</span>
							<span><Num value={formatDuration(g.moving_time_s)} /></span>
							<span><Num value={dist(g.distance_m)} /></span>
							<span><Num value={String(Math.round(g.load))} /></span>
						</div>
					{:else}
						<p class="none">No training</p>
					{/each}
				{/if}
			</section>
		</div>
		<div class="right"><MonthCalendar {sports} /></div>
	</div>
{/if}

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.overview {
		display: grid;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
		margin: 0;
	}
	.tiles > div,
	.card {
		min-width: 0;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: var(--space-2);
	}
	.tiles dt,
	.zone {
		font-size: var(--text-sm);
	}
	.tiles dt,
	.zone,
	.change small {
		color: var(--muted);
	}
	.change {
		font-size: var(--text-md);
	}
	.tiles dd {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-2);
		margin: 0;
		font-size: 2.25rem;
	}
	.widgets {
		display: grid;
		gap: var(--space-3);
	}
	.left {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	@media (min-width: 768px) {
		.overview {
			grid-template-columns: 11rem minmax(0, 1fr);
		}
		.tiles {
			grid-template-columns: 1fr;
		}
		.widgets {
			grid-template-columns: repeat(2, minmax(0, 1fr));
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
	.week {
		padding: var(--space-2) var(--space-3);
	}
	@media (min-width: 768px) {
		.week {
			flex: 1; /* as tall as the calendar, whatever the week holds */
		}
	}
	.name {
		display: flex;
		align-items: center;
	}
	.row {
		display: grid;
		grid-template-columns: 1fr 6rem 5rem 3rem;
		gap: var(--space-2);
	}
	.row span:nth-child(n + 2) {
		text-align: right;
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
	.none {
		margin: 0;
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
