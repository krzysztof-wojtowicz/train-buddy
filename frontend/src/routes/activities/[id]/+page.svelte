<script lang="ts">
	import type { Component } from 'svelte';
	import { page } from '$app/state';
	import {
		getActivity,
		getStreams,
		listSports,
		loadText,
		saveFeedback,
		setSport,
		type ActivityDetail,
		type Sport,
		type Streams
	} from '#lib/api.js';
	import {
		formatDistance,
		formatDuration,
		formatElevation,
		formatLocalStart,
		formatPace,
		formatSpeed
	} from '#lib/locale.js';
	import { chartSeries, positionAt, trackCoords, type Coord } from '#lib/streams.js';

	const FEEL = ['Very poor', 'Poor', 'Normal', 'Good', 'Very good'];

	let a = $state<ActivityDetail | null>(null);
	let sports = $state<Sport[]>([]);
	let streams = $state<Streams | null>(null);
	let failed = $state(false);
	let saveState = $state<'idle' | 'saving' | 'saved' | 'failed'>('idle');
	let rpe = $state<number | null>(null);
	let feel = $state<number | null>(null);
	let comment = $state('');
	let cursor = $state<number | null>(null);
	// Loaded on demand so maplibre-gl and uplot stay out of the list bundle (design D6).
	let MapView =
		$state<Component<{ coords: Coord[]; bounds: [Coord, Coord]; marker: Coord | null }>>();
	let Charts = $state<
		Component<{
			x: number[];
			series: ReturnType<typeof chartSeries>['series'];
			oncursor: (i: number | null) => void;
		}>
	>();

	const id = $derived(page.params.id ?? '');
	const sport = $derived(sports.find((s) => s.key === a?.sport_key));
	const family = $derived(sport?.family ?? '');
	const sportName = (key: string) => sports.find((s) => s.key === key)?.name ?? key;
	const track = $derived(streams ? trackCoords(streams) : null);
	const charts = $derived(streams ? chartSeries(streams, family) : null);
	const marker = $derived(streams && cursor !== null ? positionAt(streams, cursor) : null);

	function show(d: ActivityDetail) {
		a = d;
		rpe = d.feedback.rpe;
		feel = d.feedback.feel;
		comment = d.feedback.comment ?? '';
	}

	$effect(() => {
		const current = id;
		a = null;
		streams = null;
		saveState = 'idle';
		listSports().then(
			(s) => (sports = s),
			() => (failed = true)
		);
		getActivity(current).then(
			(d) => {
				if (current !== id) return;
				show(d);
				if (!d.has_streams) return;
				void getStreams(current).then(
					(s) => (streams = s),
					() => (failed = true)
				);
				void import('#lib/ActivityMap.svelte').then((m) => (MapView = m.default));
				void import('#lib/StreamCharts.svelte').then((m) => (Charts = m.default));
			},
			() => (failed = true)
		);
	});

	async function changeSport(key: string | null) {
		if (!a) return;
		try {
			const d = await setSport(a.id, key);
			a = { ...a, sport_key: d.sport_key, sport_overridden: d.sport_overridden };
		} catch {
			failed = true;
		}
	}

	async function save() {
		if (!a) return;
		saveState = 'saving';
		try {
			show(await saveFeedback(a.id, { rpe, feel, comment: comment.trim() || null }));
			saveState = 'saved';
		} catch {
			saveState = 'failed';
		}
	}

	const fromSource = (value: number | null, current: number | null, origin: string | null) =>
		origin === 'source' && value === current;
</script>

