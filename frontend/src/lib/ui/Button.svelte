<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Props = HTMLButtonAttributes & {
		variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
		icon?: boolean; // square, bordered
		href?: string; // renders a link that looks like the button
		children: Snippet;
	};
	let {
		variant = 'secondary',
		type = 'button',
		icon = false,
		href,
		children,
		...rest
	}: Props = $props();
</script>

<svelte:element
	this={href ? 'a' : 'button'}
	{...href ? { href } : { type }}
	class="btn {variant}"
	class:icon
	data-variant={variant}
	{...rest}
>
	{@render children()}
</svelte:element>

<style>
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		height: 32px;
		padding: 0 14px;
		border: 0;
		border-radius: var(--radius);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 500;
		cursor: pointer;
	}
	a.btn {
		text-decoration: none;
	}
	.icon {
		width: 32px;
		padding: 0;
		border: 1px solid var(--border);
	}
	.btn:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.primary {
		background: var(--primary);
		color: var(--on-primary);
	}
	.primary:hover:not(:disabled) {
		filter: brightness(1.08);
	}
	.secondary {
		background: var(--surface-2);
		color: var(--text);
	}
	.secondary:hover:not(:disabled) {
		background: var(--border);
	}
	.ghost {
		background: transparent;
		color: var(--muted);
	}
	.ghost:hover:not(:disabled) {
		background: var(--surface-2);
		color: var(--text);
	}
	.danger {
		background: color-mix(in srgb, var(--danger) 14%, transparent);
		color: var(--danger);
	}
	.danger:hover:not(:disabled) {
		background: color-mix(in srgb, var(--danger) 22%, transparent);
	}
</style>
