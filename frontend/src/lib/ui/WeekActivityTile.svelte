<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ActivityRef } from '#lib/api.js';
	import { formatDistance, formatDuration } from '#lib/locale.js';
	import Card from './Card.svelte';
	import FeelFace from './FeelFace.svelte';
	import Num from './Num.svelte';
	import SportIcon from './SportIcon.svelte';
	import { effort } from './effort.js';

	let {
		activity: a,
		family,
		planned
	}: { activity: ActivityRef; family: string; planned?: string } = $props();
</script>

<Card class="week-tile" href={resolve('/activities/[id]', { id: a.id })} compact>
	<strong>
		<span class="icon" style:color="var(--sport-{family})">
			<SportIcon key={a.sport_key} size={16} />
		</span><span class="name">{a.name}</span>
	</strong>
	{#if planned}<small>Planned: {planned}</small>{/if}
	<span class="meta">
		<span><Num value={formatDuration(a.moving_time_s)} /></span>
		{#if a.distance_m !== null}<span><Num value={formatDistance(a.distance_m)} /></span>{/if}
		{#if a.load > 0}<span><Num value={String(Math.round(a.load))} /></span>{/if}
		{#if a.rpe !== null}
			<span class="effort" style:--effort={effort(a.rpe)}><Num value="{a.rpe}/10" /></span>
		{/if}
		{#if a.feel !== null}<FeelFace value={a.feel} size={16} />{/if}
	</span>
</Card>

<style>
	:global(.week-tile) {
		display: grid;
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
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		font-size: var(--text-sm);
	}
	.effort {
		color: color-mix(in oklab, var(--danger) var(--effort), var(--success));
	}
</style>
