<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import type { Streams } from './api';
	import { axis, cursor, line, touch } from './chart-style';
	import { formatClock } from './locale';
	import { distanceAxis, formatValue, mainSeries, timeAxis, type Series } from './streams';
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
		marks = [],
		hover = null,
		oncursor
	}: {
		streams: Streams;
		family: string;
		mode?: string | null;
		marks?: number[]; // segment start offsets in s, drawn as vertical lines
		hover?: [number, number | null] | null; // hovered lap span in s (end null: to the last sample), shaded
		oncursor: (index: number | null) => void;
	} = $props();

	let wrap: HTMLDivElement;
	let shown = $state(['heartrate', 'velocity']);
	let idx = $state<number | null>(null);
	// plain variables: the draw hook must not subscribe, hover only redraws (no rebuild)
	let plot: uPlot | undefined;
	let shade: typeof hover = null;

	const all = $derived(mainSeries(streams, family));
	const km = $derived(distanceAxis(streams));
	const visible = $derived(all.filter((s) => shown.includes(s.key)));
	const x = $derived(mode === 'distance' && km ? km : timeAxis(streams));

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	const isPace = (s: Series) => s.unit === 'min/km';
	const toggle = (key: string) =>
		(shown = shown.includes(key) ? shown.filter((k) => k !== key) : [...shown, key]);

	$effect(() => {
		const key = uPlot.sync('activity').key; // one shared cursor across all charts (design D14)
		const xKm = mode === 'distance' && !!km;
		const starts = marks; // read here, not in the draw hook, so a change rebuilds the plot
		// elevation first, so it sits behind the lines; the axes follow the fixed order of `visible`
		const drawn = [...visible].sort((a, b) => +(b.key === 'altitude') - +(a.key === 'altitude'));
		const p = (plot = new uPlot(
			{
				width: wrap.clientWidth,
				height: HEIGHT,
				legend: { show: false },
				cursor: cursor({ sync: { key } }),
				plugins: [touch()],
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
							values: (_u, vals) => vals.map((v) => formatValue(s, v))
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
					draw: [
						(u) => {
							// a start offset maps to the first sample at or after it, on whichever axis is shown
							const raw = streams.channels.time;
							const at = (m: number) => (raw ? raw.findIndex((t) => t !== null && t >= m) : m);
							if (shade) {
								const a = at(shade[0]);
								const e = shade[1] === null ? -1 : at(shade[1]);
								const b = e < 0 ? x.length - 1 : e; // past the last sample: to the end
								if (a >= 0 && x[a] !== undefined && x[b] !== undefined) {
									const left = u.valToPos(x[a], 'x', true);
									u.ctx.save();
									u.ctx.globalAlpha = 0.2;
									u.ctx.fillStyle = token('--accent');
									u.ctx.fillRect(
										left,
										u.bbox.top,
										u.valToPos(x[b], 'x', true) - left,
										u.bbox.height
									);
									u.ctx.restore();
								}
							}
							u.ctx.save();
							u.ctx.strokeStyle = token('--border');
							u.ctx.lineWidth = 1;
							u.ctx.beginPath();
							for (const m of starts) {
								const i = at(m);
								if (i < 0 || x[i] === undefined) continue;
								const px = Math.round(u.valToPos(x[i], 'x', true)) + 0.5;
								u.ctx.moveTo(px, u.bbox.top);
								u.ctx.lineTo(px, u.bbox.top + u.bbox.height);
							}
							u.ctx.stroke();
							u.ctx.restore();
						}
					],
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
		));
		const ro = new ResizeObserver(() => p.setSize({ width: wrap.clientWidth, height: HEIGHT }));
		ro.observe(wrap);
		return () => {
			ro.disconnect();
			p.destroy();
		};
	});
	$effect(() => {
		shade = hover;
		plot?.redraw(false);
	});
</script>

<hr />
<div class="bar">
	<div class="chips">
		{#each all as s (s.key)}
			<MetricToggle
				label={s.label}
				color="var({COLOR[s.key]})"
				on={shown.includes(s.key)}
				value={idx === null ? '' : formatValue(s, s.values[idx] ?? null)}
				ontoggle={() => toggle(s.key)}
			/>
		{/each}
	</div>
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
<hr />

<style>
	hr {
		border: 0;
		border-top: 1px solid var(--border);
		margin: var(--space-4) 0;
	}
	.bar {
		display: flex;
		gap: var(--space-2);
		align-items: flex-start;
		justify-content: space-between;
		margin-bottom: var(--space-2);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.bar :global([role='group']) {
		flex: none;
	}
	.plot {
		height: 220px; /* keeps the page length while the plot is rebuilt, so an axis switch does not scroll */
		color: var(--muted);
	}
</style>
