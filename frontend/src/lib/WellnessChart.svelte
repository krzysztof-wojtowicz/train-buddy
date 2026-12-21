<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { isolated, paddedRange } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line, zoomTo } from './chart-style';

	const HEIGHT = 120;

	let { dates, values, label }: { dates: string[]; values: (number | null)[]; label: string } =
		$props();
	let wrap: HTMLDivElement;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	let plot: uPlot | undefined;
	let primed = false;
	const build = (): uPlot.AlignedData => [
		dates.map((d) => Date.parse(`${d}T12:00:00Z`) / 1000),
		values
	];

	// One plot for the chart's lifetime; a range change zooms instead of rebuilding (design D9).
	$effect(() => {
		const p = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				cursor: cursor(),
				scales: { y: { range: paddedRange } },
				axes: [dateAxis(), axis({ size: 45 })],
				series: [
					dateSeries(),
					line(token('--primary'), {
						label,
						spanGaps: false,
						points: {
							show: true,
							size: 5,
							filter: (u) => isolated(u.data[1] as (number | null)[])
						},
						value: (_u, v) => (v == null ? '–' : v.toFixed(1))
					})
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
