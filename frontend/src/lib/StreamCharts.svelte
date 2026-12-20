<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { formatClock } from './locale';
	import type { Series } from './streams';

	const HEIGHT = 120;

	let {
		x,
		series,
		oncursor
	}: { x: number[]; series: Series[]; oncursor: (index: number | null) => void } = $props();

	let wrap: HTMLDivElement;
	const els: HTMLDivElement[] = [];

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	$effect(() => {
		const key = uPlot.sync('activity').key; // one shared cursor across all charts (design D8)
		const muted = token('--text-muted');
		const grid = { stroke: token('--border'), width: 1 };
		const plots = series.map((s, i) => {
			const pace = s.unit === 'min/km';
			const fmt = (v: number | null) =>
				v == null ? '–' : pace ? formatClock(v) : String(Math.round(v));
			return new uPlot(
				{
					width: wrap.clientWidth,
					height: HEIGHT,
					cursor: { sync: { key }, drag: { x: false, y: false } },
					scales: {
						x: { time: false },
						// pace: faster at the top, and the range fits the data instead of starting at 0
						y: pace ? { dir: -1, range: (_u, min, max) => [min, max] } : {}
					},
					axes: [
						{ stroke: muted, grid, values: (_u, vals) => vals.map(formatClock) },
						{ stroke: muted, grid, size: 50, values: (_u, vals) => vals.map(fmt) }
					],
					series: [
						{ label: 'Time', value: (_u, v) => (v == null ? '–' : formatClock(v)) },
						{
							label: `${s.label} (${s.unit})`,
							stroke: token('--accent'),
							width: 1.5,
							value: (_u, v) => fmt(v)
						}
					],
					hooks: { setCursor: [(u) => oncursor(u.cursor.idx ?? null)] }
				},
				[x, s.values],
				els[i]
			);
		});
		const ro = new ResizeObserver(() =>
			plots.forEach((p) => p.setSize({ width: wrap.clientWidth, height: HEIGHT }))
		);
		ro.observe(wrap);
		return () => {
			ro.disconnect();
			plots.forEach((p) => p.destroy());
		};
	});
</script>

<div bind:this={wrap} class="charts">
	{#each series as s, i (s.key)}<div bind:this={els[i]}></div>{/each}
</div>

<style>
	.charts {
		color: var(--text-muted);
	}
</style>
