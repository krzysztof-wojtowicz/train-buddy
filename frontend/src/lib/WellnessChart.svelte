<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { isolated, paddedRange } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line, zoomTo } from './chart-style';

	let {
		dates,
		values,
		label,
		height = 120,
		average,
		band,
		format = (v: number) => v.toFixed(1)
	}: {
		dates: string[];
		values: (number | null)[];
		label: string;
		height?: number;
		average?: (number | null)[];
		band?: { low: number; high: number };
		format?: (v: number) => string;
	} = $props();
	let wrap: HTMLDivElement;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	let plot: uPlot | undefined;
	let primed = false;
	const build = (): uPlot.AlignedData => [
		dates.map((d) => Date.parse(`${d}T12:00:00Z`) / 1000),
		values,
		...(average ? [average] : [])
	];

	// One plot for the chart's lifetime; a range change zooms instead of rebuilding (design D9).
	$effect(() => {
		const p = new uPlot(
			{
				width: wrap.clientWidth,
				height,
				cursor: cursor(),
				scales: { y: { range: paddedRange } },
				hooks: {
					// The normal band sits behind everything; it is fixed, so it is not part of the data.
					drawClear: band
						? [
								(u) => {
									const [top, bottom] = [band.high, band.low].map((v) => u.valToPos(v, 'y', true));
									u.ctx.fillStyle = token('--surface-2');
									u.ctx.fillRect(u.bbox.left, top, u.bbox.width, bottom - top);
								}
							]
						: []
				},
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
						value: (_u, v) => (v == null ? '–' : format(v))
					}),
					...(average
						? [
								line(token('--muted'), {
									label: '7-day average',
									width: 1.5,
									spanGaps: false,
									value: (_u: uPlot, v: number | null) => (v == null ? '–' : format(v))
								})
							]
						: [])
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

<style>
	.chart {
		min-width: 0;
		color: var(--muted);
	}
</style>
