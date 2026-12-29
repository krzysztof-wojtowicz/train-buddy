<script lang="ts">
	import Icon from '#lib/ui/Icon.svelte';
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

<div class="field" role="group" aria-label={label}>
	<code>{value}</code>
	<button type="button" aria-label="Copy" title="Copy" onclick={copy}>
		<Icon name={copied ? 'check' : 'copy'} />
	</button>
</div>
<span class="said" role="status">{copied ? 'Copied' : ''}</span>
{#if copied === false}
	<Message kind="error">Could not copy. Select the text and copy it.</Message>
{/if}

<style>
	.field {
		display: flex;
		align-items: center;
		min-width: 0;
		margin-bottom: var(--space-2);
		background: var(--surface-2);
		border-radius: var(--radius);
	}
	code {
		flex: 1;
		min-width: 0;
		padding: 0 var(--space-2);
		overflow-x: auto; /* scrolls without a bar: the cut end shows there is more */
		scrollbar-width: none;
		white-space: nowrap;
		user-select: all;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
	}
	code::-webkit-scrollbar {
		display: none; /* Safari before 18.2 */
	}
	button {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	@media (hover: hover) {
		button:hover {
			color: var(--text);
		}
	}
	/* read out, the check mark shows it */
	.said {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
