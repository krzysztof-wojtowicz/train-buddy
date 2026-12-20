<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { isolated, paddedRange } from './chart-scales';

	const HEIGHT = 120;

	let {
		dates,
		values,
		label,
		unit
	}: { dates: string[]; values: (number | null)[]; label: string; unit: string } = $props();
	let wrap: HTMLDivElement;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	$effect(() => {
		const grid = { stroke: token('--border'), width: 1 };
		const muted = token('--text-muted');
		const plot = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				cursor: { drag: { x: false, y: false } },
				scales: { y: { range: paddedRange } },
				axes: [
					{ stroke: muted, grid },
					{ stroke: muted, grid, size: 45 }
				],
				series: [
					{ label: 'Date' },
					{
						label: `${label} (${unit})`,
						stroke: token('--accent'),
						width: 1.5,
						spanGaps: false,
						points: { show: true, size: 4, filter: () => isolated(values) },
						value: (_u, v) => (v == null ? '–' : v.toFixed(1))
					}
				]
			},
			[dates.map((d) => Date.parse(`${d}T12:00:00Z`) / 1000), values],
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
