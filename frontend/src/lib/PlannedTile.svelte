<script lang="ts">
	import type { WeekWorkout } from '#lib/api.js';
	import { formatMinutes } from '#lib/locale.js';
	import Card from '#lib/ui/Card.svelte';
	import Num from '#lib/ui/Num.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import WorkoutProfile from '#lib/ui/WorkoutProfile.svelte';

	let {
		w,
		family,
		onopen,
		ongrab
	}: {
		w: WeekWorkout;
		family: string;
		onopen?: (w: WeekWorkout) => void;
		ongrab?: (e: PointerEvent) => void;
	} = $props();
</script>

<Card tag="article" compact dashed muted={w.status === 'skipped'}>
	<button class="open" onpointerdown={ongrab} onclick={() => onopen?.(w)}>
		<strong>
			<span class="icon" style:color="var(--sport-{family})">
				<SportIcon key={w.sport_key} size={16} />
			</span>
			<span class="name" title={w.name}>{w.name}</span>
		</strong>
		{#if w.estimate?.segments.length}
			<WorkoutProfile segments={w.estimate.segments} height={16} />
		{/if}
		{#if w.duration_s || w.load != null}
			<span class="meta">
				{#if w.duration_s}<span><Num value={formatMinutes(w.duration_s)} /></span>{/if}
				{#if w.load != null}<span class="ld"><Num value={String(w.load)} /></span>{/if}
			</span>
		{/if}
		<span class="chip">{w.status}</span>
	</button>
</Card>

<style>
	.open {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		width: 100%;
		text-align: left;
		gap: var(--space-1);
		background: none;
		border: 0;
		color: inherit;
		font: inherit;
		padding: 0;
		cursor: pointer;
		user-select: none;
	}
	.open strong {
		display: flex;
		align-items: center;
		min-width: 0;
	}
	.name {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.icon {
		display: flex;
		flex: none;
		margin-right: var(--space-1);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		min-width: 0;
		align-items: center;
		gap: var(--space-2);
	}
	.ld {
		padding-left: var(--space-2);
		border-left: 1px solid var(--border);
		color: var(--muted);
	}
	.chip {
		font-size: var(--text-sm);
		color: var(--primary);
	}
	:global(.muted) .chip {
		color: var(--muted);
	}
</style>
