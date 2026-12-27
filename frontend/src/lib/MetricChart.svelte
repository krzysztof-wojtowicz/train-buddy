<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { axis, cursor, dots, line, touch } from './chart-style';
	import { formatClock } from './locale';
	import { BANDS, band, formatValue, isBanded, type Series } from './streams';
	import Num from './ui/Num.svelte';

	const HEIGHT = 130;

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
		// Banded metrics become one points-only series per band, so uPlot draws the colors (design D15).
		const drawn = isBanded(series.key)
			? BANDS.map((b) => ({
					style: dots(token(`--band-${b}`)),
					values: series.values.map((v) => (band(series.key, v) === b ? v : null))
				}))
			: [
					{
						style: (series.draw === 'dots' ? dots : line)(token(series.color)),
						values: series.values
					}
				];
		const pace = series.unit === 'min/km';
		const plot = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				legend: { show: false },
				cursor: cursor({ sync: { key } }),
				plugins: [touch()],
				scales: {
					x: { time: false },
					// pace: faster at the top, and the range fits the data instead of starting at 0
					y: pace ? { dir: -1, range: (_u, min, max) => [min, max] } : {}
				},
				axes: [
					axis({ show: false, values: (_u, vals) => vals.map(formatClock) }),
					axis({ size: 44, values: (_u, vals) => vals.map((v) => formatValue(series, v)) })
				],
				series: [{}, ...drawn.map((d) => d.style)],
				hooks: { setCursor: [(u) => oncursor(u.cursor.idx ?? null)] }
			},
			[x, ...drawn.map((d) => d.values)],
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
		<span class="value">
			<Num
				value={at === null && average === null ? '–' : formatValue(series, at ?? average) + unit}
			/>
		</span>
	</figcaption>
	<div bind:this={wrap} class="plot"></div>
</figure>

<style>
	figure {
		margin: 0;
		padding: var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		color: var(--muted);
	}
	figcaption {
		display: flex;
		gap: var(--space-2);
		align-items: baseline;
		white-space: nowrap;
		font-size: var(--text-sm);
	}
	.name {
		color: var(--text);
	}
	/* fixed width: the value changing while hovering never moves the heading */
	.value {
		margin-left: auto;
		min-width: 12ch;
		text-align: right;
	}
	.plot {
		height: 130px; /* keeps the page length while the plot is rebuilt */
	}
</style>
