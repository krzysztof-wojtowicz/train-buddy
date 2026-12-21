<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { isolated, paddedRange } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line, reveal } from './chart-style';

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
		const plot = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				cursor: cursor(),
				scales: { y: { range: paddedRange } },
				axes: [dateAxis(), axis({ size: 45 })],
				series: [
					dateSeries(),
					line(token('--primary'), {
						label: `${label} (${unit})`,
						spanGaps: false,
						points: { show: true, size: 5, filter: () => isolated(values) },
						value: (_u, v) => (v == null ? '–' : v.toFixed(1))
					})
				]
			},
			[dates.map((d) => Date.parse(`${d}T12:00:00Z`) / 1000), values],
			wrap
		);
		reveal(wrap);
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
		color: var(--muted);
	}
</style>
