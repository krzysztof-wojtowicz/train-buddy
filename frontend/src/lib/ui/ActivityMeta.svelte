<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatDistance, formatDuration, formatMinutes } from '#lib/locale.js';
	import FeelFace from './FeelFace.svelte';
	import Num from './Num.svelte';
	import { effort } from './effort.js';

	// One group of values: time, distance, load, RPE, feel; week tiles break it before the load.
	let {
		time = null,
		distance = null,
		load = null,
		loadLabel = '',
		minutes = false,
		loadBelow = false,
		rpe = null,
		feel = null,
		children
	}: {
		time?: number | null;
		distance?: number | null;
		load?: number | null;
		loadLabel?: string;
		minutes?: boolean; // Planner tiles: whole minutes, never hours
		loadBelow?: boolean; // week tiles: load opens the second line
		rpe?: number | null;
		feel?: number | null;
		children?: Snippet; // ends the one line of values
	} = $props();
</script>

{#snippet timeValues()}
	{#if time !== null}<span>
			<Num value={(minutes ? formatMinutes : formatDuration)(time)} />
		</span>{/if}
	{#if distance !== null}<span><Num value={formatDistance(distance)} /></span>{/if}
{/snippet}

{#snippet effortValues()}
	{#if load !== null}
		<span class="ld">
			<Num value={String(Math.round(load))} />{#if loadLabel}<small>{loadLabel}</small>{/if}
		</span>
	{/if}
	{#if rpe !== null}
		<span class="effort" style:--effort={effort(rpe)}><Num value="{rpe}/10" /></span>
	{/if}
	{#if feel !== null}<span class="feel"><FeelFace value={feel} size={16} /></span>{/if}
{/snippet}

{#if loadBelow}
	<span class="meta">{@render timeValues()}</span>
	{#if load !== null || rpe !== null || feel !== null}
		<span class="meta">{@render effortValues()}</span>
	{/if}
{:else}
	<span class="meta">
		{@render timeValues()}{@render effortValues()}{@render children?.()}
	</span>
{/if}

<style>
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-width: 0;
		font-size: var(--text-sm);
	}
	.meta > span {
		white-space: nowrap;
	}
	.feel {
		display: flex;
	}
	.ld {
		color: var(--muted);
	}
	small {
		margin-left: var(--space-1);
	}
	.effort {
		color: color-mix(in oklab, var(--danger) var(--effort), var(--success));
	}
</style>
