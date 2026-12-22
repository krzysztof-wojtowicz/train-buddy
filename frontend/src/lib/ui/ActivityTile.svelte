<script lang="ts">
	import { resolve } from '$app/paths';
	import { LOAD_LABELS, type ActivitySummary } from '#lib/api.js';
	import { formatDistance, formatDuration, formatLocalDate } from '#lib/locale.js';
	import SportIcon from './SportIcon.svelte';
	import Num from './Num.svelte';

	let { activity, family, label }: { activity: ActivitySummary; family: string; label?: string } =
		$props();
</script>

<a class="card" href={resolve('/activities/[id]', { id: activity.id })}>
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
		<span class="meta">
			{#if activity.moving_time_s !== null}
				<span><Num value={formatDuration(activity.moving_time_s)} /></span>
			{/if}
			{#if activity.distance_m !== null}
				<span><Num value={formatDistance(activity.distance_m)} /></span>
			{/if}
			{#if activity.load_method !== 'none'}
				<span>
					<Num value={String(Math.round(activity.load))} />
					<small>{LOAD_LABELS[activity.load_method]}</small>
				</span>
			{/if}
		</span>
	</div>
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
</a>

<style>
	.card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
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
	.text {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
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
	.meta {
		display: flex;
		gap: var(--space-3);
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
