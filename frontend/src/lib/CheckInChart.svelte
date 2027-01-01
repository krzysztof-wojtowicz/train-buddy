<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import type { CheckIn } from './api';
	import { dayPad, dayStart, isolated } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line, zoomTo, touch } from './chart-style';
	import { rolling7 } from './metrics';

	let {
		dates,
		rows,
		height = 200,
		onday
	}: {
		dates: string[];
		/** One per date; undefined where the day has no check-in. */
		rows: (CheckIn | undefined)[];
		height?: number;
		/** The index of the day under the cursor, null without one. */
		onday?: (i: number | null) => void;
	} = $props();
	let wrap: HTMLDivElement;

	// Answers are whole numbers and overlap, so each line has its own small shift.
	const LINES = [
		{ key: 'energy', label: 'Energy', color: '--chart-3', shift: 0.1 },
		{ key: 'soreness', label: 'Soreness', color: '--chart-1', shift: 0.035 },
		{ key: 'stress', label: 'Stress', color: '--chart-5', shift: -0.035 },
		{ key: 'mood', label: 'Mood', color: '--chart-4', shift: -0.1 }
	] as const;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	const long = $derived(dates.length > 31);
	let plot: uPlot | undefined;
	let primed = false;
	const build = (): uPlot.AlignedData => [
		dates.map(dayStart),
		...LINES.map(({ key, shift }) => {
			const values = rows.map((r) => r?.[key] ?? null);
			return long ? rolling7(values) : values.map((v) => (v === null ? null : v + shift));
		})
	];

	// Same single-plot, zoom-on-change lifecycle as WellnessChart (design D9).
	$effect(() => {
		const p = new uPlot(
			{
				width: wrap.clientWidth,
				height,
				cursor: cursor(),
				plugins: [touch()],
				hooks: { setCursor: [(u) => onday?.(u.cursor.idx ?? null)] },
				// room for the shifted lines at either end of the 1 to 5 scale
				scales: { x: { range: dayPad }, y: { range: [0.8, 5.2] } },
				axes: [dateAxis(), axis({ size: 45, splits: () => [1, 2, 3, 4, 5] })],
				series: [
					dateSeries(),
					...LINES.map(({ label, color }) =>
						line(token(color), {
							label,
							spanGaps: false,
							points: {
								show: true,
								size: 5,
								filter: (u, i) => isolated(u.data[i] as (number | null)[])
							},
							// rounding undoes the shift, so the legend shows the true answer
							value: (_u, v) => (v == null ? '–' : long ? v.toFixed(1) : String(Math.round(v)))
						})
					)
				]
			},
			untrack(build),
			wrap
		);
		plot = p;
		const ro = new ResizeObserver(() => p.setSize({ width: wrap.clientWidth, height }));
		ro.observe(wrap);
		return () => {
			ro.disconnect();
			p.destroy();
			plot = undefined;
		};
	});

	$effect(() => {
		const data = build();
		const cancel = primed ? zoomTo(plot!, data) : undefined;
		primed = true;
		return cancel;
	});
</script>

<div bind:this={wrap} class="chart"></div>
{#if long}<small>7-day averages</small>{/if}

<style>
	.chart {
		min-width: 0;
		color: var(--muted);
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
