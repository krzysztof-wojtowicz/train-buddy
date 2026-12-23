<script lang="ts">
	import { resolve } from '$app/paths';
	import type { StatsGroup, StatsWeek } from './api';
	import { GROUPS } from './form';
	import { formatDistance } from './locale';
	import {
		compliancePct,
		complianceTone,
		dayMonth,
		heatPct,
		hm,
		splitTotals,
		weekNumber
	} from './stats';
	import Card from './ui/Card.svelte';
	import FeelFace from './ui/FeelFace.svelte';
	import Num from './ui/Num.svelte';
	import Segmented from './ui/Segmented.svelte';
	import Skeleton from './ui/Skeleton.svelte';

	let { weeks }: { weeks: StatsWeek[] | null } = $props();

	let group = $state('all');
	const groups = $derived(weeks ? splitTotals(weeks).map((r) => r.group) : []);
	const options = $derived([
		{ value: 'all', label: 'All' },
		...groups.map((g) => ({ value: g, label: GROUPS[g].label }))
	]);
	// a group that left the range falls back to All
	const picked = $derived(groups.includes(group) ? group : 'all');

	const empty = (g: string): StatsGroup => ({
		group: g,
		moving_time_s: 0,
		sessions: 0,
		distance_m: null,
		ascent_m: null,
		load: 0,
		hr_zones_s: []
	});
	/** The shown group of a week; All sums the zone times of every group. */
	const pick = (w: StatsWeek): StatsGroup => {
		if (picked !== 'all') return w.groups.find((g) => g.group === picked) ?? empty(picked);
		const zones: number[] = [];
		for (const g of w.groups) g.hr_zones_s.forEach((s, i) => (zones[i] = (zones[i] ?? 0) + s));
		return {
			...empty('all'),
			moving_time_s: w.moving_time_s,
			distance_m: w.distance_m,
			ascent_m: w.ascent_m,
			hr_zones_s: zones
		};
	};
	const rows = $derived((weeks ?? []).map((w) => ({ w, g: pick(w), pct: compliancePct(w) })));
	// only --zone-1..7 tokens exist
	const zoneCount = $derived(Math.min(Math.max(0, ...rows.map((r) => r.g.hr_zones_s.length)), 7));
	const zoneMax = $derived(
		Array.from({ length: zoneCount }, (_, i) =>
			Math.max(...rows.map((r) => r.g.hr_zones_s[i] ?? 0))
		)
	);
	const cols = $derived(`5rem repeat(${8 + zoneCount}, minmax(2.6rem, 1fr))`);
	const share = (g: StatsGroup, w: StatsWeek) =>
		w.moving_time_s ? `${Math.round((100 * g.moving_time_s) / w.moving_time_s)}%` : '–';
	const planText = (w: StatsWeek, pct: number | null) =>
		w.plan && pct !== null ? `${w.plan.done}/${w.plan.planned} · ${pct}%` : '–';
</script>

<Card>
	<div class="head">
		<h2>Weekly table</h2>
		<Segmented label="Group" {options} bind:value={() => picked, (v) => v && (group = v)} />
	</div>
	{#if weeks === null}
		<Skeleton h="14rem" />
	{:else}
		<div class="table" style:--cols={cols}>
			<div class="row th">
				<span>Week</span><span class="num">Time</span><span class="opt num">Sessions</span>
				<span class="opt num">Feel</span><span class="opt num">Plan</span>
				<span class="opt num">{picked === 'all' ? 'Total' : GROUPS[picked].label}</span>
				<span class="opt num">Share</span><span class="opt num">Dist</span>
				<span class="opt num">Ascent</span>
				{#each { length: zoneCount }, i}<span class="opt num">Z{i + 1}</span>{/each}
			</div>
			{#each rows as { w, g, pct } (w.week_start)}
				{@const zoneTotal = g.hr_zones_s.reduce((a, s) => a + s, 0)}
				<a class="row" href="{resolve('/planner')}?week={w.week_start}">
					<span class="week">
						<b><Num value={weekNumber(w.week_start)} /></b>
						<small>{dayMonth(w.week_start)}</small>
						<small class="sub">
							{#if w.feel !== null}<Num value={w.feel.toFixed(1)} />{/if}
							<span style:color={pct !== null ? `var(${complianceTone(pct)})` : undefined}>
								<Num value={planText(w, pct)} />
							</span>
						</small>
					</span>
					<span class="num" data-col="time"><Num value={hm(w.moving_time_s)} /></span>
					<span class="opt num" data-col="sessions"><Num value={String(w.sessions)} /></span>
					<span class="opt num feel" data-col="feel">
						{#if w.feel !== null}
							<FeelFace value={Math.round(w.feel)} size={16} /><Num value={w.feel.toFixed(1)} />
						{:else}–{/if}
					</span>
					<span
						class="opt num"
						data-col="plan"
						style:color={pct !== null ? `var(${complianceTone(pct)})` : undefined}
					>
						<Num value={planText(w, pct)} />
					</span>
					<span class="opt num" data-col="gtime"><Num value={hm(g.moving_time_s)} /></span>
					<span class="opt num" data-col="share"><Num value={share(g, w)} /></span>
					<span class="opt num" data-col="dist">
						<Num value={g.distance_m === null ? '–' : formatDistance(g.distance_m)} />
					</span>
					<span class="opt num" data-col="ascent">
						<Num value={g.ascent_m === null ? '–' : `${Math.round(g.ascent_m)} m`} />
					</span>
					{#each zoneMax as max, i (i)}
						{@const s = g.hr_zones_s[i] ?? 0}
						<span
							class="opt num heat"
							data-col="z{i + 1}"
							data-tint={s > 0 ? heatPct(s, max) : undefined}
							style:background={s > 0
								? `color-mix(in srgb, var(--zone-${i + 1}) ${heatPct(s, max)}%, transparent)`
								: undefined}
						>
							<Num value={hm(s)} />
						</span>
					{/each}
					<span class="zbar" aria-hidden="true">
						{#each zoneTotal ? g.hr_zones_s : [] as s, i (i)}
							<span style:width="{(100 * s) / zoneTotal}%" style:background="var(--zone-{i + 1})"
							></span>
						{/each}
					</span>
				</a>
			{/each}
		</div>
	{/if}
</Card>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	h2 {
		margin: 0;
	}
	.table {
		overflow-x: auto; /* a narrow desktop scrolls the table, not the page */
	}
	.row {
		display: grid;
		grid-template-columns: var(--cols);
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1);
		color: inherit;
		text-decoration: none;
		font-size: var(--text-sm);
		border-bottom: 1px solid var(--border);
	}
	a.row:hover {
		background: var(--surface-2);
	}
	.th {
		color: var(--muted);
		border-bottom-color: var(--border);
	}
	.th {
		align-items: end;
	}
	.num {
		text-align: right;
	}
	.week {
		display: grid;
	}
	small {
		color: var(--muted);
	}
	.sub,
	.zbar {
		display: none;
	}
	.feel {
		display: inline-flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-1);
	}
	.heat {
		padding: 2px var(--space-1);
		border-radius: var(--radius-sm);
	}
	/* a phone shows week, time and the zone share bar only */
	@media (max-width: 767px) {
		.row {
			grid-template-columns: 5rem 3rem 1fr;
		}
		.opt {
			display: none;
		}
		.sub {
			display: flex;
			gap: var(--space-1);
		}
		.zbar {
			display: flex;
			height: 8px;
			border-radius: var(--radius-sm);
			overflow: hidden;
		}
	}
</style>
