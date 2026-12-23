<script lang="ts">
	import { resolve } from '$app/paths';
	import { LOAD_LABELS, type ActivitySummary } from '#lib/api.js';
	import { formatLocalDate } from '#lib/locale.js';
	import SportIcon from './SportIcon.svelte';
	import ActivityMeta from './ActivityMeta.svelte';
	import Card from './Card.svelte';
	import WorkoutProfile from './WorkoutProfile.svelte';

	let { activity, family, label }: { activity: ActivitySummary; family: string; label?: string } =
		$props();
</script>

<Card class="activity-tile" href={resolve('/activities/[id]', { id: activity.id })}>
	<div class="text">
		{#if label}<small>{label}</small>{/if}
		<strong>
			<i style:background="var(--sport-{family})"></i><span
				class="icon"
				style:color="var(--sport-{family})"
			>
				<SportIcon key={activity.sport_key} size={18} />
			</span><span>{activity.name}</span>
		</strong>
		<small>{formatLocalDate(activity.start_time, activity.utc_offset_s)}</small>
		<ActivityMeta
			time={activity.moving_time_s}
			distance={activity.distance_m}
			load={activity.load_method !== 'none' ? activity.load : null}
			loadLabel={activity.load_method !== 'none' ? LOAD_LABELS[activity.load_method] : ''}
		/>
	</div>
	{#if activity.profile.length}
		<div class="profile"><WorkoutProfile segments={activity.profile} height={32} /></div>
	{/if}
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
</Card>

<style>
	/* a.card.* outranks Card's scoped .card rule (display: block) */
	:global(a.card.activity-tile) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
	}
	.text {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}
	.profile {
		flex: 1;
		min-width: 3rem;
		max-width: 8rem;
		margin-left: auto;
	}
	svg {
		flex: none;
		overflow: visible;
	}
	strong {
		display: flex;
		align-items: center;
		min-width: 0;
	}
	strong span:not(.icon) {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.icon {
		display: flex;
		flex: none;
		margin-right: var(--space-1);
	}
	i {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: var(--space-1);
	}
</style>
