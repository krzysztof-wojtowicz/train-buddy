<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Message from '#lib/ui/Message.svelte';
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
{#if failed}<Message kind="error">Backend unreachable</Message>{/if}
{#if triggerFailed}<Message kind="error">Could not start sync</Message>{/if}
{#if status}
	<ul>
		{#each syncLines(status) as line (line)}<li>{line}</li>{/each}
	</ul>
	<Button onclick={syncNow} disabled={!status.configured || status.running}>Sync now</Button>
{/if}

<style>
	ul {
		padding-left: var(--space-4);
	}
</style>
