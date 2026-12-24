<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { StatsGroup, StatsWeek } from './api';
	import { GROUPS } from './form';
	import { formatDistance, formatDuration } from './locale';
	import { ms } from './motion';
	import { dayMonth } from './stats';
	import Card from './ui/Card.svelte';
	import Num from './ui/Num.svelte';
	import Segmented from './ui/Segmented.svelte';
	import Skeleton from './ui/Skeleton.svelte';

	let { weeks }: { weeks: StatsWeek[] | null } = $props();

	const METRICS = {
		time: { label: 'Time', pick: (g: StatsGroup) => g.moving_time_s, fmt: formatDuration },
		distance: {
			label: 'Distance',
			pick: (g: StatsGroup) => g.distance_m ?? 0,
			fmt: formatDistance
		},
		load: {
			label: 'Load',
			pick: (g: StatsGroup) => g.load,
			fmt: (v: number) => String(Math.round(v))
		}
	};
	let metric = $state<keyof typeof METRICS>('time');
	let shown = $state<string | null>(null);

	const bars = $derived.by(() => {
		const { pick, fmt } = METRICS[metric];
		const list = (weeks ?? []).toReversed().map((w) => {
			const segs = w.groups.map((g) => ({ group: g.group, v: pick(g) })).filter((s) => s.v > 0);
			return { start: w.week_start, segs, total: segs.reduce((a, s) => a + s.v, 0) };
		});
		const max = Math.max(...list.map((b) => b.total), 0);
		return { list, max, fmt };
	});
	const tip = $derived(bars.list.find((b) => b.start === shown));
</script>

<Card>
	<div class="head">
		<h2>Weekly volume</h2>
		<Segmented
			label="Volume"
			options={Object.entries(METRICS).map(([value, m]) => ({ value, label: m.label }))}
			bind:value={() => metric, (v) => v && (metric = v)}
		/>
	</div>
	{#if weeks === null}
		<Skeleton h="10rem" />
	{:else}
		<div class="tip" role="tooltip">
			{#if tip}
				<strong>{dayMonth(tip.start)}</strong>
				{#each tip.segs as s (s.group)}
					<span>
						<i style:background="var({GROUPS[s.group].color})"></i>
						<Num value="{GROUPS[s.group].label} {bars.fmt(s.v)}" />
					</span>
				{/each}
			{/if}
		</div>
		<div class="chart" role="group" aria-label="Weekly volume">
			{#each bars.list as b, i (b.start)}
				<button
					type="button"
					class="col"
					style:left="{(100 * i) / bars.list.length}%"
					style:width="{100 / bars.list.length}%"
					in:fade={{ duration: ms() }}
					out:fade={{ duration: ms() }}
					aria-label="Week of {dayMonth(b.start)}"
					onmouseenter={() => (shown = b.start)}
					onmouseleave={() => (shown = null)}
					onfocus={() => (shown = b.start)}
					onblur={() => (shown = null)}
					onclick={() => (shown = b.start)}
				>
					<span class="bar" style:height="{bars.max ? (b.total / bars.max) * 100 : 0}%">
						{#each b.segs as s (s.group)}
							<span
								class="seg"
								style:flex-grow={s.v}
								style:background="var({GROUPS[s.group].color})"
							></span>
						{/each}
					</span>
				</button>
			{/each}
		</div>
		<!-- every bar keeps its label; a long range shows every other one so they never overlap -->
		<div class="axis" aria-hidden="true">
			{#each bars.list as b, i (b.start)}
				<span
					class="lab"
					class:skip={bars.list.length > 26 && (bars.list.length - 1 - i) % 2 === 1}
					style:left="{(100 * i) / bars.list.length}%"
					style:width="{100 / bars.list.length}%"
					in:fade={{ duration: ms() }}
					out:fade={{ duration: ms() }}
				>
					{dayMonth(b.start)}
				</span>
			{/each}
		</div>
	{/if}
</Card>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	h2 {
		margin: 0;
	}
	.tip {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		align-items: center;
		min-height: 2.5rem;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.tip span {
		display: inline-flex;
		align-items: center;
	}
	i {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: var(--space-1);
	}
	/* bars and labels sit at left/width of their week's slot, so a range change zooms them */
	.chart {
		position: relative;
		height: 10rem;
	}
	.col {
		position: absolute;
		top: 0;
		bottom: 0;
		box-sizing: border-box;
		display: flex;
		align-items: flex-end;
		padding: 0 1px;
		border: 0;
		background: transparent;
		cursor: pointer;
	}
	.col:focus-visible {
		outline: 2px solid var(--primary);
	}
	.axis {
		position: relative;
		height: 3.4rem;
		margin-top: var(--space-1);
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.lab {
		position: absolute;
		top: 0;
		box-sizing: border-box;
		padding: 0 1px;
		writing-mode: vertical-rl;
		transform: rotate(180deg);
		white-space: nowrap;
		text-align: left;
	}
	.skip {
		visibility: hidden;
	}
	.bar {
		display: flex;
		flex-direction: column-reverse;
		width: 100%;
		border-radius: var(--radius-sm) var(--radius-sm) 0 0;
		overflow: hidden;
	}
	@media (prefers-reduced-motion: no-preference) {
		.bar {
			transition: height 300ms;
		}
		.col,
		.lab {
			transition:
				left 300ms,
				width 300ms;
		}
	}
	.seg {
		flex-basis: 0;
		min-height: 1px;
	}
</style>
