<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Props = HTMLButtonAttributes & {
		href?: string; // renders a link with the look of a button
		variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
		children: Snippet;
	};
	let { variant = 'secondary', type = 'button', children, ...rest }: Props = $props();
</script>

<svelte:element
	this={rest.href ? 'a' : 'button'}
	type={rest.href ? undefined : type}
	class="btn {variant}"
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
		text-decoration: none;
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
	@media (hover: hover) {
		.primary:hover:not(:disabled) {
			filter: brightness(1.08);
		}
	}
	.secondary {
		background: var(--surface-2);
		color: var(--text);
	}
	@media (hover: hover) {
		.secondary:hover:not(:disabled) {
			background: var(--border);
		}
	}
	.ghost {
		background: transparent;
		color: var(--muted);
	}
	@media (hover: hover) {
		.ghost:hover:not(:disabled) {
			background: var(--surface-2);
			color: var(--text);
		}
	}
	.danger {
		background: color-mix(in srgb, var(--danger) 14%, transparent);
		color: var(--danger);
	}
	@media (hover: hover) {
		.danger:hover:not(:disabled) {
			background: color-mix(in srgb, var(--danger) 22%, transparent);
		}
	}
	/* app-shell / Reference devices: primary touch targets on a phone, upright or on its side */
	@media (max-width: 767px), (max-height: 480px) {
		.primary {
			height: 44px;
		}
	}
</style>
