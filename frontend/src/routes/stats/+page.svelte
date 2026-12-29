<script lang="ts">
	import ActivityHeatmap from '#lib/ActivityHeatmap.svelte';
	import { getStatsDays, getStatsWeeks, type StatsDay, type StatsWeek } from '#lib/api.js';
	import { addDays, isoDate } from '#lib/locale.js';
	import { dayBars, hasTraining, presetRange, PRESETS, weekBars } from '#lib/stats.js';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import SportSplit from '#lib/SportSplit.svelte';
	import WeeklyTable from '#lib/WeeklyTable.svelte';
	import WeeklyVolume from '#lib/WeeklyVolume.svelte';

	const today = isoDate(new Date());
	let from = $state(presetRange(7, today).from);
	let to = $state(presetRange(7, today).to);
	let weeks = $state<StatsWeek[] | null>(null);
	let days = $state<StatsDay[] | null>(null); // only for a range of at most 7 days
	let loading = $state(true);
	let failed = $state(false);
	let gen = 0; // a slower, older request never overwrites a newer range

	const preset = $derived(
		PRESETS.find((p) => {
			const r = presetRange(p.days, today);
			return r.from === from && r.to === to;
		})?.value ?? null
	);
	const short = $derived(to <= addDays(from, 6));
	const bars = $derived(weeks && (days ? dayBars(days) : weekBars(weeks)));
	const empty = $derived(weeks !== null && !hasTraining(weeks));

	$effect(() => {
		const [f, t, g] = [from, to, ++gen];
		// a reload keeps the current content until the new data arrives
		failed = false;
		loading = true;
		Promise.all([getStatsWeeks(f, t, today), short ? getStatsDays(f, t) : null]).then(
			([w, d]) => {
				if (g !== gen) return;
				[weeks, days, loading] = [w, d, false];
			},
			() => g === gen && (failed = true)
		);
	});
</script>

<header>
	<h1>Stats</h1>
	<div class="range">
		<Segmented
			label="Range"
			options={PRESETS}
			bind:value={
				() => preset,
				(k) => {
					const p = PRESETS.find((x) => x.value === k);
					if (p) ({ from, to } = presetRange(p.days, today));
				}
			}
		/>
		<DateRangePicker bind:from bind:to clearable={false} />
	</div>
</header>

<div class="heat">
	<ActivityHeatmap />
</div>

{#if failed}
	<Message kind="error">Could not load the stats.</Message>
{:else if empty}
	<p>No training in this range</p>
{:else}
	<div class="sections" aria-busy={loading}>
		<div class="pair">
			<SportSplit {weeks} />
			<WeeklyVolume {bars} daily={weeks ? days !== null : short} />
		</div>
		<WeeklyTable {weeks} />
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
	h1 {
		margin: 0;
	}
	header {
		margin-bottom: var(--space-4);
	}
	.heat {
		margin-bottom: var(--space-3);
	}
	.range {
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	/* on a phone the toggle and the dates each have a full row */
	@media (max-width: 767px) {
		.range,
		.range > :global(.track),
		.range > :global(.picker),
		.range > :global(.picker .trigger) {
			width: 100%;
		}
	}
	.sections {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.pair {
		display: grid;
		gap: var(--space-3);
	}
	@media (min-width: 768px) {
		.pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
