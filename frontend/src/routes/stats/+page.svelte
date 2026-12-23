<script lang="ts">
	import { getStatsWeeks, getThresholds, type StatsWeek, type Thresholds } from '#lib/api.js';
	import { isoDate } from '#lib/locale.js';
	import { hasTraining, presetRange, PRESETS } from '#lib/stats.js';
	import Card from '#lib/ui/Card.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';

	const today = isoDate(new Date());
	let from = $state(presetRange(12, today).from);
	let to = $state(presetRange(12, today).to);
	let weeks = $state<StatsWeek[] | null>(null);
	let thresholds = $state<Thresholds | null>(null);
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
		weeks = thresholds = null;
		failed = false;
		const fail = () => g === gen && (failed = true);
		getStatsWeeks(f, t, today).then((w) => g === gen && (weeks = w), fail);
		getThresholds(f, t).then((v) => g === gen && (thresholds = v), fail);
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
	<div class="sections" aria-busy={weeks === null || thresholds === null}>
		{#if weeks === null}
			<div class="cards">
				{#each [0, 1, 2, 3] as i (i)}
					<Card compact><Skeleton w="40%" h="0.9rem" /><Skeleton h="4rem" /></Card>
				{/each}
			</div>
			<div class="pair">
				<Card><Skeleton h="10rem" /></Card>
				<Card><Skeleton h="10rem" /></Card>
			</div>
			<Card><Skeleton h="14rem" /></Card>
		{/if}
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
	.range {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.sections {
		display: grid;
		gap: var(--space-3);
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--space-2);
	}
	.pair {
		display: grid;
		gap: var(--space-3);
	}
	@media (min-width: 768px) {
		.pair {
			grid-template-columns: 1fr 1fr;
		}
	}
</style>
