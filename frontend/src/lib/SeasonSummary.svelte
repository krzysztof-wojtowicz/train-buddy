<script lang="ts">
	import type { SeasonEvent, SeasonSummary } from '#lib/api.js';
	import Card from '#lib/ui/Card.svelte';
	import Num from '#lib/ui/Num.svelte';

	let { summary, today, onadd }: { summary: SeasonSummary; today: string; onadd: () => void } =
		$props();

	const until = (e: SeasonEvent) =>
		Math.round((Date.parse(e.start_date) - Date.parse(today)) / 86400000);
	const when = (e: SeasonEvent) => {
		const d = until(e);
		return d <= 0 ? 'Today' : `${d} ${d === 1 ? 'day' : 'days'}`;
	};
	const signed = (n: number) => `${Math.round(n) >= 0 ? '+' : ''}${Math.round(n)}`;
	const f = $derived(summary.fitness);
</script>

<Card class="summary">
	<h2>Season</h2>
	{#each [summary.next_race, summary.next_a_race] as r, i (i)}
		{#if r}
			<p>
				{r.priority} race {r.name}: <Num value={when(r)} />
			</p>
		{/if}
	{/each}
	{#if !summary.next_race}
		<p>
			No race is planned.
			<button class="link" onclick={onadd}>Add a race</button>
		</p>
	{/if}
	<p>
		Fitness <Num value={`${Math.round(f.ctl)} (${signed(f.ctl_change)})`} />, Form
		<Num value={`${Math.round(f.tsb)} (${signed(f.tsb_change)})`} />
	</p>
	<p>
		This week: planned <Num value={String(Math.round(summary.week.planned_load))} />, done
		<Num value={String(Math.round(summary.week.done_load))} />
	</p>
	{#if summary.completion_pct !== null}
		<p>Completion <Num value={`${summary.completion_pct}%`} /></p>
	{/if}
	{#if summary.upcoming.length}
		<ul>
			{#each summary.upcoming as e (e.id)}
				<li>{e.start_date.slice(5)} {e.name}</li>
			{/each}
		</ul>
	{/if}
</Card>

<style>
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}
	p {
		margin: 0 0 var(--space-1);
		font-size: var(--text-sm);
	}
	ul {
		margin: var(--space-2) 0 0;
		padding-left: var(--space-3);
		font-size: var(--text-sm);
	}
	.link {
		background: none;
		border: 0;
		padding: 0;
		color: var(--primary);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
</style>
