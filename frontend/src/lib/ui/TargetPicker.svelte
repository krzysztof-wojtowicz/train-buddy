<script lang="ts">
	import { MAX_TARGET_S, TARGET_STEP_S, targetLabel } from '#lib/season.js';

	let {
		label,
		value,
		onpick
	}: { label: string; value: number | null; onpick: (seconds: number | null) => void } = $props();

	// Old targets off the grid (5 h 15, 30 h) are clamped, then step to the next grid point.
	const s = $derived(Math.min(value ?? 0, MAX_TARGET_S));
	const set = (v: number) => onpick(v || null);
</script>

<div class="picker" role="group" aria-label={label}>
	<span class="field">
		<button
			type="button"
			aria-label="Less time"
			disabled={s <= 0}
			onclick={() => set((Math.ceil(s / TARGET_STEP_S) - 1) * TARGET_STEP_S)}
		>
			−
		</button>
		<output aria-label="Target">{value === null ? 'Not set' : targetLabel(value)}</output>
		<button
			type="button"
			aria-label="More time"
			disabled={s >= MAX_TARGET_S}
			onclick={() => set((Math.floor(s / TARGET_STEP_S) + 1) * TARGET_STEP_S)}
		>
			+
		</button>
	</span>
	<button
		type="button"
		class="clear"
		aria-label="No target"
		onclick={() => value !== null && onpick(null)}
	>
		×
	</button>
</div>

<style>
	.picker {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.field {
		display: inline-flex;
		flex: 1;
		justify-content: space-between;
		min-width: 0;
		align-items: center;
		gap: var(--space-1);
		background: var(--surface-2);
		border-radius: var(--radius);
		padding: 2px;
	}
	button {
		flex: none;
		width: 1.75rem;
		height: 1.75rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	@media (hover: hover) {
		button:hover:not(:disabled) {
			background: var(--surface);
		}
	}
	button:disabled {
		color: var(--muted);
		cursor: default;
	}
	.clear {
		color: var(--muted);
	}
	output {
		min-width: 0;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
</style>
