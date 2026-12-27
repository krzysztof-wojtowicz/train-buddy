<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import Message from '#lib/ui/Message.svelte';

	let { label, value }: { label: string; value: string } = $props();
	let copied = $state<boolean | null>(null);

	// The clipboard exists only on https or localhost; the text stays selectable.
	const copy = () =>
		Promise.resolve()
			.then(() => navigator.clipboard.writeText(value))
			.then(
				() => (copied = true),
				() => (copied = false)
			);
</script>

<div class="row" role="group" aria-label={label}>
	<code>{value}</code>
	<Button onclick={copy}>Copy</Button>
</div>
{#if copied}
	<Message kind="success">Copied</Message>
{:else if copied === false}
	<Message kind="error">Could not copy. Select the text and copy it.</Message>
{/if}

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	code {
		flex: 1 1 12rem;
		min-width: 0;
		overflow-wrap: anywhere;
		user-select: all;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
	}
</style>
