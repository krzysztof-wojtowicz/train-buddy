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
     drawn from data-t: a placeholder has no DOM text. -->
{#if !recovery}
	<Card class="recovery-skeleton" aria-busy="true">
		<small data-t="Recovery"></small>
		<div class="row">
			<div class="readiness"><Skeleton w="100%" h="6.75rem" /></div>
			<div class="metrics">
				{#each GHOSTS as { label, average } (label)}
					<div>
						<small class="name" data-t={label}></small>
						<div class="value ghost skeleton">&nbsp;</div>
						<small class="avg ghost skeleton" aria-hidden="true">
							<span class="long" data-t="7-day "></span><span data-t="avg "
							></span>{#each average as p, i (i)}<span class={{ num: i % 2 }} data-t={p}
								></span>{/each}
						</small>
						<small class="state ghost skeleton">&nbsp;</small>
					</div>
				{/each}
			</div>
		</div>
	</Card>
{:else}
	<Card href="/health">
		<small>Recovery</small>
		<div class="row">
			<div class="readiness">
				{#if readiness === undefined}
					<Skeleton w="100%" h="6.75rem" />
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
					<small class="name">HRV</small>
					{#if recovery.hrv === null}
						<div class="value muted">–</div>
					{:else}
						<div class="value"><Num value={int(recovery.hrv)} /> <small>ms</small></div>
					{/if}
					{#if recovery.hrv_7d !== null}
						<small class="avg">
							<span class="long">7-day&nbsp;</span>avg <Num value={int(recovery.hrv_7d)} />
						</small>
					{/if}
					{#if hrv}<small class="state" style:color="var({hrv.color})">{hrv.name}</small>{/if}
				</div>
				<div>
					<small class="name">Resting HR</small>
					{#if recovery.resting_hr === null}
						<div class="value muted">–</div>
					{:else}
						<div class="value"><Num value={int(recovery.resting_hr)} /> <small>bpm</small></div>
					{/if}
					{#if recovery.rhr_7d !== null}
						<small class="avg">
							<span class="long">7-day&nbsp;</span>avg <Num value={int(recovery.rhr_7d)} />
						</small>
					{/if}
					{#if diff !== null}
						<small class="state" style:color="var({rhrTone(diff)})">
							<Num value={diff > 0 ? `+${diff}` : String(diff)} /> vs normal
						</small>
					{/if}
				</div>
				<div>
					<small class="name">Sleep</small>
					{#if recovery.sleep === null}
						<div class="value muted">–</div>
					{:else}
						<div class="value"><Num value={formatDuration(recovery.sleep.seconds)} /></div>
					{/if}
					{#if recovery.sleep_7d_s !== null}
						<small class="avg">
							<span class="long">7-day&nbsp;</span>avg <Num
								value={formatDuration(recovery.sleep_7d_s)}
							/>
						</small>
					{/if}
					{#if recovery.sleep && recovery.sleep.score !== null}
						<small class="state" style:color="var({sleepTone(recovery.sleep.score)})">
							Score <Num value={int(recovery.sleep.score)} />
						</small>
					{/if}
				</div>
			</div>
		</div>
	</Card>
{/if}

<style>
	/* the gauge beside three lines; in a wide card four equal columns */
	:global(.card):has(> .row) {
		container-type: inline-size;
	}
	.row {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
	}
	.readiness {
		width: 9rem;
		max-width: 100%;
	}
	.metrics {
		display: grid;
		gap: var(--space-2);
	}
	.metrics > div {
		display: grid;
		grid-template: 'name value' auto 'avg state' auto / minmax(0, 1fr) auto;
		align-items: baseline;
		column-gap: var(--space-2);
		min-width: 0;
	}
	.name {
		grid-area: name;
	}
	.value {
		grid-area: value;
		justify-self: end;
	}
	.avg {
		grid-area: avg;
	}
	.state {
		grid-area: state;
		justify-self: end;
	}
	/* no room beside the state on a phone */
	@container (max-width: 35.99rem) {
		.long {
			display: none;
		}
	}
	@container (min-width: 36rem) {
		.row {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		.readiness {
			justify-self: center;
		}
		.metrics {
			grid-column: span 3;
			grid-template-columns: subgrid;
		}
		.metrics > div {
			grid-template: 'name' 'value' 'avg' 'state' / minmax(0, 1fr);
			align-content: start;
		}
		.value,
		.state {
			justify-self: start;
		}
		.value {
			font-size: var(--text-lg);
		}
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