{#if failed}<p class="error" role="alert">Could not load the activity</p>{/if}

{#if a}
	<header>
		<h1>{a.name || sportName(a.sport_key)}</h1>
		<p class="muted">{formatLocalStart(a.start_time, a.utc_offset_s)}</p>
		{#if a.load_method !== 'none'}<p class="muted">{loadText(a.load, a.load_method)}</p>{/if}
		<label>
			Sport
			<select value={a.sport_key} onchange={(e) => changeSport(e.currentTarget.value)}>
				{#each sports as s (s.key)}<option value={s.key}>{s.name}</option>{/each}
			</select>
		</label>
		{#if a.sport_overridden}
			<span class="muted">
				Set manually ({a.external_type} maps to {sportName(a.mapped_sport_key)})
			</span>
			<button type="button" class="link" onclick={() => changeSport(null)}>
				Reset to {sportName(a.mapped_sport_key)}
			</button>
		{/if}
	</header>

	<dl>
		{#if a.distance_m}<dt>Distance</dt>
			<dd>{formatDistance(a.distance_m)}</dd>{/if}
		{#if a.moving_time_s}<dt>Moving time</dt>
			<dd>{formatDuration(a.moving_time_s)}</dd>{/if}
		{#if a.elapsed_time_s}<dt>Elapsed time</dt>
			<dd>{formatDuration(a.elapsed_time_s)}</dd>{/if}
		{#if a.distance_m && a.moving_time_s}
			{@const mps = a.distance_m / a.moving_time_s}
			{#if family === 'run'}<dt>Pace</dt>
				<dd>{formatPace(mps)}</dd>
			{:else}<dt>Speed</dt>
				<dd>{formatSpeed(mps)}</dd>{/if}
		{/if}
		{#if a.elevation_gain_m}<dt>Elevation gain</dt>
			<dd>{formatElevation(a.elevation_gain_m)}</dd>{/if}
		{#if a.avg_hr}<dt>Avg heart rate</dt>
			<dd>{Math.round(a.avg_hr)} bpm</dd>{/if}
		{#if a.max_hr}<dt>Max heart rate</dt>
			<dd>{Math.round(a.max_hr)} bpm</dd>{/if}
		{#if a.avg_power_w}<dt>Avg power</dt>
			<dd>{Math.round(a.avg_power_w)} W</dd>{/if}
	</dl>

	<form onsubmit={(e) => (e.preventDefault(), void save())}>
		<h2>Feedback</h2>
		<fieldset>
			<legend>
				RPE
				{#if fromSource(a.feedback.rpe, rpe, a.feedback.rpe_origin)}<span class="muted">
						from intervals.icu
					</span>{/if}
			</legend>
			{#each { length: 10 }, i (i)}
				<button
					type="button"
					class="pick"
					aria-pressed={rpe === i + 1}
					onclick={() => (rpe = rpe === i + 1 ? null : i + 1)}
				>
					{i + 1}
				</button>
			{/each}
		</fieldset>
		<fieldset>
			<legend>
				Feel
				{#if fromSource(a.feedback.feel, feel, a.feedback.feel_origin)}<span class="muted">
						from intervals.icu
					</span>{/if}
			</legend>
			{#each FEEL as label, i (label)}
				<button
					type="button"
					class="pick"
					aria-pressed={feel === i + 1}
					title={label}
					onclick={() => (feel = feel === i + 1 ? null : i + 1)}
				>
					{i + 1}
				</button>
			{/each}
			{#if feel}<span class="muted">{FEEL[feel - 1]}</span>{/if}
		</fieldset>
		<label class="comment">
			Comment
			<textarea bind:value={comment} maxlength="2000" rows="3"></textarea>
		</label>
		<button type="submit" class="primary" disabled={saveState === 'saving'}>Save</button>
		{#if saveState === 'saved'}<span class="muted" role="status">Saved</span>{/if}
		{#if saveState === 'failed'}<span class="error" role="alert">Could not save</span>{/if}
	</form>

	{#if !a.has_streams}
		<p class="muted">
			{a.detail_status === 'none'
				? 'No recording for this activity.'
				: 'The recording is not downloaded yet.'}
		</p>
	{:else if streams}
		{#if track && MapView}<MapView coords={track.coords} bounds={track.bounds} {marker} />{/if}
		{#if charts && Charts}<Charts
				x={charts.x}
				series={charts.series}
				oncursor={(i) => (cursor = i)}
			/>{/if}
	{/if}
{/if}

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: center;
	}
	h1 {
		flex-basis: 100%;
		margin: 0;
	}
	header p {
		flex-basis: 100%;
		margin: 0;
	}
	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
	.error {
		color: var(--danger);
	}
	select,
	textarea,
	button {
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	.link {
		border: 0;
		background: none;
		color: var(--accent);
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: var(--space-2);
		margin: var(--space-3) 0;
	}
	dt {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
	dd {
		margin: 0 0 var(--space-2);
	}
	form {
		display: grid;
		gap: var(--space-2);
		margin-bottom: var(--space-4);
	}
	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		align-items: center;
		border: 0;
		padding: 0;
		margin: 0;
	}
	legend {
		margin-bottom: var(--space-1);
	}
	.pick {
		min-width: 2.25rem;
	}
	.pick[aria-pressed='true'] {
		border-color: var(--accent);
		color: var(--accent);
		font-weight: 600;
	}
	.comment {
		display: grid;
		gap: var(--space-1);
	}
	.primary {
		justify-self: start;
		border-color: var(--accent);
		color: var(--accent);
		font-weight: 600;
	}
</style>
