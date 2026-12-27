<script lang="ts">
	import FitnessChart from './FitnessChart.svelte';
	import Card from './ui/Card.svelte';
	import Num from './ui/Num.svelte';
	import Skeleton from './ui/Skeleton.svelte';
	import { changeTone, formZone, weekAgo, weekChange } from './form';
	import type { LoadDay, PlanDay } from './api';

	// days end today; projection holds the days after it
	let { days, projection, ready }: { days: LoadDay[]; projection: PlanDay[]; ready: boolean } =
		$props();

	const METRICS = [
		['ctl', 'Fitness', '--chart-fitness'],
		['atl', 'Fatigue', '--chart-fatigue'],
		['tsb', 'Form', '--chart-form']
	] as const;

	let hovered = $state<string | null>(null);
	const all = $derived([...days, ...projection]);
	// today without hover, and for a day outside a newly picked shorter range
	const index = $derived.by(() => {
		const i = all.findIndex((d) => d.date === hovered);
		return i < 0 ? days.length - 1 : i;
	});
	const day = $derived(all[index]);
	const projected = $derived(index >= days.length);

	const tiles = $derived(
		day
			? METRICS.map(([k, label, color]) => {
					const upTo = all.slice(0, index + 1);
					const c = weekChange(upTo, k);
					return {
						label,
						color,
						value: String(Math.round(day[k])),
						change: c === null ? null : c > 0 ? `+${c}` : String(c),
						tone: c === null ? '--muted' : changeTone(k, c, day.tsb, weekAgo(upTo)!.tsb),
						zone: k === 'tsb' ? formZone(day.tsb) : null
					};
				})
			: []
	);
	const dateLabel = (iso: string) =>
		new Date(`${iso}T00:00:00Z`)
			.toLocaleDateString('en-GB', {
				timeZone: 'UTC',
				weekday: 'short',
				day: 'numeric',
				month: 'short'
			})
			.replace(',', '');
</script>

<Card class="form-widget" aria-busy={!ready}>
	<dl class="tiles">
		{#if day}
			{#each tiles as t (t.label)}
				<div>
					<dt><i style:background="var({t.color})"></i>{t.label}</dt>
					<dd class={{ projected }}>
						<span class="value"><Num value={t.value} /></span>
						<span class="delta">
							{#if t.change !== null}
								<span class="change" style:color="var({t.tone})">
									<Num value={t.change} /> <small>vs 7d</small>
								</span>
							{/if}
						</span>
					</dd>
					{#if t.zone}<div class="zone" style:color="var({t.zone.color})">{t.zone.name}</div>{/if}
				</div>
			{/each}
		{:else if !ready}
			{#each [0, 1, 2] as i (i)}
				<div>
					<dt><Skeleton w="4rem" h="0.9rem" /></dt>
					<dd><Skeleton w="5rem" h="2.25rem" /></dd>
				</div>
			{/each}
		{/if}
	</dl>
	<p class="readout">
		{#if day}
			<span>{dateLabel(day.date)}</span>
			<span>
				{projected ? 'Planned load' : 'Load'}
				<Num value={String(Math.round(day.load))} />
			</span>
		{/if}
	</p>
	{#if ready}
		<FitnessChart {days} {projection} onhover={(date: string | null) => (hovered = date)} />
	{:else}
		<Skeleton h="200px" />
	{/if}
</Card>

<style>
	/* the chart takes the height the row leaves */
	:global(section.card.form-widget) {
		display: flex;
		flex-direction: column;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
		margin: 0;
	}
	dt,
	.zone,
	.readout {
		font-size: var(--text-sm);
	}
	dt,
	.readout,
	.change small {
		color: var(--muted);
	}
	dt {
		display: flex;
		align-items: center;
	}
	i {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: var(--space-1);
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-2);
		margin: 0;
		font-size: 2.25rem;
	}
	/* fixed minimum sizes, so hovering never moves anything */
	.value {
		min-width: 3ch;
		font-family: var(--font-mono);
	}
	.delta {
		min-width: 6rem;
		min-height: 1lh;
		font-size: var(--text-md);
	}
	.projected {
		font-style: italic;
	}
	.readout {
		display: flex;
		gap: var(--space-2);
		min-height: 1lh;
		margin: var(--space-2) 0 var(--space-1);
	}
</style>
