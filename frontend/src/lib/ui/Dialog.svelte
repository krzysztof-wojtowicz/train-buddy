<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		open = $bindable(true),
		onclose,
		children,
		actions,
		header
	}: {
		title: string;
		open?: boolean;
		onclose?: () => void;
		children: Snippet;
		actions?: Snippet;
		header?: Snippet; // right of the title
	} = $props();

	let el = $state<HTMLDialogElement>();

	$effect(() => {
		if (!el || !open) return;
		const opener = document.activeElement as HTMLElement | null;
		// showModal is missing in happy-dom, hence the fallback.
		if (typeof el.showModal === 'function') el.showModal();
		else el.setAttribute('open', '');
		return () => {
			if (typeof el!.close === 'function') el!.close();
			else el!.removeAttribute('open');
			opener?.focus();
		};
	});

	function dismiss() {
		if (!open) return;
		open = false;
		onclose?.();
	}
</script>

<dialog
	bind:this={el}
	aria-label={title}
	onclose={dismiss}
	onkeydown={(e) => {
		if (e.key !== 'Escape') return;
		e.preventDefault();
		dismiss();
	}}
>
	<div class="head">
		<h2>{title}</h2>
		{#if header}{@render header()}{/if}
	</div>
	<div class="body">{@render children()}</div>
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		margin: auto;
		z-index: 10;
		width: min(30rem, 92vw);
		max-height: 92vh;
		overflow: auto;
		padding: var(--space-3);
		box-sizing: border-box;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	h2 {
		margin: 0;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}
</style>
