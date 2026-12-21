<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { loadRange } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line as smooth, zoomTo } from './chart-style';
	import type { LoadDay } from './api';

	const HEIGHT = 260;

	let { days }: { days: LoadDay[] } = $props();
	let wrap: HTMLDivElement;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	let plot: uPlot | undefined;
	let primed = false;
	const build = (): uPlot.AlignedData => [
		days.map((d) => Date.parse(`${d.date}T12:00:00Z`) / 1000),
		days.map((d) => d.ctl),
		days.map((d) => d.atl),
		days.map((d) => d.tsb),
		days.map((d) => d.load)
	];

	// One plot for the chart's lifetime; a range change zooms instead of rebuilding (design D9).
	$effect(() => {
		const line = (label: string, color: string): uPlot.Series =>
			smooth(token(color), {
				label,
				value: (_u, v) => (v == null ? '–' : v.toFixed(1))
			});
		const p = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				cursor: cursor(),
				scales: { x: {}, y: {}, load: { range: loadRange } },
				axes: [dateAxis(), axis({ size: 45 }), { show: false, scale: 'load' }],
				series: [
					dateSeries(),
					line('Fitness', '--chart-fitness'),
					line('Fatigue', '--chart-fatigue'),
					line('Form', '--chart-form'),
					{
						label: 'Load',
						scale: 'load',
						fill: token('--chart-load'),
						stroke: token('--chart-load'),
						paths: uPlot.paths.bars!({ size: [0.6, 20] }),
						points: { show: false },
						value: (_u, v) => (v == null ? '–' : String(Math.round(v)))
					}
				]
			},
			untrack(build),
			wrap
		);
		plot = p;
		const ro = new ResizeObserver(() => p.setSize({ width: wrap.clientWidth, height: HEIGHT }));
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

<style>
	.chart {
		min-width: 0;
		color: var(--muted);
	}
</style>
