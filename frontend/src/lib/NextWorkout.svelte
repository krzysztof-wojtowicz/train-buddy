<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Sport, WeekWorkout } from '#lib/api.js';
	import { familyOf } from '#lib/form.js';
	import { addDays, formatLocalDate, isoDate, mondayOf } from '#lib/locale.js';
	import ActivityMeta from '#lib/ui/ActivityMeta.svelte';
	import Card from '#lib/ui/Card.svelte';
	import SportTile from '#lib/ui/SportTile.svelte';

	let { workout, sports }: { workout: WeekWorkout | null; sports: Sport[] } = $props();

	const today = isoDate(new Date());
	const when = (date: string) =>
		date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : formatLocalDate(date, 0);
</script>

{#if workout}
	<SportTile
		href={resolve(`/planner?week=${mondayOf(new Date(`${workout.date}T00:00`))}`)}
		label="Next workout"
		name={workout.name}
		sportKey={workout.sport_key}
		family={familyOf(workout.sport_key, sports)}
		date={when(workout.date)}
		profile={workout.estimate?.segments ?? []}
	>
		<ActivityMeta time={workout.duration_s || null} load={workout.load || null} minutes />
	</SportTile>
{:else}
	<Card class="next-none" href={resolve('/planner')}>
		<small>Next workout</small>
		<span>Nothing planned</span>
	</Card>
{/if}

<style>
	/* a.card.* outranks Card's scoped .card rule (display: block) */
	:global(a.card.next-none) {
		display: grid;
		align-content: center;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3);
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
