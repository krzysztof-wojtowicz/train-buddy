<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ActivityRef, WeekWorkout } from '#lib/api.js';
	import { formatMinutes } from '#lib/locale.js';
	import Card from './Card.svelte';
	import Icon from './Icon.svelte';
	import ActivityMeta from './ActivityMeta.svelte';
	import SportIcon from './SportIcon.svelte';
	import WorkoutProfile from './WorkoutProfile.svelte';

	let {
		activity: a,
		family,
		planned
	}: { activity: ActivityRef; family: string; planned?: WeekWorkout } = $props();
</script>

<Card class="week-tile" href={resolve('/activities/[id]', { id: a.id })} compact>
	<strong>
		<span class="icon" style:color="var(--sport-{family})">
			<SportIcon key={a.sport_key} size={16} />
		</span><span class="name" title={a.name}>{a.name}</span>
	</strong>
	{#if planned}
		<small
			class="linked"
			title={planned.duration_s ? `Planned ${formatMinutes(planned.duration_s)}` : 'Planned'}
		>
			<span class="chip"><Icon name="check" /></span>
			<span class="sr">Planned:</span>
			{#if a.plan_match}<span class="score">
					{a.plan_match.approximate ? '~' : ''}{a.plan_match.score}%
				</span>{/if}
			<span class="name" title={planned.name}>{planned.name}</span>
		</small>
	{/if}
	{#if a.profile.length}<WorkoutProfile segments={a.profile} height={16} />{/if}
	<ActivityMeta
		time={a.moving_time_s}
		distance={a.distance_m}
		load={a.load > 0 ? a.load : null}
		minutes
		loadBelow
		rpe={a.rpe}
		feel={a.feel}
	/>
</Card>

<style>
	:global(.week-tile) {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
		gap: var(--space-1);
	}
	strong {
		display: flex;
		align-items: center;
		min-width: 0;
	}
	.icon {
		display: flex;
		flex: none;
		margin-right: var(--space-1);
	}
	.name {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.linked {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.score {
		flex: none;
		color: var(--text);
	}
	.chip {
		display: inline-flex;
		flex: none;
		color: var(--success);
	}
</style>
