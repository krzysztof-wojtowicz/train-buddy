<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		open = $bindable(true),
		onclose,
		children,
		actions,
		header,
		tall = false
	}: {
		title: string;
		open?: boolean;
		onclose?: () => void;
		children: Snippet;
		actions?: Snippet;
		header?: Snippet; // right of the title
		tall?: boolean; // on a phone: always the full height, so content never resizes it
	} = $props();

	let el = $state<HTMLDialogElement>();
	let closing = false; // closed by its owner, e.g. after Save: that is no dismissal

	$effect(() => {
		if (!el || !open) return;
		closing = false;
		const opener = document.activeElement as HTMLElement | null;
		// showModal is missing in happy-dom, hence the fallback.
		if (typeof el.showModal === 'function') el.showModal();
		else el.setAttribute('open', '');
		el.focus(); // the dialog, not its first control: no keyboard pops up on a phone
		return () => {
			closing = true;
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
	class:tall
	tabindex="-1"
	autofocus
	aria-label={title}
	onclose={() => closing || dismiss()}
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
		max-width: none;
		max-height: 92dvh;
		/* only the body scrolls; visible, so a menu in the header is not cut */
		overflow: visible;
		padding: 0;
		box-sizing: border-box;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
	}
	/* a message after Save stays in view: it takes its own line above the buttons */
	.actions :global(.msg) {
		flex-basis: 100%;
		margin: 0;
	}
	/* only when open: a bare `display` would also show a closed dialog */
	dialog[open] {
		display: flex;
		flex-direction: column;
	}
	dialog:focus {
		outline: none;
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
	.head,
	.body,
	.actions {
		--pad-left: var(--space-3);
		--pad-right: var(--space-3);
		padding-left: var(--pad-left);
		padding-right: var(--pad-right);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-top: var(--space-3);
		padding-bottom: var(--space-1);
	}
	h2 {
		margin: 0;
	}
	.body {
		min-height: 0;
		overflow: auto;
		overscroll-behavior: contain;
		/* room for focus rings, which the scroll box would cut */
		padding-top: var(--space-1);
		padding-bottom: var(--space-1);
	}
	.body:last-child {
		padding-bottom: var(--space-3);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
		padding-top: var(--space-2);
		padding-bottom: var(--space-3);
	}
	@media (max-width: 767px), (max-height: 480px) {
		dialog {
			margin: auto 0 0;
			width: 100%;
			max-height: calc(100dvh - env(safe-area-inset-top) - 0.5rem);
			border-width: 1px 0 0;
			border-radius: var(--radius-lg) var(--radius-lg) 0 0;
		}
		dialog.tall {
			height: calc(100dvh - env(safe-area-inset-top) - 0.5rem);
		}
		.tall .body {
			flex: 1;
		}
		.head,
		.body,
		.actions {
			--pad-left: max(var(--space-3), env(safe-area-inset-left));
			--pad-right: max(var(--space-3), env(safe-area-inset-right));
		}
		.body:last-child,
		.actions {
			padding-bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
		}
		/* as tall as the primary button beside them */
		.actions :global(.btn) {
			height: 44px;
			padding-inline: var(--space-2); /* or Save wraps onto its own row */
		}
	}
</style>
