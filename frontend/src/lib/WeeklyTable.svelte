<script lang="ts">
	import { resolve } from '$app/paths';
	import type { StatsGroup, StatsWeek } from './api';
	import { fade } from 'svelte/transition';
	import { GROUPS } from './form';
	import { formatDistance } from './locale';
	import { ms } from './motion';
	import {
		compliancePct,
		complianceTone,
		dayMonth,
		heatPct,
		hm,
		hms,
		splitTotals,
		weekNumber
	} from './stats';
	import Card from './ui/Card.svelte';
	import FeelFace from './ui/FeelFace.svelte';
	import Num from './ui/Num.svelte';
	import OptionPicker from './ui/OptionPicker.svelte';
	import Segmented from './ui/Segmented.svelte';
	import Skeleton from './ui/Skeleton.svelte';
	import TweenNum from './ui/TweenNum.svelte';

	let { weeks }: { weeks: StatsWeek[] | null } = $props();

	let group = $state('all');
	let width = $state(0); // of the card; 0 until laid out
	const groups = $derived(weeks ? splitTotals(weeks).map((r) => r.group) : []);
	// All, All run, All ride, the other sports by time, Other last
	const rank = (g: string) => (g === 'all_run' ? 0 : g === 'all_ride' ? 1 : g === 'other' ? 3 : 2);
	const options = $derived([
		{ value: 'all', label: 'All' },
		...groups
			.map((g, i) => ({ g, i }))
			.sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i)
			.map(({ g }) => ({ value: g, label: GROUPS[g].label }))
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
	// only --zone-1..7 tokens exist, and all seven are always shown
	const zoneCount = 7;
	const zoneMax = $derived(
		Array.from({ length: zoneCount }, (_, i) =>
			Math.max(0, ...rows.map((r) => r.g.hr_zones_s[i] ?? 0))
		)
	);
	// Week, Units, Feel, Plan, Time, Share, Dist, Ascent, spacer before the zones, Z1-Z7 (h:mm:ss)
	const cols =
		'2.9rem 2.4rem minmax(3rem, 1fr) 2.9rem minmax(3.2rem, 1fr) minmax(3rem, 1fr) ' +
		'minmax(4.4rem, 1fr) minmax(3.8rem, 1fr) 0.75rem repeat(7, minmax(4.6rem, 1.4fr))';
	const share = (g: StatsGroup, w: StatsWeek) =>
		w.moving_time_s ? (100 * g.moving_time_s) / w.moving_time_s : null;
	const secs = (n: number) => hm(Math.round(n));
	const planText = (w: StatsWeek, pct: number | null) =>
		w.plan && pct !== null ? `${w.plan.done}/${w.plan.planned}` : '–';
</script>

<div bind:clientWidth={width}>
	<Card>
		<div class="head">
			<h2>Weekly table</h2>
			<!-- eight parts of a toggle would be taller than a table row on a phone -->
			{#if width && width < 700}
				<OptionPicker label="Group" {options} value={picked} onpick={(v: string) => (group = v)} />
			{:else}
				<Segmented label="Group" {options} bind:value={() => picked, (v) => v && (group = v)} />
			{/if}
		</div>
		{#if weeks === null}
			<Skeleton h="14rem" />
		{:else}
			<div class="table" style:--cols={cols}>
				<div class="row th">
					<span>Week</span><span class="opt num">Units</span>
					<span class="opt num">Feel</span><span class="opt num">Plan</span>
					<span class="num">Time</span><span class="opt num">Share</span>
					<span class="opt num">Dist</span><span class="opt num">Ascent</span>
					<span class="opt spacer"></span>
					{#each { length: zoneCount }, i}<span class="opt num zc">Z{i + 1}</span>{/each}
				</div>
				{#each rows as { w, g, pct } (w.week_start)}
					{@const zoneTotal = g.hr_zones_s.reduce((a, s) => a + s, 0)}
					<a
						class="row"
						in:fade={{ duration: ms() }}
						href="{resolve('/planner')}?week={w.week_start}"
					>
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
						<span class="num" data-col="time">
							<TweenNum value={g.moving_time_s} fmt={secs} />
						</span>
						<span class="opt num" data-col="share">
							<TweenNum value={share(g, w)} fmt={(n: number) => `${Math.round(n)}%`} />
						</span>
						<span class="opt num" data-col="dist">
							<TweenNum value={g.distance_m} fmt={formatDistance} />
						</span>
						<span class="opt num" data-col="ascent">
							<TweenNum value={g.ascent_m} fmt={(n: number) => `${Math.round(n)} m`} />
						</span>
						<span class="opt spacer"></span>
						{#each zoneMax as max, i (i)}
							{@const s = g.hr_zones_s[i] ?? 0}
							<span
								class="opt num zc heat"
								data-col="z{i + 1}"
								data-tint={s > 0 ? heatPct(s, max) : undefined}
								style:background={s > 0
									? `color-mix(in srgb, var(--zone-${i + 1}) ${heatPct(s, max)}%, transparent)`
									: undefined}
							>
								<TweenNum value={s} fmt={(n: number) => hms(Math.round(n))} />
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
</div>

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
	@media (hover: hover) {
		a.row:hover {
			background: var(--surface-2);
		}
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
		white-space: nowrap;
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
	.zc {
		text-align: center;
	}
	.heat {
		padding: 2px;
		border-radius: var(--radius-sm);
	}
	@media (prefers-reduced-motion: no-preference) {
		.heat {
			transition: background-color 300ms;
		}
		.zbar span {
			transition: width 300ms;
		}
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
