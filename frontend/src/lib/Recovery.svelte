<script lang="ts">
	import type { Recovery } from '#lib/api.js';
	import { hrvStatus, rhrTone, sleepTone } from '#lib/form.js';
	import { formatDuration } from '#lib/locale.js';
	import Num from '#lib/ui/Num.svelte';

	let { recovery }: { recovery: Recovery } = $props();

	const hrv = $derived(
		recovery.hrv_7d === null
			? null
			: hrvStatus(recovery.hrv_7d, recovery.hrv_mean_60d, recovery.hrv_sd_60d)
	);
	const rhr = $derived(recovery.rhr_7d === null ? null : Math.round(recovery.rhr_7d));
	const diff = $derived(
		recovery.rhr_7d === null || recovery.rhr_mean_60d === null
			? null
			: Math.round(recovery.rhr_7d - recovery.rhr_mean_60d) || 0
	);
</script>

<section class="card">
	<small>Recovery</small>
	<div class="metrics">
		<div>
			<small>HRV</small>
			{#if recovery.hrv_7d === null}
				<div class="muted">–</div>
			{:else}
				<div>
					<Num value={String(Math.round(recovery.hrv_7d))} /> <small>ms</small>
					<small style:color="var({hrv!.color})">{hrv!.name}</small>
				</div>
			{/if}
		</div>
		<div>
			<small>Resting HR</small>
			{#if rhr === null}
				<div class="muted">–</div>
			{:else}
				<div>
					<Num value={String(rhr)} /> <small>bpm</small>
					{#if diff !== null}
						<small style:color="var({rhrTone(diff)})">
							<Num value={diff > 0 ? `+${diff}` : String(diff)} /> vs normal
						</small>
					{/if}
				</div>
			{/if}
		</div>
		<div>
			<small>Sleep</small>
			{#if recovery.sleep === null}
				<div class="muted">–</div>
			{:else}
				<div>
					<Num value={formatDuration(recovery.sleep.seconds)} />
					{#if recovery.sleep.score !== null}
						<small style:color="var({sleepTone(recovery.sleep.score)})">
							<Num value={String(Math.round(recovery.sleep.score))} />
						</small>
					{/if}
				</div>
			{/if}
		</div>
	</div>
</section>

<style>
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: var(--space-2) var(--space-3);
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.metrics > div {
		display: grid;
		align-content: start;
		min-width: 0;
	}
	small,
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
