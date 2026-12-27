<script lang="ts">
	import { resolve } from '$app/paths';
	import { LOAD_LABELS, type ActivitySummary } from '#lib/api.js';
	import { formatLocalDate } from '#lib/locale.js';
	import ActivityMeta from './ActivityMeta.svelte';
	import SportTile from './SportTile.svelte';

	let {
		activity,
		family,
		label,
		feedback = false // say that RPE and feel are missing
	}: { activity: ActivitySummary; family: string; label?: string; feedback?: boolean } = $props();
</script>

<SportTile
	href={resolve('/activities/[id]', { id: activity.id })}
	{label}
	name={activity.name}
	sportKey={activity.sport_key}
	{family}
	date={formatLocalDate(activity.start_time, activity.utc_offset_s)}
	profile={activity.profile}
	side={activity.track ? side : undefined}
>
	<ActivityMeta
		time={activity.moving_time_s}
		distance={activity.distance_m}
		load={activity.load_method !== 'none' ? activity.load : null}
		loadLabel={activity.load_method !== 'none' ? LOAD_LABELS[activity.load_method] : ''}
		rpe={activity.rpe}
		feel={activity.feel}
	>
		{#if feedback && activity.rpe == null && activity.feel == null}
			<small>RPE and feel not set</small>
		{/if}
	</ActivityMeta>
</SportTile>

{#snippet side()}
	<svg viewBox="0 0 96 64" width="96" height="64" aria-label="Track" role="img">
		<polyline
			points={activity.track!.map((p) => p.join(',')).join(' ')}
			fill="none"
			stroke="var(--sport-{family})"
			stroke-width="2"
			vector-effect="non-scaling-stroke"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	</svg>
{/snippet}

<style>
	small {
		white-space: nowrap;
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
