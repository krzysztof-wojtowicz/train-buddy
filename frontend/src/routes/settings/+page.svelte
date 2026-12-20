<script lang="ts">
	import { onMount } from 'svelte';
	import { getSyncStatus, syncLines, triggerSync, type SyncStatus } from '#lib/api.js';

	let status = $state<SyncStatus | null>(null);
	let failed = $state(false);
	let triggerFailed = $state(false);

	const refresh = () =>
		getSyncStatus().then(
			(s) => ((status = s), (failed = false)),
			() => (failed = true)
		);
	const syncNow = async () => {
		triggerFailed = await triggerSync().then(
			() => false,
			() => true
		);
		await refresh();
	};

	onMount(() => {
		void refresh();
		const id = setInterval(() => void refresh(), 5000);
		return () => clearInterval(id);
	});
</script>

<h1>Settings</h1>
<h2>Sync</h2>
{#if failed}<p class="error" role="alert">Backend unreachable</p>{/if}
{#if triggerFailed}<p class="error" role="alert">Could not start sync</p>{/if}
{#if status}
	<ul>
		{#each syncLines(status) as line (line)}<li>{line}</li>{/each}
	</ul>
	<button onclick={syncNow} disabled={!status.configured || status.running}>Sync now</button>
{/if}

<style>
	.error {
		color: var(--danger);
	}
	ul {
		padding-left: var(--space-4);
	}
	button {
		padding: var(--space-1) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
	}
</style>
