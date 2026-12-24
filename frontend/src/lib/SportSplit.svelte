<script lang="ts">
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import type { StatsWeek } from './api';
	import { GROUPS } from './form';
	import { formatDistance, formatDuration } from './locale';
	import { ms } from './motion';
	import { splitTotals } from './stats';
	import Card from './ui/Card.svelte';
	import Num from './ui/Num.svelte';
	import Skeleton from './ui/Skeleton.svelte';

	let { weeks }: { weeks: StatsWeek[] | null } = $props();
	const rows = $derived(weeks ? splitTotals(weeks) : []);
</script>

<Card>
	<h2>Sport split</h2>
	{#if weeks === null}
		<Skeleton h="0.5rem" />
		{#each [0, 1, 2] as i (i)}<Skeleton h="1.2rem" />{/each}
	{:else}
		<div class="stack" aria-hidden="true">
			{#each rows as r (r.group)}
				<span style:width="{r.pct}%" style:background="var({GROUPS[r.group].color})"></span>
			{/each}
		</div>
		{#each rows as r (r.group)}
			<div class="row" animate:flip={{ duration: ms() }} transition:fade={{ duration: ms() }}>
				<span class="name">
					<i style:background="var({GROUPS[r.group].color})"></i>{GROUPS[r.group].label}
				</span>
				<span class="time"><Num value={formatDuration(r.moving_time_s)} /></span>
				<span class="meta muted">
					<span class="grp"><Num value="{Math.round(r.pct)}%" /></span>
					{#if r.distance_m !== null}
						<span class="sep" aria-hidden="true">·</span>
						<span class="grp"><Num value={formatDistance(r.distance_m)} /></span>
					{/if}
					<span class="sep" aria-hidden="true">·</span>
					<span class="grp">
						<Num value="{r.sessions} {r.sessions === 1 ? 'session' : 'sessions'}" />
					</span>
				</span>
			</div>
		{/each}
	{/if}
</Card>

<style>
	h2 {
		margin: 0 0 var(--space-2);
	}
	.stack span {
		flex: none;
	}
	.stack {
		display: flex;
		height: 8px;
		border-radius: var(--radius-sm);
		overflow: hidden;
		margin-bottom: var(--space-2);
	}
	.row {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: baseline;
		gap: 0 var(--space-2);
		padding: var(--space-1) 0;
	}
	.name {
		display: inline-flex;
		align-items: center;
		color: var(--text);
	}
	.time {
		font-weight: 600;
		text-align: right;
	}
	.meta {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		font-size: var(--text-sm);
	}
	.grp {
		white-space: nowrap; /* a value stays with its unit */
	}
	.muted {
		color: var(--muted);
	}
	@media (prefers-reduced-motion: no-preference) {
		.stack span {
			transition: width 300ms;
		}
	}
	i {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: var(--space-1);
	}
</style>
