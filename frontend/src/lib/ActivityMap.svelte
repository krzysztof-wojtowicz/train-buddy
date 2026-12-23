<script lang="ts">
	import { Map, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	// MapLibre looks for its worker next to its own module, which Vite moves (dep pre-bundling,
	// chunking); point it at the worker file emitted by Vite instead.
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	import type { Coord } from './streams';

	// OpenFreeMap: free vector tiles, no API key (design D7). Fallback dark style: 'fiord'.
	const STYLE = 'https://tiles.openfreemap.org/styles/dark';
	setWorkerUrl(workerUrl);

	let {
		coords,
		bounds,
		marker,
		family,
		onready
	}: {
		coords: Coord[];
		bounds: [Coord, Coord];
		marker: Coord | null;
		family: string;
		onready?: () => void;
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

	$effect(() => {
		const m = new Map({ container: el, style: STYLE, bounds, fitBoundsOptions: { padding: 24 } });
		m.on('load', () => {
			m.addSource('track', {
				type: 'geojson',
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
				paint: { 'line-color': token(family ? `--sport-${family}` : '--primary'), 'line-width': 4 }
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
		if (ready && family) map?.setPaintProperty('track', 'line-color', token(`--sport-${family}`));
	});

	$effect(() => {
		if (ready) void map?.getSource<GeoJSONSource>('cursor')?.setData(point(marker));
	});
</script>

<div bind:this={el} class="map"></div>

<style>
	.map {
		height: var(--map-h, 18rem);
		border-radius: var(--radius);
		overflow: hidden;
	}
</style>
