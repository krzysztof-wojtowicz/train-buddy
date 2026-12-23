<script lang="ts">
	import { MAX_TARGET_HOURS } from '#lib/season.js';
	import Segmented from './Segmented.svelte';

	let {
		label,
		value,
		onpick
	}: { label: string; value: number | null; onpick: (seconds: number | null) => void } = $props();

	const hours = $derived(Math.floor((value ?? 0) / 3600));
	const minutes = $derived(Math.round(((value ?? 0) % 3600) / 60));
	const MINUTES = [0, 15, 30, 45].map((m) => ({ value: m, label: String(m).padStart(2, '0') }));
	const set = (h: number, m: number) => onpick(h * 3600 + m * 60 || null);
</script>

<div class="picker" role="group" aria-label={label}>
	<span class="hours">
		<button
			type="button"
			aria-label="Fewer hours"
			disabled={hours <= 0}
			onclick={() => set(hours - 1, minutes)}
		>
			−
		</button>
		<output aria-label="Hours">{value === null ? 'No target' : `${hours} h`}</output>
		<button
			type="button"
			aria-label="More hours"
			disabled={hours >= MAX_TARGET_HOURS}
			onclick={() => set(hours + 1, minutes)}
		>
			+
		</button>
	</span>
	<span class="mins">
		<Segmented
			label="Minutes"
			options={MINUTES}
			bind:value={() => (value === null ? null : minutes), (m) => m !== null && set(hours, m)}
		/>
	</span>
	{#if value !== null}
		<button type="button" class="clear" aria-label="No target" onclick={() => onpick(null)}>
			×
		</button>
	{/if}
</div>

<style>
	.picker {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.hours {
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
	.hours button,
	.clear {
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
	.hours button:hover:not(:disabled),
	.clear:hover {
		background: var(--surface);
	}
	.hours button:disabled {
		color: var(--muted);
		cursor: default;
	}
	.clear {
		order: 2;
	}
	output {
		min-width: 0;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	.mins {
		order: 3;
		flex: 1 1 100%;
		min-width: 0;
	}
	.mins :global(.track) {
		display: flex;
	}
	.mins :global(.track button) {
		flex: 1;
	}
	.clear {
		color: var(--muted);
	}
</style>
