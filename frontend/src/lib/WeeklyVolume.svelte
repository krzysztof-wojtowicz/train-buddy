<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { StatsGroup } from './api';
	import { finger } from './finger';
	import { GROUPS } from './form';
	import { formatDistance, formatDuration } from './locale';
	import { ms } from './motion';
	import { labelStep, type Bar } from './stats';
	import Card from './ui/Card.svelte';
	import Num from './ui/Num.svelte';
	import Segmented from './ui/Segmented.svelte';
	import Skeleton from './ui/Skeleton.svelte';

	let { bars, daily = false }: { bars: Bar[] | null; daily?: boolean } = $props();
	const title = $derived(daily ? 'Daily volume' : 'Weekly volume');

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
	let width = $state(0); // of the axis
	const LABEL_WIDTH = 18; // one rotated line of --text-sm

	const chart = $derived.by(() => {
		const { pick, fmt } = METRICS[metric];
		const list = (bars ?? []).map(({ start, label, groups }) => {
			const segs = groups.map((g) => ({ group: g.group, v: pick(g) })).filter((s) => s.v > 0);
			return { start, label, segs, total: segs.reduce((a, s) => a + s.v, 0) };
		});
		const max = Math.max(...list.map((b) => b.total), 0);
		return { list, max, fmt };
	});
	// days are labelled upright, and there are at most seven
	const step = $derived(daily ? 1 : labelStep(chart.list.length, LABEL_WIDTH, width));
	const tip = $derived(chart.list.find((b) => b.start === shown));

	// the bars share the width equally, so the finger's x names one
	const pick = (e: PointerEvent) => {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const i = Math.floor(((e.clientX - r.left) / r.width) * chart.list.length);
		shown = chart.list[Math.min(Math.max(i, 0), chart.list.length - 1)]?.start ?? null;
	};
</script>

<Card>
	<div class="head">
		<h2>{title}</h2>
		<Segmented
			label="Volume"
			options={Object.entries(METRICS).map(([value, m]) => ({ value, label: m.label }))}
			bind:value={() => metric, (v) => v && (metric = v)}
		/>
	</div>
	{#if bars === null}
		<Skeleton h="10rem" />
	{:else}
		<div class="tip" role="tooltip">
			{#if tip}
				<strong>{tip.label}</strong>
				{#each tip.segs as s (s.group)}
					<span>
						<i style:background="var({GROUPS[s.group].color})"></i>
						<Num value="{GROUPS[s.group].label} {chart.fmt(s.v)}" />
					</span>
				{/each}
			{/if}
		</div>
		<div
			class="chart"
			role="group"
			aria-label={title}
			use:finger={{ pick, clear: () => (shown = null) }}
		>
			{#each chart.list as b, i (b.start)}
				<button
					type="button"
					class="col"
					style:left="{(100 * i) / chart.list.length}%"
					style:width="{100 / chart.list.length}%"
					in:fade={{ duration: ms() }}
					out:fade={{ duration: ms() }}
					aria-label={daily ? b.label : `Week of ${b.label}`}
					onpointerenter={(e) => e.pointerType !== 'touch' && (shown = b.start)}
					onpointerleave={(e) => e.pointerType !== 'touch' && (shown = null)}
					onfocus={() => (shown = b.start)}
					onblur={() => (shown = null)}
					onclick={() => (shown = b.start)}
				>
					<span class="bar" style:height="{chart.max ? (b.total / chart.max) * 100 : 0}%">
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
		<!-- every bar keeps its label element; only every step-th shows, counted from the newest -->
		<div class="axis" aria-hidden="true" bind:clientWidth={width}>
			{#each chart.list as b, i (b.start)}
				<span
					class="lab"
					class:daily
					class:skip={(chart.list.length - 1 - i) % step !== 0}
					style:left="{(100 * i) / chart.list.length}%"
					style:width="{100 / chart.list.length}%"
					in:fade={{ duration: ms() }}
					out:fade={{ duration: ms() }}
				>
					{#if daily}
						{@const [weekday, day, month] = b.label.split(/\s/)}
						<!-- always two lines; a narrow bar drops the month, which its name and tooltip keep -->
						{weekday}
						<span class="date">{day}<span class="month">{`\u00a0${month}`}</span></span>
					{:else}
						{b.label}
					{/if}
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
		touch-action: pan-y;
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
	/* centred on its bar, also where the bar is narrower than the text */
	.lab:not(.daily) {
		display: flex;
		align-items: center;
	}
	/* a week of days has room for upright labels */
	.daily {
		writing-mode: horizontal-tb;
		transform: none;
		white-space: normal;
		text-align: center;
		container-type: inline-size;
	}
	@container (max-width: 3.5rem) {
		.month {
			display: none;
		}
	}
	.date {
		display: block;
		white-space: nowrap;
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
