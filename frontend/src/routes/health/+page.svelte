<script lang="ts">
	import {
		getCheckIns,
		getRecovery,
		getWellnessSeries,
		type CheckIn,
		type Recovery,
		type WellnessDay
	} from '#lib/api.js';
	import CheckInChart from '#lib/CheckInChart.svelte';
	import { hrvStatus, rhrTone, sleepTone } from '#lib/form.js';
	import { addDays, formatDuration, isoDate } from '#lib/locale.js';
	import { presetRange } from '#lib/stats.js';
	import { HEALTH_METRICS, num, rolling7 } from '#lib/metrics.js';
	import PerformanceCard from '#lib/PerformanceCard.svelte';
	import Card from '#lib/ui/Card.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import TweenNum from '#lib/ui/TweenNum.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import Vo2maxHistory from '#lib/Vo2maxHistory.svelte';
	import SleepChart from '#lib/SleepChart.svelte';
	import WellnessChart from '#lib/WellnessChart.svelte';

	const PRESETS = [
		{ value: 7, label: '7 days' },
		{ value: 90, label: '90 days' },
		{ value: 365, label: '1 year' }
	];
	const QUALITY: Record<number, string> = { 1: 'Great', 2: 'Good', 3: 'Average', 4: 'Poor' };
	const int = (n: number) => String(Math.round(n));
	const today = isoDate(new Date());

	let from = $state(presetRange(7, today).from);
	let to = $state(today);
	let series = $state<WellnessDay[] | null>(null);
	let recovery = $state<Recovery | null>(null);
	// with its own range: the old answers stay on their days while a new range loads
	let checkIns = $state<{ from: string; to: string; list: CheckIn[] } | null>(null);
	let noteDay = $state<number | null>(null); // the day under the cursor of the check-in chart
	let failed = $state(false);
	let loading = $state(true);
	let gen = 0; // a slower, older request never overwrites a newer range

	const preset = $derived(
		PRESETS.find((p) => {
			const r = presetRange(p.value, today);
			return r.from === from && r.to === to;
		})?.value ?? null
	);
	const ready = $derived(series !== null && recovery !== null && checkIns !== null);

	$effect(() => {
		const [f, t, g] = [from, to, ++gen];
		// A reload keeps the old content; only the first load shows placeholders (design D11).
		loading = true;
		failed = false;
		const fail = () => g === gen && (failed = true);
		const done = () => g === gen && (loading = false);
		Promise.all([getWellnessSeries(f, t), getRecovery(t), getCheckIns(f, t)]).then(([s, r, c]) => {
			if (g !== gen) return;
			[series, recovery] = [s, r];
			checkIns = { from: f, to: t, list: c };
			noteDay = null;
			done();
		}, fail);
	});

	// Latest value and mean over the 7 calendar days up to the newest stored day.
	const recent = (pick: (d: WellnessDay) => number | null) => {
		const last = series?.at(-1)?.date;
		const v = (series ?? [])
			.filter((d) => last !== undefined && d.date >= addDays(last, -6))
			.map(pick)
			.filter((x) => x !== null);
		return v.length ? { latest: v.at(-1)!, avg: v.reduce((a, b) => a + b, 0) / v.length } : null;
	};
	const hrv = $derived(
		recovery?.hrv_7d == null ? null : hrvStatus(recovery.hrv_7d, recovery.hrv_range)
	);
	const diff = $derived(
		recovery?.rhr_7d == null || recovery.rhr_mean_60d === null
			? null
			: Math.round(recovery.rhr_7d - recovery.rhr_mean_60d) || 0
	);
	const quality = $derived(
		QUALITY[series?.find((d) => d.date === recovery?.sleep?.date)?.sleep_quality ?? 0]
	);
	const steps = $derived(recent((d) => d.steps));
	const floors = $derived(recent((d) => d.floors));

	const dates = $derived((series ?? []).map((d) => d.date));
	const checkInDays = $derived.by(() => {
		const days: string[] = [];
		if (checkIns) for (let d = checkIns.from; d <= checkIns.to; d = addDays(d, 1)) days.push(d);
		return days;
	});
	const checkInRows = $derived.by(() => {
		const byDate = new Map(checkIns?.list.map((c) => [c.date, c]));
		return checkInDays.map((d) => byDate.get(d));
	});
	const drinks = $derived((checkIns?.list ?? []).flatMap((c) => c.alcohol ?? []));
	const drinkLine = $derived.by(() => {
		const [some, lot] = [1, 2].map((n) => drinks.filter((d) => d === n).length);
		return `Alcohol on ${some + lot} of ${drinks.length} days${lot ? `, a lot on ${lot}` : ''}`;
	});
</script>

<header>
	<h1>Health</h1>
	<div class="range">
		<Segmented
			label="Range"
			options={PRESETS}
			bind:value={
				() => preset,
				(d) => {
					if (d) ({ from, to } = presetRange(d, today));
				}
			}
		/>
		<DateRangePicker bind:from bind:to clearable={false} />
	</div>
</header>

