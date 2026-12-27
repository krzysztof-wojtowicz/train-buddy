<script lang="ts">
	import type { Sport, Step, WeekWorkout, Workout } from '#lib/api.js';
	import { formatDuration, formatLocalDate } from '#lib/locale.js';
	import { summary } from '#lib/steps.js';
	import Num from '#lib/ui/Num.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import WorkoutProfile from '#lib/ui/WorkoutProfile.svelte';

	// Read-only view of a past workout; parts without a value are left out.
	let {
		workout: w,
		sport
	}: { workout: Workout & { status?: WeekWorkout['status'] }; sport?: Sport } = $props();
</script>

{#snippet block(s: Step)}
	<div class="block" style:--bar="var(--step-{s.type})">{summary(s, sport?.family ?? '')}</div>
{/snippet}

<div class="preview">
	<div>
		<h3>
			<span class="icon" style:color="var(--sport-{sport?.family ?? 'other'})">
				<SportIcon key={w.sport_key} size={20} />
			</span>
			{w.name}
		</h3>
		<small>
			{sport?.name ?? w.sport_key} · {formatLocalDate(`${w.date}T00:00:00Z`, 0)}
		</small>
	</div>
	{#if w.status}<span class="status">{w.status[0].toUpperCase() + w.status.slice(1)}</span>{/if}
	{#if w.duration_s || w.load != null}
		<div class="figures">
			{#if w.duration_s}
				<div class="fig">
					<strong><Num value={formatDuration(w.duration_s)} /></strong>
					<small>Duration</small>
				</div>
			{/if}
			{#if w.load != null}
				<div class="fig">
					<strong><Num value={String(w.load)} /></strong>
					<small>Load</small>
				</div>
			{/if}
		</div>
	{/if}
	{#if w.estimate?.segments.length}
		<WorkoutProfile segments={w.estimate.segments} height={48} />
	{/if}
	{#if w.steps.length}
		<div class="steps">
			{#each w.steps as e, i (i)}
				{#if e.kind === 'repeat'}
					<div class="repeat">
						<Num value="{e.count}x" />
						<div class="steps">
							{#each e.steps as s, j (j)}{@render block(s)}{/each}
						</div>
					</div>
				{:else}
					{@render block(e)}
				{/if}
			{/each}
		</div>
	{/if}
	{#if w.note}<p class="note">{w.note}</p>{/if}
</div>

<style>
	.preview {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
	}
	.icon {
		display: inline-flex;
		flex: none;
	}
	small,
	.status {
		color: var(--muted);
	}
	.figures {
		display: flex;
		gap: var(--space-5);
	}
	.fig {
		display: grid;
	}
	.fig strong {
		font-size: var(--text-xl);
	}
	.steps {
		display: grid;
		gap: var(--space-1);
	}
	.block {
		padding: var(--space-1) var(--space-2);
		background: var(--surface-2);
		border-left: 4px solid var(--bar);
		border-radius: var(--radius-sm);
	}
	.repeat {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-2);
	}
	.note {
		margin: 0;
		white-space: pre-wrap;
	}
</style>
