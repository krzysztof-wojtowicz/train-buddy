<script lang="ts">
	import type { SeasonEvent, SeasonSummary } from '#lib/api.js';
	import Num from '#lib/ui/Num.svelte';

	let { summary, today }: { summary: SeasonSummary; today: string } = $props();

	const when = (e: SeasonEvent) => {
		const d = Math.round((Date.parse(e.start_date) - Date.parse(today)) / 86400000);
		return d <= 0 ? 'Today' : `${d} ${d === 1 ? 'day' : 'days'}`;
	};
	const signed = (n: number) => `${Math.round(n) >= 0 ? '+' : ''}${Math.round(n)}`;
	const f = $derived(summary.fitness);
	const races = $derived(
		[summary.next_race, summary.next_a_race].filter(
			(r, i, all): r is SeasonEvent => !!r && (i === 0 || r.id !== all[0]?.id)
		)
	);
</script>

{#snippet metric(name: string, value: number, change: number)}
	<span class="badge">
		<b>{name}</b>
		<Num value={String(Math.round(value))} />
		<span
			class="change"
			class:up={Math.round(change) > 0}
			class:down={Math.round(change) < 0}
			title="vs 28 days ago"
		>
			<Num value={signed(change)} />
		</span>
	</span>
{/snippet}

<div class="summary" aria-label="Season summary">
	{#each races as r (r.id)}
		<span class="badge">
			<b>{r.priority} race</b>
			<span class="name">{r.name}</span>
			<span class="days"><Num value={when(r)} /></span>
		</span>
	{/each}
	{#if !summary.next_race}<span class="badge"><b>No race planned</b></span>{/if}
	{@render metric('Fitness', f.ctl, f.ctl_change)}
	{@render metric('Form', f.tsb, f.tsb_change)}
	{#if summary.completion_pct !== null}
		<span class="badge"><b>Completion</b> <Num value={`${summary.completion_pct}%`} /></span>
	{/if}
</div>

<style>
	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		font-size: var(--text-sm);
	}
	.badge {
		padding: var(--space-1) var(--space-2);
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	b {
		font-weight: 600;
		color: var(--muted);
	}
	.name {
		font-weight: 600;
	}
	.days {
		margin-left: var(--space-1);
		padding: 0 var(--space-1);
		background: var(--surface);
		border-radius: var(--radius-sm);
		color: var(--muted);
	}
	.change {
		color: var(--muted);
	}
	.up {
		color: var(--success);
	}
	.down {
		color: var(--danger);
	}
</style>
