<script lang="ts">
	// Chip that shows or hides one chart metric; `value` is the reading under the cursor.
	let {
		label,
		color,
		on,
		value = '',
		ontoggle
	}: { label: string; color: string; on: boolean; value?: string; ontoggle: () => void } = $props();
</script>

<button type="button" aria-pressed={on} style:--c={color} onclick={ontoggle}>
	<span class="dot"></span>
	{label}
	{#if on}<span class="val">{value}</span>{/if}
</button>

<style>
	button {
		display: inline-flex;
		gap: var(--space-1);
		align-items: center;
		padding: 4px 10px;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: transparent;
		color: var(--muted);
		font: inherit;
		font-size: var(--text-sm);
		cursor: pointer;
	}
	button[aria-pressed='true'] {
		border-color: var(--c);
		color: var(--text);
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--c);
		opacity: 0.4;
	}
	button[aria-pressed='true'] .dot {
		opacity: 1;
	}
	.val {
		font-family: var(--font-mono);
		color: var(--c);
		min-width: 5ch; /* reserved so hovering the chart never resizes the chip */
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	button:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
</style>
