<script lang="ts">
	import { formatDistance, formatDuration, formatMinutes } from '#lib/locale.js';
	import FeelFace from './FeelFace.svelte';
	import Num from './Num.svelte';
	import { effort } from './effort.js';

	// One layout for every activity card: time, distance | load, then RPE and feel.
	let {
		time = null,
		distance = null,
		load = null,
		loadLabel = '',
		minutes = false,
		loadBelow = false,
		rpe = null,
		feel = null
	}: {
		time?: number | null;
		distance?: number | null;
		load?: number | null;
		loadLabel?: string;
		minutes?: boolean; // Planner tiles: whole minutes, never hours
		loadBelow?: boolean; // week tiles: load opens the second line
		rpe?: number | null;
		feel?: number | null;
	} = $props();
</script>

{#snippet loadValue()}
	{#if load !== null}
		<span class="ld">
			<Num value={String(Math.round(load))} />{#if loadLabel}<small>{loadLabel}</small>{/if}
		</span>
	{/if}
{/snippet}

<span class="meta">
	{#if time !== null}<span>
			<Num value={(minutes ? formatMinutes : formatDuration)(time)} />
		</span>{/if}
	{#if distance !== null}<span><Num value={formatDistance(distance)} /></span>{/if}
	{#if !loadBelow}{@render loadValue()}{/if}
</span>
{#if (loadBelow && load !== null) || rpe !== null || feel !== null}
	<span class="meta">
		{#if loadBelow}{@render loadValue()}{/if}
		{#if rpe !== null}
			<span class="effort" style:--effort={effort(rpe)}><Num value="{rpe}/10" /></span>
		{/if}
		{#if feel !== null}<FeelFace value={feel} size={16} />{/if}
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
	.ld {
		padding-left: var(--space-2);
		border-left: 1px solid var(--border);
		color: var(--muted);
	}
	.ld:first-child {
		padding-left: 0;
		border-left: 0;
	}
	small {
		margin-left: var(--space-1);
	}
	.effort {
		color: color-mix(in oklab, var(--danger) var(--effort), var(--success));
	}
</style>
