<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { axis, cursor, line } from './chart-style';
	import { formatClock } from './locale';
	import { formatValue, type Series } from './streams';
	import Num from './ui/Num.svelte';

	const HEIGHT = 80;

	let {
		x,
		series,
		average,
		index,
		oncursor
	}: {
		x: number[];
		series: Series;
		average: number | null;
		index: number | null;
		oncursor: (index: number | null) => void;
	} = $props();

	let wrap: HTMLDivElement;

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	const unit = $derived(` ${series.unit}`);
	const at = $derived(index === null ? null : (series.values[index] ?? null));

	$effect(() => {
		const key = uPlot.sync('activity').key; // shared with the combined chart (design D14)
		const pace = series.unit === 'min/km';
		const plot = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				legend: { show: false },
				cursor: cursor({ sync: { key } }),
				scales: {
					x: { time: false },
					// pace: faster at the top, and the range fits the data instead of starting at 0
					y: pace ? { dir: -1, range: (_u, min, max) => [min, max] } : {}
				},
				axes: [
					axis({ show: false, values: (_u, vals) => vals.map(formatClock) }),
					axis({ size: 44, values: (_u, vals) => vals.map((v) => formatValue(series, v)) })
				],
				series: [{}, line(token('--accent'))],
				hooks: { setCursor: [(u) => oncursor(u.cursor.idx ?? null)] }
			},
			[x, series.values],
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

<figure>
	<figcaption>
		<span class="name">{series.label}</span>
		<Num value={average === null ? '–' : formatValue(series, average) + unit} />
		{#if at !== null}<span class="at"><Num value={formatValue(series, at) + unit} /></span>{/if}
	</figcaption>
	<div bind:this={wrap}></div>
</figure>

<style>
	figure {
		margin: 0;
		color: var(--muted);
	}
	figcaption {
		display: flex;
		gap: var(--space-2);
		align-items: baseline;
		font-size: var(--text-sm);
	}
	.name {
		color: var(--text);
	}
	.at {
		margin-left: auto;
		color: var(--accent);
	}
</style>
