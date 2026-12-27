<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Segment } from '../api';
	import Card from './Card.svelte';
	import SportIcon from './SportIcon.svelte';
	import TileGrid from './TileGrid.svelte';
	import WorkoutProfile from './WorkoutProfile.svelte';

	// The box of an activity or workout card.
	let {
		href,
		label,
		name: title,
		sportKey,
		family,
		date: when,
		profile,
		children,
		side
	}: {
		href: string;
		label?: string;
		name: string;
		sportKey: string;
		family: string;
		date: string;
		profile: Segment[];
		children: Snippet; // meta lines
		side?: Snippet; // the track
	} = $props();
</script>

<Card class="activity-tile" {href}>
	<TileGrid label={label ? heading : undefined} profile={profile.length ? chart : undefined} {side}>
		{#snippet icon()}
			<i style:background="var(--sport-{family})"></i><span
				class="sport"
				style:color="var(--sport-{family})"
			>
				<SportIcon key={sportKey} size={18} />
			</span>
		{/snippet}
		{#snippet name()}<strong>{title}</strong>{/snippet}
		{#snippet date()}<small>{when}</small>{/snippet}
		{#snippet meta()}{@render children()}{/snippet}
	</TileGrid>
</Card>

{#snippet heading()}<small>{label}</small>{/snippet}
{#snippet chart()}<WorkoutProfile segments={profile} height={32} />{/snippet}

<style>
	/* a.card.* outranks Card's scoped .card rule (display: block) */
	:global(a.card.activity-tile) {
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: var(--space-2) var(--space-3);
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.sport {
		display: flex;
	}
	i {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: var(--space-1);
	}
</style>
