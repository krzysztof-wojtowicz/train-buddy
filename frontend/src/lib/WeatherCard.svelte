<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import {
		getPlace,
		removePlace,
		savePlace,
		searchPlaces,
		type Place,
		type Town
	} from '#lib/api.js';

	let place = $state<Place | null>(); // undefined until loaded
	let loadFailed = $state(false);
	let query = $state('');
	let towns = $state<Town[] | null>(null); // null without a search
	let failed = $state('');
	let searches = 0;

	async function search(e: SubmitEvent) {
		e.preventDefault();
		const mine = ++searches;
		failed = '';
		try {
			const found = await searchPlaces(query.trim());
			if (mine === searches) towns = found; // drop stale responses
		} catch {
			if (mine !== searches) return;
			towns = null;
			failed = 'Could not search';
		}
	}

	async function pick(town: Town) {
		failed = '';
		try {
			place = await savePlace(town);
			loadFailed = false;
			towns = null;
			query = '';
		} catch {
			failed = 'Could not save the town';
		}
	}

	async function remove() {
		failed = '';
		try {
			await removePlace();
			place = null;
		} catch {
			failed = 'Could not remove the town';
		}
	}

	onMount(() => {
		getPlace().then(
			(p) => (place = p),
			() => (loadFailed = true)
		);
	});
</script>

<Card class="sc" aria-busy={place === undefined && !loadFailed}>
	<h2>Weather</h2>
	{#if loadFailed}
		<Message kind="error">Could not load the town</Message>
	{:else if place === undefined}
		<Skeleton w="10rem" />
	{:else if place}
		<div class="row">
			<strong>{place.name}</strong>
			<Button onclick={remove}>Remove</Button>
		</div>
	{:else}
		<p class="muted">No town chosen.</p>
	{/if}
	{#if place !== undefined || loadFailed}
		<form class="row" onsubmit={search}>
			<input type="search" aria-label="Town" placeholder="Town name" bind:value={query} />
			<Button type="submit" disabled={query.trim().length < 2}>Search</Button>
		</form>
	{/if}
	{#if failed}<Message kind="error">{failed}</Message>{/if}
	{#if towns && !towns.length}
		<p class="muted" role="status">No town found</p>
	{:else if towns}
		<ul>
			{#each towns as t, i (i)}
				<li>
					<Button variant="ghost" onclick={() => pick(t)}>
						{[t.name, t.region, t.country].filter(Boolean).join(', ')}
					</Button>
				</li>
			{/each}
		</ul>
	{/if}
	<p class="muted">Only the town's coordinates are sent to Open-Meteo.</p>
</Card>

<style>
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}
	p {
		margin: 0 0 var(--space-2);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	input {
		flex: 1 1 10rem;
		min-width: 0;
	}
	ul {
		margin: 0 0 var(--space-2);
		padding: 0;
		list-style: none;
	}
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
