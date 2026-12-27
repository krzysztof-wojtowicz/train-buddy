<script lang="ts">
	import { onMount } from 'svelte';
	import { fetchHealth } from '#lib/api.js';

	let offline = $state(false);

	onMount(() => {
		const poll = () => void fetchHealth().then((ok) => (offline = !ok));
		poll();
		const id = setInterval(poll, 5000);
		return () => clearInterval(id);
	});
</script>

{#if offline}
	<div class="offline" role="status">offline</div>
{/if}

<style>
	.offline {
		position: fixed;
		top: calc(var(--space-2) + env(safe-area-inset-top));
		right: calc(var(--space-2) + env(safe-area-inset-right));
		z-index: 10;
		padding: var(--space-1) var(--space-3);
		border: 1px solid var(--danger);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--danger);
		font-size: var(--text-sm);
	}
</style>
