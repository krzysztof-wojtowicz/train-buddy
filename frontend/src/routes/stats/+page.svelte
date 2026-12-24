<script lang="ts">
	import { getStatsWeeks, getThresholds, type StatsWeek, type Thresholds } from '#lib/api.js';
	import { isoDate } from '#lib/locale.js';
	import { hasTraining, presetRange, PRESETS } from '#lib/stats.js';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import SportSplit from '#lib/SportSplit.svelte';
	import ThresholdCards from '#lib/ThresholdCards.svelte';
	import WeeklyTable from '#lib/WeeklyTable.svelte';
	import WeeklyVolume from '#lib/WeeklyVolume.svelte';

	const today = isoDate(new Date());
	let from = $state(presetRange(12, today).from);
	let to = $state(presetRange(12, today).to);
	let weeks = $state<StatsWeek[] | null>(null);
	let thresholds = $state<Thresholds | null>(null);
	let shown = $state(presetRange(12, today)); // the range `thresholds` was loaded for, so old values never sit on new dates
	let loading = $state(true);
	let failed = $state(false);
	let gen = 0; // a slower, older request never overwrites a newer range

	const preset = $derived(
		PRESETS.find((p) => {
			const r = presetRange(p.weeks, today);
			return r.from === from && r.to === to;
		})?.value ?? null
	);
	const empty = $derived(weeks !== null && !hasTraining(weeks));

	$effect(() => {
		const [f, t, g] = [from, to, ++gen];
		// a reload keeps the current content until the new data arrives
		failed = false;
		loading = true;
		Promise.all([getStatsWeeks(f, t, today), getThresholds(f, t)]).then(
			([w, v]) => {
				if (g !== gen) return;
				[weeks, thresholds, shown, loading] = [w, v, { from: f, to: t }, false];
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
					if (p) ({ from, to } = presetRange(p.weeks, today));
				}
			}
		/>
		<DateRangePicker bind:from bind:to clearable={false} />
	</div>
</header>

{#if failed}
	<Message kind="error">Could not load the stats.</Message>
{:else if empty}
	<p>No training in this range</p>
{:else}
	<div class="sections" aria-busy={loading}>
		<ThresholdCards {thresholds} from={shown.from} to={shown.to} />
		<div class="pair">
			<SportSplit {weeks} />
			<WeeklyVolume {weeks} />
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
	.range {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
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
