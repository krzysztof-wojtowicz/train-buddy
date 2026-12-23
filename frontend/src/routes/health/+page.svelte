<script lang="ts">
	import { tick } from 'svelte';
	import { getRecovery, getWellnessSeries, type Recovery, type WellnessDay } from '#lib/api.js';
	import { hrvStatus, rhrTone, sleepTone } from '#lib/form.js';
	import { addDays, formatDuration, isoDate } from '#lib/locale.js';
	import { HEALTH_METRICS, num, rolling7 } from '#lib/metrics.js';
	import Card from '#lib/ui/Card.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import WellnessChart from '#lib/WellnessChart.svelte';

	const PRESETS = [
		{ value: 30, label: '30 days' },
		{ value: 90, label: '90 days' },
		{ value: 365, label: '1 year' }
	];
	const QUALITY: Record<number, string> = { 1: 'Great', 2: 'Good', 3: 'Average', 4: 'Poor' };
	const today = isoDate(new Date());
	const presetRange = (days: number) => ({ from: addDays(today, 1 - days), to: today });

	let from = $state(presetRange(30).from);
	let to = $state(today);
	let series = $state<WellnessDay[] | null>(null);
	let recovery = $state<Recovery | null>(null);
	let failed = $state(false);
	let selected = $state('hrv');
	let gen = 0; // a slower, older request never overwrites a newer range

	const preset = $derived(
		PRESETS.find((p) => {
			const r = presetRange(p.value);
			return r.from === from && r.to === to;
		})?.value ?? null
	);
	const ready = $derived(series !== null && recovery !== null);
	const metric = $derived(HEALTH_METRICS.find((m) => m.key === selected)!);
	const values = $derived((series ?? []).map(metric.pick));

	$effect(() => {
		const [f, t, g] = [from, to, ++gen];
		series = recovery = null;
		failed = false;
		const fail = () => g === gen && (failed = true);
		getWellnessSeries(f, t).then((s) => g === gen && (series = s), fail);
		getRecovery(t).then((r) => g === gen && (recovery = r), fail);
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
		recovery?.hrv_7d == null
			? null
			: hrvStatus(recovery.hrv_7d, recovery.hrv_mean_60d, recovery.hrv_sd_60d)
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

	const keys = HEALTH_METRICS.map((m) => m.key);
	async function onkey(e: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
		if (!step) return;
		e.preventDefault();
		selected = keys[(keys.indexOf(selected) + step + keys.length) % keys.length];
		await tick();
		document.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
	}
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
					if (d) ({ from, to } = presetRange(d));
				}
			}
		/>
		<DateRangePicker bind:from bind:to clearable={false} />
	</div>
</header>

{#if failed}
	<Message kind="error">Could not load the health data.</Message>
{:else}
	<!-- svelte-ignore a11y_interactive_supports_focus -->
	<div class="tiles" role="radiogroup" aria-label="Metric" aria-busy={!ready} onkeydown={onkey}>
		{#each HEALTH_METRICS as m (m.key)}
			<Card
				tag="button"
				type="button"
				role="radio"
				aria-checked={selected === m.key}
				tabindex={selected === m.key ? 0 : -1}
				class={{ on: selected === m.key }}
				onclick={() => (selected = m.key)}
			>
				<small>{m.label}</small>
				{#if !ready}
					<Skeleton h="1.5rem" />
				{:else if m.key === 'hrv'}
					{#if hrv}
						<div>
							<Num value={String(Math.round(recovery!.hrv_7d!))} /> <small>ms</small>
							<small style:color="var({hrv.color})">{hrv.name}</small>
						</div>
					{:else}<div class="muted">–</div>{/if}
				{:else if m.key === 'resting_hr'}
					{#if recovery!.rhr_7d !== null}
						<div>
							<Num value={String(Math.round(recovery!.rhr_7d))} /> <small>bpm</small>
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
							<Num value={formatDuration(recovery!.sleep.seconds)} />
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
							<Num value={num(r.latest)} /> <small>avg <Num value={num(r.avg)} /></small>
						</div>
					{:else}<div class="muted">–</div>{/if}
				{/if}
			</Card>
		{/each}
	</div>

	<Card compact aria-busy={!ready}>
		{#if !ready}
			<Skeleton h="240px" />
		{:else if series!.length === 0}
			<p>No health data in this range</p>
		{:else}
			{#key selected}
				<WellnessChart
					dates={series!.map((d) => d.date)}
					{values}
					label={metric.label}
					height={240}
					format={metric.format}
					average={rolling7(values)}
					band={metric.band?.(recovery!) ?? undefined}
				/>
			{/key}
		{/if}
	</Card>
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
	.tiles {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
		margin: var(--space-3) 0;
	}
	.tiles :global(.card) {
		display: grid;
		gap: var(--space-1);
		align-content: start;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.tiles :global(.card:hover),
	.tiles :global(.card.on) {
		background: var(--surface-2);
		border-color: var(--muted);
	}
	.tiles :global(.card.on) {
		box-shadow: inset 3px 0 0 var(--primary);
	}
	small,
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	p {
		margin: 0;
	}
	@media (min-width: 768px) {
		.tiles {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.tiles {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
	}
</style>
