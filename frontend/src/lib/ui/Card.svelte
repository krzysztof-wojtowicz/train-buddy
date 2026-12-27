<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	type Props = HTMLAnchorAttributes & {
		tag?: string; // element when there is no href; 'div' inside a <dl>
		dashed?: boolean;
		muted?: boolean;
		compact?: boolean;
		children: Snippet;
	};
	let {
		tag = 'section',
		dashed = false,
		muted = false,
		compact = false,
		class: extra,
		children,
		...rest
	}: Props = $props();
</script>

<svelte:element
	this={rest.href ? 'a' : tag}
	class={['card', { link: rest.href, dashed, muted, compact }, extra]}
	{...rest}
>
	{@render children()}
</svelte:element>

<style>
	.card {
		display: block;
		min-width: 0;
		box-sizing: border-box;
		padding: var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		color: inherit;
		text-decoration: none;
	}
	.compact {
		padding: var(--space-2);
	}
	.dashed {
		border-style: dashed;
	}
	.muted {
		color: var(--muted);
		font-style: italic;
	}
	@media (hover: hover) {
		.link:hover {
			background: var(--surface-2);
			border-color: var(--muted);
		}
	}
</style>
