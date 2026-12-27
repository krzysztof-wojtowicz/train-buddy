<script lang="ts">
	import type { Readiness, Recovery } from '#lib/api.js';
	import { hrvStatus, READINESS_TONES, rhrTone, sleepTone } from '#lib/form.js';
	import { formatDuration } from '#lib/locale.js';
	import Card from '#lib/ui/Card.svelte';
	import Gauge from '#lib/ui/Gauge.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';

	// recovery: null draws the placeholder; readiness: undefined while loading, null when it failed
	let {
		recovery,
		readiness
	}: { recovery: Recovery | null; readiness: Readiness | null | undefined } = $props();

	// label and a sample average as long as a real one, split at its numbers as Num does
	const GHOSTS = [
		['HRV', '50'],
		['Resting HR', '50'],
		['Sleep', '7 h 10 min']
	].map(([label, average]) => ({
		label,
		average: average.replaceAll(' ', '\u00a0').split(/(\d+)/)
	}));
	const int = (v: number) => String(Math.round(v));
	const hrv = $derived(
		!recovery || (recovery.hrv === null && recovery.hrv_7d === null)
			? null
			: hrvStatus(recovery.hrv_7d, recovery.hrv_range)
	);
	const diff = $derived(
		recovery?.rhr_7d == null || recovery.rhr_mean_60d === null
			? null
			: Math.round(recovery.rhr_7d - recovery.rhr_mean_60d) || 0
	);
</script>

<!-- the card's own lines, so it wraps at the same widths and nothing below moves. The texts are
     drawn from data-t: a placeholder has no text to read or to find. -->
{#if !recovery}
	<Card class="recovery-skeleton" aria-busy="true">
		<small data-t="Recovery"></small>
		<div class="readiness"><Skeleton w="10rem" h="7.5rem" /></div>
		<div class="metrics">
			{#each GHOSTS as { label, average } (label)}
				<div>
					<small data-t={label}></small>
					<div class="ghost skeleton">&nbsp;</div>
					<small class="ghost skeleton" aria-hidden="true">
						<span data-t="7-day avg "></span>{#each average as p, i (i)}<span
								class={{ num: i % 2 }}
								data-t={p}
							></span>{/each}
					</small>
					<small class="ghost skeleton">&nbsp;</small>
				</div>
			{/each}
		</div>
	</Card>
{:else}
	<Card href="/health">
		<small>Recovery</small>
		<div class="readiness">
			{#if readiness === undefined}
				<Skeleton w="10rem" h="7.5rem" />
			{:else}
				<Gauge
					label="Readiness"
					value={readiness?.score ?? null}
					caption={readiness?.level}
					tone={readiness?.level ? READINESS_TONES[readiness.level] : undefined}
					note={readiness?.score != null && readiness.provisional ? 'Provisional' : null}
				/>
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
{/if}

<style>
	.readiness {
		display: flex;
		justify-content: center;
		margin-bottom: var(--space-2);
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
	[data-t]::before {
		content: attr(data-t);
	}
	.ghost.ghost {
		color: transparent;
		border-radius: var(--radius-sm);
	}
	small,
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