{#if failed}
	<Message kind="error">Could not load the health data.</Message>
{:else}
	<div class="cards" aria-busy={loading}>
		{#each HEALTH_METRICS as m (m.key)}
			{@const values = (series ?? []).map(m.pick)}
			<Card class={['metric', { wide: m.key === 'sleep' }]} data-metric={m.key}>
				<h2>{m.label}</h2>
				<div class="headline">
					{#if !ready}
						<Skeleton h="2.625rem" />
					{:else if m.key === 'hrv'}
						{#if hrv}
							<div>
								<TweenNum value={recovery!.hrv_7d} fmt={int} /> <small>ms</small>
								<small style:color="var({hrv.color})">{hrv.name}</small>
							</div>
						{:else}<div class="muted">–</div>{/if}
					{:else if m.key === 'resting_hr'}
						{#if recovery!.rhr_7d !== null}
							<div>
								<TweenNum value={recovery!.rhr_7d} fmt={int} /> <small>bpm</small>
								{#if diff !== null}
									<small style:color="var({rhrTone(diff)})">
										<Num value={diff > 0 ? `+${diff}` : String(diff)} /> vs normal
									</small>
								{/if}
							</div>
						{:else}<div class="muted">–</div>{/if}
					{:else if m.key === 'sleep'}
						{#if recovery!.sleep}
							<div>
								<TweenNum value={recovery!.sleep.seconds} fmt={formatDuration} />
								{#if recovery!.sleep.score !== null}
									<small style:color="var({sleepTone(recovery!.sleep.score)})">
										<Num value={String(Math.round(recovery!.sleep.score))} />
									</small>
								{/if}
								{#if quality}<small>{quality}</small>{/if}
							</div>
						{:else}<div class="muted">–</div>{/if}
					{:else}
						{@const r = m.key === 'steps' ? steps : floors}
						{#if r}
							<div>
								<TweenNum value={r.latest} fmt={num} />
								<small>avg <TweenNum value={r.avg} fmt={num} /></small>
							</div>
						{:else}<div class="muted">–</div>{/if}
					{/if}
				</div>
				{#if !ready}
					<Skeleton h="160px" />
				{:else if series!.length === 0}
					<p class="muted">No health data in this range</p>
				{:else if m.key === 'sleep'}
					<SleepChart
						{dates}
						hours={values}
						scores={series!.map((d) => d.sleep_score)}
						average={rolling7(values)}
						height={200}
					/>
				{:else}
					<WellnessChart
						{dates}
						{values}
						label={m.label}
						height={160}
						format={m.format}
						color={m.color}
						kind={m.kind}
						average={rolling7(values)}
						band={m.band?.(recovery!) ?? undefined}
					/>
				{/if}
			</Card>
			{#if m.key === 'sleep'}
				<Card class={['metric', 'wide']} data-metric="check_in">
					<h2>Check-in</h2>
					{#if !ready}
						<Skeleton h="200px" />
					{:else if checkIns!.list.length === 0}
						<p class="muted">No check-ins in this range</p>
					{:else}
						<CheckInChart
							dates={checkInDays}
							rows={checkInRows}
							onday={(i: number | null) => (noteDay = i)}
						/>
						<p class="note">{noteDay === null ? '' : checkInRows[noteDay]?.note}</p>
						{#if drinks.length}<p class="muted">{drinkLine}</p>{/if}
					{/if}
				</Card>
			{/if}
		{/each}
	</div>
{/if}

<PerformanceCard {today} />
<div class="cards"><Vo2maxHistory {today} /></div>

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
	.cards {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		margin: var(--space-3) 0;
	}
	.cards :global(.metric) {
		display: grid;
		gap: var(--space-2);
		align-content: start;
	}
	h2 {
		margin: 0;
		color: var(--muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}
	/* the card's one main figure; the words around it stay small */
	.headline {
		font-size: var(--text-xl);
	}
	small,
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	p {
		margin: 0;
	}
	/* keeps its line, so that the page stays still while the cursor moves */
	.note {
		min-height: 1lh;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
	/* on a phone a legend value sits beside its name, and the picked day in the card's corner,
	   so that nothing is kept blank while no day is picked */
	@media (max-width: 767px), (max-height: 480px) {
		.cards :global(.metric) {
			position: relative;
		}
		.cards :global(.u-legend.u-inline tr) {
			flex-direction: row;
			align-items: baseline;
			min-width: 0;
		}
		.cards :global(.u-legend .u-series:not(:first-child) .u-value) {
			width: 3.5rem; /* "12,345" */
		}
		.cards :global([data-metric='sleep'] .u-series:not(:first-child) .u-value) {
			width: 6rem; /* "10 h 45 min" */
		}
		.cards :global([data-metric='sleep'] .u-series:nth-child(3) .u-value) {
			width: 2rem; /* a score */
		}
		/* four short answers, two to a row at most */
		.cards :global([data-metric='check_in'] .u-series:not(:first-child) .u-value) {
			width: 2rem;
		}
		.cards :global(.u-legend.u-inline .u-series:first-child) {
			position: absolute;
			top: var(--space-3);
			right: var(--space-3);
		}
	}
	@media (min-width: 1024px) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.cards :global(.wide) {
			grid-column: 1 / -1;
		}
	}
</style>
