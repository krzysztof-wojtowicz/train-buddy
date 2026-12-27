<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { bandRange, barRange, dayPad, dayStart, isolated, paddedRange } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line, zoomTo, touch } from './chart-style';

	let {
		dates,
		values,
		label,
		height = 120,
		average,
		band,
		color = '--primary',
		kind = 'line',
		format = (v: number) => v.toFixed(1)
	}: {
		dates: string[];
		values: (number | null)[];
		label: string;
		height?: number;
		average?: (number | null)[];
		band?: { low: number; high: number };
		/** Token name of the series color. */
		color?: string;
		kind?: 'line' | 'bars';
		format?: (v: number) => string;
	} = $props();
	let wrap: HTMLDivElement;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	// Presence only: a new array or band object zooms, but a band appearing or vanishing rebuilds.
	const withAverage = $derived(average !== undefined);
	const withBand = $derived(band !== undefined);
	// a derived string, so a parent re-creating the same label does not rebuild the plot
	const name = $derived(label);
	let plot: uPlot | undefined;
	let primed = false;
	const build = (): uPlot.AlignedData => [
		dates.map(dayStart),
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
				plugins: [touch()],
				scales:
					kind === 'bars'
						? { x: { range: dayPad }, y: { range: barRange } }
						: {
								y: {
									range: (u, min, max) =>
										band ? bandRange(min, max, band) : paddedRange(u, min, max)
								}
							},
				hooks: {
					// The normal band sits behind everything; it is fixed, so it is not part of the data.
					drawClear: withBand
						? [
								(u) => {
									if (!band) return;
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
					kind === 'bars'
						? {
								label: name,
								stroke: token(color),
								fill: token(color),
								paths: uPlot.paths.bars!({ size: [0.6, 100] }),
								points: { show: false },
								value: (_u, v) => (v == null ? '–' : format(v))
							}
						: line(token(color), {
								label: name,
								spanGaps: false,
								points: {
									show: true,
									size: 5,
									filter: (u) => isolated(u.data[1] as (number | null)[])
								},
								value: (_u, v) => (v == null ? '–' : format(v))
							}),
					...(withAverage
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
