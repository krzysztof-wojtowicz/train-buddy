<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { loadRange } from './chart-scales';
	import type { LoadDay } from './api';

	const HEIGHT = 260;

	let { days }: { days: LoadDay[] } = $props();
	let wrap: HTMLDivElement;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	$effect(() => {
		const muted = token('--text-muted');
		const grid = { stroke: token('--border'), width: 1 };
		const line = (label: string, color: string): uPlot.Series => ({
			label,
			stroke: token(color),
			width: 1.5,
			value: (_u, v) => (v == null ? '–' : v.toFixed(1))
		});
		const data: uPlot.AlignedData = [
			days.map((d) => Date.parse(`${d.date}T12:00:00Z`) / 1000),
			days.map((d) => d.ctl),
			days.map((d) => d.atl),
			days.map((d) => d.tsb),
			days.map((d) => d.load)
		];
		const plot = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				cursor: { drag: { x: false, y: false } },
				scales: { x: {}, y: {}, load: { range: loadRange } },
				axes: [
					{ stroke: muted, grid },
					{ stroke: muted, grid, size: 45 },
					{ show: false, scale: 'load' }
				],
				series: [
					{ label: 'Date' },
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
			data,
			wrap
		);
		const ro = new ResizeObserver(() => plot.setSize({ width: wrap.clientWidth, height: HEIGHT }));
		ro.observe(wrap);
		return () => {
			ro.disconnect();
			plot.destroy();
		};
	});
</script>

<div bind:this={wrap} class="chart"></div>

<style>
	.chart {
		color: var(--text-muted);
	}
</style>
