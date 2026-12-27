<script lang="ts">
	import type { Snippet } from 'svelte';
	let { kind, children }: { kind: 'success' | 'error' | 'warning'; children: Snippet } = $props();
</script>

<p class="msg {kind}" role={kind === 'error' ? 'alert' : 'status'}>{@render children()}</p>

<style>
	.msg {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: var(--space-2) 0;
		padding: 6px 10px;
		font-size: var(--text-sm);
		border-radius: var(--radius);
		color: var(--c);
		background: color-mix(in srgb, var(--c) 12%, transparent);
	}
	.msg::before {
		content: '';
		flex: none;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--c);
	}
	.success {
		--c: var(--success);
	}
	.error {
		--c: var(--danger);
	}
	.warning {
		--c: var(--warning);
	}
</style>
