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
		feedback = false // RPE and feel, or that they are missing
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
>
	<ActivityMeta
		time={activity.moving_time_s}
		distance={activity.distance_m}
		load={activity.load_method !== 'none' ? activity.load : null}
		loadLabel={activity.load_method !== 'none' ? LOAD_LABELS[activity.load_method] : ''}
		rpe={feedback ? activity.rpe : null}
		feel={feedback ? activity.feel : null}
	/>
	{#if feedback && activity.rpe == null && activity.feel == null}
		<small>RPE and feel not set</small>
	{/if}
	{#snippet side()}
		{#if activity.track}
			<svg viewBox="0 0 96 64" width="96" height="64" aria-label="Track" role="img">
				<polyline
					points={activity.track.map((p) => p.join(',')).join(' ')}
					fill="none"
					stroke="var(--sport-{family})"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		{/if}
	{/snippet}
</SportTile>

<style>
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
