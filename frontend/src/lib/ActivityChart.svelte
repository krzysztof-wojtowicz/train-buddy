<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import type { Streams } from './api';
	import { axis, cursor, line } from './chart-style';
	import { formatClock } from './locale';
	import { distanceAxis, mainSeries, timeAxis, type Series } from './streams';
	import MetricToggle from './ui/MetricToggle.svelte';
	import Segmented from './ui/Segmented.svelte';

	const HEIGHT = 220;
	const COLOR: Record<string, string> = {
		heartrate: '--metric-hr',
		velocity: '--metric-speed',
		watts: '--metric-power',
		altitude: '--metric-elevation'
	};

	let {
		streams,
		family,
		mode = $bindable('time'),
		oncursor
	}: {
		streams: Streams;
		family: string;
		mode?: string | null;
		oncursor: (index: number | null) => void;
	} = $props();

	let wrap: HTMLDivElement;
	let shown = $state(['heartrate', 'velocity']);
	let idx = $state<number | null>(null);

	const all = $derived(mainSeries(streams, family));
	const km = $derived(distanceAxis(streams));
	const visible = $derived(all.filter((s) => shown.includes(s.key)));
	const x = $derived(mode === 'distance' && km ? km : timeAxis(streams));

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	const isPace = (s: Series) => s.unit === 'min/km';
	const fmt = (s: Series, v: number | null) =>
		v == null ? '–' : isPace(s) ? formatClock(v) : String(Math.round(v));
	const toggle = (key: string) =>
		(shown = shown.includes(key) ? shown.filter((k) => k !== key) : [...shown, key]);

	$effect(() => {
		const key = uPlot.sync('activity').key; // one shared cursor across all charts (design D14)
		const xKm = mode === 'distance' && !!km;
		// elevation first, so it sits behind the lines; the axes follow the fixed order of `visible`
		const drawn = [...visible].sort((a, b) => +(b.key === 'altitude') - +(a.key === 'altitude'));
		const plot = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				legend: { show: false },
				cursor: cursor({ sync: { key } }),
				scales: {
					x: { time: false },
					// pace: faster at the top, and the range fits the data instead of starting at 0
					...Object.fromEntries(
						drawn.map((s) => [
							s.key,
							isPace(s)
								? { dir: -1, range: (_u: uPlot, min: number, max: number) => [min, max] }
								: {}
						])
					)
				},
				axes: [
					axis({
						values: (_u, vals) => vals.map((v) => (xKm ? `${+v.toFixed(2)} km` : formatClock(v)))
					}),
					...drawn.map((s) => {
						const rank = visible.indexOf(s);
						return axis({
							scale: s.key,
							show: rank < 2,
							side: rank === 0 ? 3 : 1,
							size: 50,
							stroke: token(COLOR[s.key]),
							values: (_u, vals) => vals.map((v) => fmt(s, v))
						});
					})
				],
				series: [
					{ label: xKm ? 'Distance' : 'Time' },
					...drawn.map((s) =>
						line(token(COLOR[s.key]), {
							label: `${s.label} (${s.unit})`,
							scale: s.key,
							...(s.key === 'altitude' && { fill: token('--metric-elevation-fill') })
						})
					)
				],
				hooks: {
					setCursor: [
						(u) => {
							idx = u.cursor.idx ?? null;
							oncursor(idx);
						}
					]
				}
			},
			[x, ...drawn.map((s) => s.values)],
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

<div class="bar">
	{#each all as s (s.key)}
		<MetricToggle
			label={s.label}
			color="var({COLOR[s.key]})"
			on={shown.includes(s.key)}
			value={idx === null ? '' : fmt(s, s.values[idx] ?? null)}
			ontoggle={() => toggle(s.key)}
		/>
	{/each}
	{#if km}
		<Segmented
			label="X axis"
			options={[
				{ value: 'time', label: 'Time' },
				{ value: 'distance', label: 'Distance' }
			]}
			bind:value={mode}
		/>
	{/if}
</div>
<div bind:this={wrap} class="plot"></div>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		align-items: center;
		margin-bottom: var(--space-2);
	}
	.plot {
		color: var(--muted);
	}
</style>
