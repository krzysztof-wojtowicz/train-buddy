<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import type { Vo2maxHistory } from './api';
	import { breaks, dayPad, dayStart, heldAt, paddedRange } from './chart-scales';
	import { axis, cursor, dateAxis, dateSeries, line, zoomTo, touch } from './chart-style';

	let { history, height = 200 }: { history: Vo2maxHistory; height?: number } = $props();
	let wrap: HTMLDivElement;

	const MAX_GAP_DAYS = 90; // after which the gauge drops a value
	const SPORTS = [
		{ key: 'run', label: 'Running', color: '--sport-run' },
		{ key: 'ride', label: 'Cycling', color: '--sport-ride' }
	] as const;
	// Presence only: a sport appearing or leaving rebuilds the plot, other changes zoom.
	const withRun = $derived(history.run.length > 0);
	const withRide = $derived(history.ride.length > 0);
	const sports = $derived(SPORTS.filter((s) => (s.key === 'run' ? withRun : withRide)));

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	let plot: uPlot | undefined;
	let primed = false;
	// One row per day with a reading of either sport (design D3).
	const build = (): uPlot.AlignedData => {
		const dates = [...new Set([...history.run, ...history.ride].map((p) => p.date))].sort();
		return [
			dates.map(dayStart),
			...sports.map(({ key }) => {
				const byDate = new Map(history[key].map((p) => [p.date, p.value]));
				return dates.map((d) => byDate.get(d) ?? null);
			})
		];
	};
	const found = (u: uPlot, i: number) =>
		breaks(u.data[0], u.data[i] as (number | null)[], MAX_GAP_DAYS);

	// Same single-plot, zoom-on-change lifecycle as WellnessChart.
	$effect(() => {
		const p = new uPlot(
			{
				width: wrap.clientWidth,
				height,
				cursor: cursor(),
				plugins: [touch()],
				scales: { x: { range: dayPad }, y: { range: paddedRange } },
				axes: [dateAxis(), axis({ size: 45 })],
				series: [
					dateSeries(),
					...sports.map(({ label, color }) =>
						line(token(color), {
							label,
							// by time, not at each day without a reading (design D4)
							gaps: (u, i) =>
								found(u, i).gaps.map((g) => {
									const [from, to] = g.map((k) => u.valToPos(u.data[0][k], 'x', true));
									return [from, to];
								}),
							points: { show: true, size: 5, filter: (u, i) => found(u, i).alone },
							// both values at every day: the last reading up to it, else the first one
							value: (u, _v, i, at) => {
								const v = at == null ? null : heldAt(u.data[i] as (number | null)[], at);
								return v === null ? '–' : String(Math.round(v * 10) / 10);
							}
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

<style>
	.chart {
		min-width: 0;
		color: var(--muted);
	}
</style>
