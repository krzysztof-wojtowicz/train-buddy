<script lang="ts">
	import type { Readiness, Recovery } from '#lib/api.js';
	import { hrvStatus, READINESS_TONES, rhrTone, sleepTone } from '#lib/form.js';
	import { formatDuration } from '#lib/locale.js';
	import Card from '#lib/ui/Card.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';

	// readiness: undefined while loading, null when the request failed
	let { recovery, readiness }: { recovery: Recovery; readiness: Readiness | null | undefined } =
		$props();

	const int = (v: number) => String(Math.round(v));
	const hrv = $derived(
		recovery.hrv === null && recovery.hrv_7d === null
			? null
			: hrvStatus(recovery.hrv_7d, recovery.hrv_range)
	);
	const diff = $derived(
		recovery.rhr_7d === null || recovery.rhr_mean_60d === null
			? null
			: Math.round(recovery.rhr_7d - recovery.rhr_mean_60d) || 0
	);
</script>

<Card href="/health">
	<small>Recovery</small>
	<div class="readiness">
		{#if readiness === undefined}
			<Skeleton w="5rem" h="2.625rem" />
		{:else}
			<span class="score">
				{#if readiness?.score != null}<Num value={String(readiness.score)} />{:else}–{/if}
			</span>
			{#if readiness?.level}
				<span style:color="var({READINESS_TONES[readiness.level]})">{readiness.level}</span>
			{/if}
			{#if readiness?.score != null && readiness.provisional}<small>Provisional</small>{/if}
		{/if}
	</div>
	<div class="metrics">
		<div>
			<small>HRV</small>
			{#if recovery.hrv === null}
				<div class="muted">–</div>
			{:else}
				<div><Num value={int(recovery.hrv)} /> <small>ms</small></div>
			{/if}
			{#if recovery.hrv_7d !== null}
				<small>7-day avg <Num value={int(recovery.hrv_7d)} /></small>
			{/if}
			{#if hrv}<small style:color="var({hrv.color})">{hrv.name}</small>{/if}
		</div>
		<div>
			<small>Resting HR</small>
			{#if recovery.resting_hr === null}
				<div class="muted">–</div>
			{:else}
				<div><Num value={int(recovery.resting_hr)} /> <small>bpm</small></div>
			{/if}
			{#if recovery.rhr_7d !== null}
				<small>7-day avg <Num value={int(recovery.rhr_7d)} /></small>
			{/if}
			{#if diff !== null}
				<small style:color="var({rhrTone(diff)})">
					<Num value={diff > 0 ? `+${diff}` : String(diff)} /> vs normal
				</small>
			{/if}
		</div>
		<div>
			<small>Sleep</small>
			{#if recovery.sleep === null}
				<div class="muted">–</div>
			{:else}
				<div><Num value={formatDuration(recovery.sleep.seconds)} /></div>
			{/if}
			{#if recovery.sleep_7d_s !== null}
				<small>7-day avg <Num value={formatDuration(recovery.sleep_7d_s)} /></small>
			{/if}
			{#if recovery.sleep && recovery.sleep.score !== null}
				<small style:color="var({sleepTone(recovery.sleep.score)})">
					Score <Num value={int(recovery.sleep.score)} />
				</small>
			{/if}
		</div>
	</div>
</Card>

<style>
	.readiness {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	.score {
		font-size: var(--text-xl);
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
