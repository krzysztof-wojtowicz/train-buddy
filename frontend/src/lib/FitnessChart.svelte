<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { loadRange } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line as smooth, zoomTo, touch } from './chart-style';
	import type { LoadDay, PlanDay } from './api';

	const HEIGHT = 200;

	let {
		days,
		projection = [],
		onhover
	}: {
		days: LoadDay[];
		projection?: PlanDay[];
		onhover?: (date: string | null) => void;
	} = $props();
	let wrap: HTMLDivElement;

	// the container's height, so the chart fills a stretched card
	const size = () => ({ width: wrap.clientWidth, height: Math.max(HEIGHT, wrap.clientHeight) });

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	let plot: uPlot | undefined;
	let primed = false;
	// Past days then projected ones; the dashed series start at today's done values so the lines join.
	const build = (): uPlot.AlignedData => {
		const all = [...days, ...projection];
		const today = days.length - 1;
		const done = (k: 'ctl' | 'atl' | 'tsb') => all.map((d, i) => (i > today ? null : d[k]));
		const ahead = (k: 'ctl' | 'atl' | 'tsb') => all.map((d, i) => (i < today ? null : d[k]));
		return [
			all.map((d) => Date.parse(`${d.date}T12:00:00Z`) / 1000),
			done('ctl'),
			done('atl'),
			done('tsb'),
			ahead('ctl'),
			ahead('atl'),
			ahead('tsb'),
			all.map((d, i) => (i > today ? null : d.load))
		];
	};

	// One plot for the chart's lifetime; a range change zooms instead of rebuilding (design D9).
	$effect(() => {
		const line = (label: string, color: string, dash?: number[]): uPlot.Series =>
			smooth(token(color), { label, dash });
		// the date from the plot's own data: during a zoom it still holds the previous range
		const report = (u: uPlot) => {
			const t = u.cursor.idx == null ? undefined : u.data[0][u.cursor.idx];
			onhover?.(t == null ? null : new Date(t * 1000).toISOString().slice(0, 10));
		};
		const p = new uPlot(
			{
				...size(),
				cursor: cursor(),
				plugins: [touch()],
				legend: { show: false },
				hooks: { setCursor: [report], setData: [report] },
				scales: { x: {}, y: {}, load: { range: loadRange } },
				axes: [dateAxis({ size: 28 }), axis({ size: 45 }), { show: false, scale: 'load' }],
				series: [
					dateSeries(),
					line('Fitness', '--chart-fitness'),
					line('Fatigue', '--chart-fatigue'),
					line('Form', '--chart-form'),
					line('Projected fitness', '--chart-fitness', [6, 5]),
					line('Projected fatigue', '--chart-fatigue', [6, 5]),
					line('Projected form', '--chart-form', [6, 5]),
					{
						label: 'Load',
						scale: 'load',
						fill: token('--chart-load'),
						stroke: token('--chart-load'),
						paths: uPlot.paths.bars!({ size: [0.6, 20] }),
						points: { show: false }
					}
				]
			},
			untrack(build),
			wrap
		);
		plot = p;
		const ro = new ResizeObserver(() => p.setSize(size()));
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

<div class="chart"><div bind:this={wrap} class="plot"></div></div>

<style>
	/* the plot is out of flow: its own height never feeds back into the card's */
	.plot {
		position: absolute;
		inset: 0;
	}
	.chart {
		position: relative;
		flex: 1;
		min-height: 200px;
		min-width: 0;
		color: var(--muted);
	}
</style>
