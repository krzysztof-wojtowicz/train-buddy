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
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import MetricCard from '#lib/MetricCard.svelte';
	import { METRICS } from '#lib/metrics.js';
	import { formatDuration, formatWeekRange, isoDate } from '#lib/locale.js';
	import {
		FAMILIES,
		FAMILY_NAMES,
		familyLoads,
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
	let weeks = $state<LoadWeek[]>([]);
	let sports = $state<Sport[]>([]);
	let ready = $state(false);

	const sportName = (key: string) => sports.find((s) => s.key === key)?.name ?? key;
	const today = $derived(days.at(-1));
	const familyOf = (key: string) => familyOfKey(key, sports);
	const legend = $derived(
		FAMILIES.filter((f) => weeks.some((w) => w.sports.some((s) => familyOf(s.sport_key) === f)))
	);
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
						<dd><Num value={t.value} /></dd>
						{#if t.change !== null}
							<div class="change" style:color="var({t.tone})"><Num value={t.change} /></div>
						{/if}
						{#if t.zone}<div class="zone" style:color="var({t.zone.color})">{t.zone.name}</div>{/if}
					</div>
				{/each}
			</dl>
		{/if}
		<div class="card"><FitnessChart {days} /></div>
	</div>

	<div class="wellness">
		{#each METRICS as m (m.label)}
			<MetricCard {days} metric={m} />
		{/each}
	</div>

	<h2>Weeks</h2>
	<p class="legend">
		{#each legend as f (f)}
			<span><i style:background="var(--sport-{f})"></i>{FAMILY_NAMES[f]}</span>
		{/each}
	</p>
	<div class="row cols"><span></span><span>Time</span><span>Load</span></div>
	<ul class="weeks">
		{#each weeks as w (w.week_start)}
			<li class:rest={w.sports.length === 0}>
				<div class="row head">
					<strong>{formatWeekRange(w.week_start)}</strong>
					<span><Num value={formatDuration(w.moving_time_s)} /></span>
					<span><Num value={String(Math.round(w.load))} /></span>
				</div>
				<div class="stack" aria-hidden="true">
					{#each familyLoads(w, sports) as f (f.family)}
						<span style:width="{f.pct}%" style:background="var(--sport-{f.family})"></span>
					{/each}
				</div>
				{#each w.sports as s (s.sport_key)}
					<div class="row sport">
						<span>
							<i style:background="var(--sport-{familyOf(s.sport_key)})"></i>{sportName(
								s.sport_key
							)}
						</span>
						<span><Num value={formatDuration(s.moving_time_s)} /></span>
						<span><Num value={String(Math.round(s.load))} /></span>
					</div>
				{:else}
					<p class="none">No training</p>
				{/each}
			</li>
		{/each}
	</ul>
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
		grid-template-columns: repeat(3, 1fr);
		gap: var(--space-2);
		margin: 0;
	}
	.tiles > div,
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: var(--space-2);
	}
	.tiles dt,
	.change,
	.zone {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.tiles dd {
		margin: 0;
		font-size: var(--text-lg);
	}
	.wellness {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
	}
	@media (min-width: 768px) {
		.overview {
			grid-template-columns: 9rem 1fr;
		}
		.tiles {
			grid-template-columns: 1fr;
		}
		.wellness {
			grid-template-columns: repeat(3, 1fr);
		}
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin: 0 0 var(--space-2);
		font-size: var(--text-sm);
		color: var(--muted);
	}
	i {
		display: inline-block;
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
		color: var(--muted);
		font-size: var(--text-sm);
		padding: 0 calc(var(--space-3) + 1px) var(--space-1);
	}
	.rest {
		color: var(--muted);
	}
	.head {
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
