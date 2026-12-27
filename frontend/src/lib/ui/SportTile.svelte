<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Segment } from '../api';
	import Card from './Card.svelte';
	import SportIcon from './SportIcon.svelte';
	import WorkoutProfile from './WorkoutProfile.svelte';

	// The box of an activity or workout card: label, name, date and meta left, profile right.
	let {
		href,
		label,
		name,
		sportKey,
		family,
		date,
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
		side?: Snippet; // right of the profile
	} = $props();
</script>

<Card class="activity-tile" {href}>
	<div class="text">
		{#if label}<small>{label}</small>{/if}
		<strong>
			<i style:background="var(--sport-{family})"></i><span
				class="icon"
				style:color="var(--sport-{family})"
			>
				<SportIcon key={sportKey} size={18} />
			</span><span>{name}</span>
		</strong>
		<small>{date}</small>
		{@render children()}
	</div>
	{#if profile.length}
		<div class="profile"><WorkoutProfile segments={profile} height={32} /></div>
	{/if}
	{@render side?.()}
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
	:global(a.card.activity-tile > svg) {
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
