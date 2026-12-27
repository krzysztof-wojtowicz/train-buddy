<script lang="ts">
	import { tick } from 'svelte';
	import { Map, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	// MapLibre looks for its worker next to its own module, which Vite moves (dep pre-bundling,
	// chunking); point it at the worker file emitted by Vite instead.
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	import { formatPace, formatSpeed } from './locale';
	import { ms } from './motion';
	import { rampColor, STANDSTILL, trackGradient, trackRamp, type Coord } from './streams';
	import Button from './ui/Button.svelte';
	import Num from './ui/Num.svelte';
	import OptionPicker from './ui/OptionPicker.svelte';

	// OpenFreeMap: free vector tiles, no API key (design D7). Fallback dark style: 'fiord'.
	const STYLE = 'https://tiles.openfreemap.org/styles/dark';
	setWorkerUrl(workerUrl);
	const DRAW_MS = 1200;
	const CREDIT_MS = 5000;

	let {
		coords,
		bounds,
		marker,
		family,
		speed,
		heartrate,
		shown,
		onready,
		onfail
	}: {
		coords: Coord[];
		bounds: [Coord, Coord];
		marker: Coord | null;
		family: string;
		speed: (number | null)[]; // m/s, one per point of `coords`
		heartrate: (number | null)[]; // bpm, one per point of `coords`
		shown: boolean; // the page is revealed; the track draws itself from then on
		onready?: () => void;
		onfail?: () => void; // the map cannot start, e.g. without WebGL2
	} = $props();

	let el: HTMLDivElement;
	let map: Map | undefined;
	let ready = $state(false);

	const token = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	type Points = {
		type: 'FeatureCollection';
		features: {
			type: 'Feature';
			properties: object;
			geometry: { type: 'Point'; coordinates: Coord };
		}[];
	};
	const point = (c: Coord | null): Points => ({
		type: 'FeatureCollection',
		features: c
			? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }]
			: []
	});

	// gaps and standstills do not count as a recording of the metric
	const metrics = $derived(
		[
			{
				value: 'speed',
				label: family === 'run' ? 'Pace' : 'Speed',
				values: speed,
				floor: STANDSTILL,
				format: family === 'run' ? formatPace : formatSpeed
			},
			{
				value: 'heartrate',
				label: 'Heart rate',
				values: heartrate,
				floor: -Infinity,
				format: (v: number) => `${Math.round(v)} bpm`
			}
		].filter((m) => m.values.some((v) => v !== null && v >= m.floor))
	);
	let choice = $state('default');
	const metric = $derived(metrics.find((m) => m.value === choice));
	const ramp = $derived(metric ? trackRamp(coords, metric.values, metric.floor) : null);
	const stops = $derived.by((): [number, string][] => {
		if (!ramp) {
			const color = token(family ? `--sport-${family}` : '--primary');
			return [
				[0, color],
				[1, color]
			];
		}
		const colors = [token('--zone-3'), token('--zone-4'), token('--zone-6')] as const;
		return ramp.stops.map(([p, t]) => [p, rampColor(t, colors)]);
	});

	let progress = $state(0);
	$effect(() => {
		if (!ready || !shown) return;
		if (!ms()) {
			progress = 1;
			return;
		}
		let start: number | undefined;
		let id = requestAnimationFrame(function step(t) {
			start ??= t;
			progress = Math.min(1, (t - start) / DRAW_MS);
			if (progress < 1) id = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(id);
	});

	// The credit collapses to an "i" button (design D11).
	let collapsed = $state(false);
	let creditOpen = $state(false);
	let credit: HTMLDivElement;
	$effect(() => {
		if (!shown) return;
		const id = setTimeout(() => {
			// a focused link goes away, so the focus moves to the "i"
			const focused = credit.contains(document.activeElement);
			collapsed = true;
			if (focused) void tick().then(() => credit.querySelector('button')?.focus());
		}, CREDIT_MS);
		return () => clearTimeout(id);
	});

	$effect(() => {
		let m: Map;
		try {
			m = new Map({
				container: el,
				style: STYLE,
				bounds,
				fitBoundsOptions: { padding: 24 },
				attributionControl: false // the quiet credit below replaces it
			});
		} catch {
			onfail?.();
			return;
		}
		m.on('movestart', (e) => {
			if (!e.originalEvent) return; // only the user's own moves
			collapsed = true;
			creditOpen = false;
		});
		m.on('load', () => {
			m.addSource('track', {
				type: 'geojson',
				lineMetrics: true, // for line-gradient
				data: {
					type: 'Feature',
					properties: {},
					geometry: { type: 'LineString', coordinates: coords }
				}
			});
			m.addLayer({
				id: 'track',
				type: 'line',
				source: 'track',
				layout: { 'line-join': 'round', 'line-cap': 'round' },
				// colored by the gradient effect; transparent until then
				paint: { 'line-gradient': trackGradient([], 0) as never, 'line-width': 4 }
			});
			m.addSource('cursor', { type: 'geojson', data: point(null) });
			m.addLayer({
				id: 'cursor',
				type: 'circle',
				source: 'cursor',
				paint: {
					'circle-radius': 6,
					'circle-color': token('--text'),
					'circle-stroke-color': token('--bg'),
					'circle-stroke-width': 2
				}
			});
			ready = true;
			onready?.();
		});
		// a map that cannot load must never hold the page back
		m.on('error', () => onready?.());
		map = m;
		return () => {
			ready = false;
			m.remove();
		};
	});

	$effect(() => {
		const gradient = trackGradient(stops, progress);
		if (ready) map?.setPaintProperty('track', 'line-gradient', gradient as never);
	});

	$effect(() => {
		if (ready) void map?.getSource<GeoJSONSource>('cursor')?.setData(point(marker));
	});
</script>

<div class="frame">
	<div bind:this={el} class="map"></div>
	{#if metrics.length}
		<div class="key">
			{#if ramp && metric}
				<span class="legend">
					<i style:background="var(--zone-3)"></i><Num value={metric.format(ramp.low)} />
					<i style:background="var(--zone-6)"></i><Num value={metric.format(ramp.high)} />
				</span>
			{/if}
			<OptionPicker
				label="Track color"
				options={[{ value: 'default', label: 'Default' }, ...metrics]}
				value={choice}
				onpick={(v: string) => (choice = v)}
			/>
		</div>
	{/if}
	<div bind:this={credit} class="credit">
		{#if collapsed}
			<Button
				variant="ghost"
				aria-label="Map credits"
				aria-expanded={creditOpen}
				onclick={() => (creditOpen = !creditOpen)}
			>
				i
			</Button>
		{/if}
		{#if !collapsed || creditOpen}
			<p>
				&copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a>
				&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>
			</p>
		{/if}
	</div>
</div>

<style>
	.frame {
		position: relative;
	}
	.map {
		height: var(--map-h, 18rem);
		border-radius: var(--radius);
		overflow: hidden;
	}
	.key {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		left: var(--space-2);
		display: flex;
		flex-wrap: wrap-reverse;
		justify-content: flex-end;
		align-items: center;
		gap: var(--space-2);
		pointer-events: none; /* the row spans the map; only its parts take the pointer */
	}
	.key > :global(*) {
		pointer-events: auto;
	}
	.legend {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: var(--text-xs);
	}
	.legend i {
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
	}
	.credit {
		position: absolute;
		right: 0;
		bottom: 0;
		display: flex;
		flex-direction: row-reverse; /* the "i" is first for Tab, last to the eye */
		align-items: center;
	}
	.credit p {
		margin: 0 var(--space-1);
		color: var(--muted);
		font-size: var(--text-2xs);
	}
	.credit a {
		color: inherit;
	}
	/* a 24 px touch target around a tiny letter, inside the track's padding */
	.credit :global(.btn) {
		width: 24px;
		height: 24px;
		padding: 0;
		border-radius: 50%;
		font-size: var(--text-xs);
	}
</style>
