<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { dayPad, dayStart } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line, zoomTo, touch } from './chart-style';
	import { sleepTone } from './form';
	import { formatDuration } from './locale';

	let {
		dates,
		hours,
		scores,
		average,
		height = 200
	}: {
		dates: string[];
		hours: (number | null)[];
		scores: (number | null)[];
		average: (number | null)[];
		height?: number;
	} = $props();
	let wrap: HTMLDivElement;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	let plot: uPlot | undefined;
	let primed = false;
	const build = (): uPlot.AlignedData => [dates.map(dayStart), hours, scores, average];
	const hoursText = (_u: uPlot, v: number | null) => (v == null ? '–' : formatDuration(v * 3600));

	// Same single-plot, zoom-on-change lifecycle as WellnessChart (design D14).
	$effect(() => {
		const sleep = token('--metric-sleep');
		const p = new uPlot(
			{
				width: wrap.clientWidth,
				height,
				cursor: cursor(),
				plugins: [touch()],
				scales: {
					x: { range: dayPad },
					y: { range: (_u, _min, max) => [0, max > 0 ? max * 1.1 : 1] },
					score: { range: [0, 100] }
				},
				axes: [
					dateAxis(),
					axis({ size: 45, values: (_u, s) => s.map((v) => `${v} h`) }),
					axis({ scale: 'score', side: 1, size: 40 })
				],
				series: [
					dateSeries(),
					{
						label: 'Sleep',
						stroke: sleep,
						fill: sleep,
						paths: uPlot.paths.bars!({ size: [0.4, 100], align: -1 }),
						points: { show: false },
						value: hoursText
					},
					{
						label: 'Score',
						scale: 'score',
						stroke: 'transparent',
						width: 0,
						paths: uPlot.paths.bars!({
							size: [0.4, 100],
							align: 1,
							disp: {
								fill: {
									unit: 3,
									// one color per bar, from the sleep score rule
									values: (u, _i, i0, i1) =>
										Array.from({ length: i1 - i0 + 1 }, (_, k) => {
											const v = u.data[2][i0 + k];
											return v == null ? 'transparent' : token(sleepTone(v));
										})
								}
							}
						}),
						points: { show: false },
						value: (_u, v) => (v == null ? '–' : String(Math.round(v)))
					},
					line(token('--muted'), {
						label: '7-day average',
						width: 1.5,
						spanGaps: false,
						value: hoursText
					})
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
	/* a score is short, so its column is too and the three entries fit a phone */
	.chart :global(.u-series:nth-child(3)) {
		min-width: 4rem;
	}
	/* the Score bars take their tone from the score, so the marker shows all three tones */
	.chart :global(.u-series:nth-child(3) .u-marker) {
		border-color: var(--success) var(--success) var(--warning) var(--danger) !important;
	}
</style>
