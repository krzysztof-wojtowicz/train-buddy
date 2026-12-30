<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import CopyField from '#lib/CopyField.svelte';
	import { getCalendarPath, replaceCalendarPath } from '#lib/api.js';

	let path = $state<string>(); // undefined until loaded
	let failed = $state('');
	let confirming = $state(false);
	let busy = $state(false);

	onMount(() => {
		getCalendarPath().then(
			(p) => (path = p),
			() => (failed = 'Could not load the address')
		);
	});

	const replace = async () => {
		if (!confirming) {
			confirming = true;
			return;
		}
		busy = true;
		failed = '';
		try {
			path = await replaceCalendarPath();
		} catch {
			failed = 'Could not replace the address';
		}
		busy = confirming = false;
	};
</script>

<Card class="sc" aria-busy={!path && !failed}>
	<h2>Calendar</h2>
	<p>Planned workouts as a read-only calendar.</p>
	{#if path}
		{#key path}<CopyField label="Feed address" value="{location.origin}{path}" />{/key}
		<div class="further">
			<Button href="webcal://{location.host}{path}">Subscribe</Button>
			<Button variant={confirming ? 'danger' : 'ghost'} disabled={busy} onclick={replace}>
				{confirming ? 'Confirm new address' : 'New address'}
			</Button>
		</div>
		{#if confirming}
			<Message kind="warning">Calendars that use the current address stop updating.</Message>
		{/if}
	{:else if !failed}
		<Skeleton w="12rem" />
	{/if}
	{#if failed}<Message kind="error">{failed}</Message>{/if}
	<p class="muted">Anyone with the address can read your planned workouts.</p>
	<p class="muted">The calendar app decides how often it refreshes.</p>
</Card>

<style>
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}
	p {
		margin: 0 0 var(--space-2);
	}
	.further {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
