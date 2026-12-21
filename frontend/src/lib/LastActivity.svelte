<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ActivitySummary } from '#lib/api.js';
	import { formatDistance, formatDuration, formatLocalDate } from '#lib/locale.js';
	import Num from '#lib/ui/Num.svelte';

	let { activity, family }: { activity: ActivitySummary; family: string } = $props();
</script>

<a class="card" href={resolve('/activities/[id]', { id: activity.id })}>
	<small>Last activity</small>
	<strong><i style:background="var(--sport-{family})"></i>{activity.name}</strong>
	<small>{formatLocalDate(activity.start_time, activity.utc_offset_s)}</small>
	<span class="meta">
		{#if activity.moving_time_s !== null}
			<span><Num value={formatDuration(activity.moving_time_s)} /></span>
		{/if}
		{#if activity.distance_m !== null}
			<span><Num value={formatDistance(activity.distance_m)} /></span>
		{/if}
		<span><Num value={String(Math.round(activity.load))} /> <small>load</small></span>
	</span>
</a>

<style>
	.card {
		display: grid;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		color: inherit;
		text-decoration: none;
	}
	.card:hover {
		background: var(--surface-2);
		border-color: var(--muted);
	}
	strong {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.meta {
		display: flex;
		gap: var(--space-3);
	}
	i {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: var(--space-1);
	}
</style>
