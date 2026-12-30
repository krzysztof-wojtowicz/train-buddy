<script lang="ts">
	import { onMount } from 'svelte';
	import { fetchHealth, type Connection } from '#lib/api.js';
	import Button from '#lib/ui/Button.svelte';

	let connection = $state<Connection>('ok');

	onMount(() => {
		const poll = () => void fetchHealth().then((c) => (connection = c));
		poll();
		const id = setInterval(poll, 5000);
		return () => clearInterval(id);
	});
</script>

{#if connection === 'offline'}
	<div class="badge" role="status">offline</div>
{:else if connection === 'signed-out'}
	<!-- Never by itself: a reload loses what is being typed (remote-access design D7). -->
	<div class="badge" role="status">
		Signed out
		<Button variant="primary" onclick={() => location.reload()}>Sign in</Button>
	</div>
{/if}

<style>
	.badge {
		position: fixed;
		top: calc(var(--space-2) + env(safe-area-inset-top));
		right: calc(var(--space-2) + env(safe-area-inset-right));
		z-index: 10;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-3);
		border: 1px solid var(--danger);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--danger);
		font-size: var(--text-sm);
	}
</style>
