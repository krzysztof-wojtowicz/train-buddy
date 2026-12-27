<script lang="ts">
	import type { Component } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		getActivity,
		getStreams,
		hideActivity,
		listSports,
		loadText,
		saveFeedback,
		setName,
		setSegmentType,
		setSport,
		type ActivityDetail,
		type SegmentSource,
		type SegmentType,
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
	import Button from '#lib/ui/Button.svelte';
	import FeelFace from '#lib/ui/FeelFace.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import SportPicker from '#lib/ui/SportPicker.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import {
		averageOf,
		distanceAxis,
		metricSeries,
		positionAt,
		smoothTrack,
		timeAxis,
		trackCoords,
		type Coord,
		type Series
	} from '#lib/streams.js';
	import { effort } from '#lib/ui/effort.js';
	import LapsTable from '#lib/LapsTable.svelte';
	import ZoneBars from '#lib/ZoneBars.svelte';

	const FEEL = ['Very poor', 'Poor', 'Normal', 'Good', 'Very good'];
	const FEEL_OPTIONS = FEEL.map((label, i) => ({ value: i + 1, label }));
	const RPE_OPTIONS = Array.from({ length: 10 }, (_, i) => ({
		value: i + 1,
		label: String(i + 1)
	}));

	let a = $state<ActivityDetail | null>(null);
	let sports = $state<Sport[]>([]);
	let streams = $state<Streams | null>(null);
	let failed = $state(false);
	let saveState = $state<'idle' | 'saving' | 'saved' | 'failed'>('idle');
	let rpe = $state<number | null>(null);
	let feel = $state<number | null>(null);
	let comment = $state('');
	let name = $state('');
	let editing = $state(false);
	let confirming = $state(false);
	let deleteFailed = $state(false);
	let pick = $state<{ kind: 'sport' | 'family'; key: string } | null>(null);
	let cursor = $state<number | null>(null);
	let lapStarts = $state<number[]>([]);
	let lapHover = $state<[number, number | null] | null>(null);
	let retypeFailed = $state(false);
	// Loaded on demand so maplibre-gl and uplot stay out of the list bundle (design D6).
	let mapFailed = $state(false);
	let mapReady = $state(false);
	let mapLate = $state(false); // the 5 s safety timeout passed
	let MapView = $state<
		Component<{
			coords: Coord[];
			bounds: [Coord, Coord];
			marker: Coord | null;
			family: string;
			speed: (number | null)[];
			heartrate: (number | null)[];
			shown: boolean;
			onready: () => void;
			onfail: () => void;
		}>
	>();
	let sportsLoaded = $state(false);
	let chartsSettled = $state(false); // both chart modules loaded or failed
	let mode = $state<string | null>('time'); // x axis of every chart (design D14)
	let Charts = $state<
		Component<
			{
				streams: Streams;
				family: string;
				mode?: string | null;
				marks: number[];
				hover?: [number, number | null] | null;
				oncursor: (i: number | null) => void;
			},
			Record<string, never>,
			'mode'
		>
	>();
	let MetricChart = $state<
		Component<{
			x: number[];
			series: Series;
			average: number | null;
			index: number | null;
			oncursor: (i: number | null) => void;
		}>
	>();

	const id = $derived(page.params.id ?? '');
	const sport = $derived(sports.find((s) => s.key === a?.sport_key));
	const family = $derived(sport?.family ?? '');
	const sportName = (key: string) => sports.find((s) => s.key === key)?.name ?? key;
	const track = $derived(streams ? trackCoords(streams) : null);
	const drawn = $derived(track ? smoothTrack(track.coords, 5) : []);
	const draftSport = $derived(pick?.key ?? a?.sport_key ?? '');
	const overridden = $derived(!!a && draftSport !== a.mapped_sport_key);
	const metrics = $derived(streams ? metricSeries(streams, family) : []);
	const metricX = $derived(
		streams ? (mode === 'distance' && distanceAxis(streams)) || timeAxis(streams) : []
	);
	const zoneKinds = $derived(
		(['hr', 'power', 'pace'] as const).flatMap((k) => (a?.zones[k] ? [k] : []))
	);
	// the channel's values at the track's points, for coloring it
	const onTrack = (key: string) =>
		track?.index.map((i) => streams?.channels[key]?.[i] ?? null) ?? [];
	const speed = $derived(onTrack('velocity'));
	const heartrate = $derived(onTrack('heartrate'));
	// The page stays a skeleton until everything it will show is ready, then changes once (design D11).
	const revealed = $derived(
		!!a &&
			(failed ||
				(sportsLoaded &&
					(!a.has_streams ||
						(!!streams && chartsSettled && (!track || mapReady || mapFailed || mapLate)))))
	);
	const marker = $derived(streams && cursor !== null ? positionAt(streams, cursor) : null);

	function show(d: ActivityDetail) {
		a = d;
		rpe = d.feedback.rpe;
		feel = d.feedback.feel;
		comment = d.feedback.comment ?? '';
		name = d.name;
		pick = { kind: 'sport', key: d.sport_key };
	}

	$effect(() => {
		const current = id;
		a = null;
		streams = null;
		failed = mapFailed = mapReady = mapLate = false;
		mode = 'time';
		retypeFailed = false;
		saveState = 'idle';
		editing = false;
		confirming = false;
		let live = true; // answers for an activity already left are dropped
		let timer: ReturnType<typeof setTimeout> | undefined;
		listSports().then(
			(s) => {
				sports = s;
				sportsLoaded = true;
			},
			() => (failed = true)
		);
		getActivity(current).then(
			(d) => {
				if (!live) return;
				show(d);
				if (!d.has_streams) return;
				void getStreams(current).then(
					(s) => {
						if (!live) return;
						streams = s;
						timer = setTimeout(() => (mapLate = true), 5000);
					},
					() => live && (failed = true)
				);
				void import('#lib/ActivityMap.svelte').then(
					(m) => (MapView = m.default),
					() => live && (mapFailed = true)
				);
				void Promise.allSettled([
					import('#lib/ActivityChart.svelte').then((m) => (Charts = m.default)),
					import('#lib/MetricChart.svelte').then((m) => (MetricChart = m.default))
				]).then(() => (chartsSettled = true));
			},
			() => live && (failed = true)
		);
		return () => {
			live = false;
			clearTimeout(timer);
		};
	});

	function edit(on: boolean) {
		editing = on;
		confirming = false;
		saveState = 'idle';
		if (!on && a) show(a);
	}

	async function save() {
		if (!a) return;
		saveState = 'saving';
		try {
			let d = a;
			if (name.trim() !== a.name) {
				d = await setName(a.id, name.trim() || null);
				a = d;
			}
			// Writing the mapped sport back clears the override.
			if (draftSport !== a.sport_key) {
				d = await setSport(a.id, draftSport === a.mapped_sport_key ? null : draftSport);
				a = d; // keep the stored sport if the feedback save fails; the draft stays untouched
			}
			const f = d.feedback;
			const body = { rpe, feel, comment: comment.trim() || null };
			if (rpe !== f.rpe || feel !== f.feel || body.comment !== f.comment)
				d = await saveFeedback(a.id, body);
			show(d);
			editing = false;
			saveState = 'saved';
		} catch {
			saveState = 'failed';
		}
	}

	async function retype(src: SegmentSource, idx: number, type: SegmentType | null) {
		if (!a) return;
		retypeFailed = false;
		try {
			a = await setSegmentType(a.id, src, idx, type);
		} catch {
			retypeFailed = true;
		}
	}

	async function remove() {
		if (!a) return;
		confirming = false;
		deleteFailed = false;
		try {
			await hideActivity(a.id, true);
			await goto(resolve('/activities'));
		} catch {
			deleteFailed = true;
		}
	}
</script>

{#if failed}<Message kind="error">Could not load the activity</Message>{/if}

{#snippet skeleton()}
	<div aria-busy="true">
		<header>
			<Skeleton w="2rem" h="2rem" />
			<div class="title">
				<Skeleton w="10rem" h="0.9rem" />
				<Skeleton w="16rem" h="2rem" />
			</div>
		</header>
		<div class="cols">
			<div class="left">
				<dl class="main">
					{#each [0, 1, 2] as i (i)}
						<div><Skeleton w="5rem" h="1.3rem" /><Skeleton w="6rem" h="2.6rem" /></div>
					{/each}
				</dl>
				<dl class="rest">
					{#each [0, 1, 2, 3] as i (i)}
						<div><Skeleton w="5rem" h="1.3rem" /><Skeleton w="4rem" h="1.5rem" /></div>
					{/each}
				</dl>
				<Skeleton w="12rem" h="1.5rem" />
			</div>
			<div class="right"><Skeleton h="var(--map-h)" /></div>
		</div>
		<div class="chart-slot">
			<Skeleton w="18rem" h="28px" />
			<Skeleton h="220px" />
		</div>
		<div class="analysis">
			<div class="laps"><Skeleton h="14rem" /></div>
			<div class="zones"><Skeleton h="10rem" /></div>
		</div>
	</div>
{/snippet}

<div class="stage">
	{#if !revealed && !failed}{@render skeleton()}{/if}

	{#if a}
		<div class="content" class:hold={!revealed}>
			<header>
				<span class="marker" style:background="var(--sport-{family})"></span>
				<span class="icon" style:color="var(--sport-{family})">
					<SportIcon key={a.sport_key} size={28} />
				</span>
				<div class="title">
					<div class="meta muted">
						<div>
							<span>{formatLocalStart(a.start_time, a.utc_offset_s)}</span>
							{#if a.device.name}
								<span class="device">
									<span class="dot" aria-hidden="true">·</span>
									{a.device.name}
								</span>
							{/if}
						</div>
					</div>
					<h1>{a.name || sportName(a.sport_key)}</h1>
				</div>
				{#if !editing}
					<Button variant="ghost" onclick={() => edit(true)}><Icon name="edit" /> Edit</Button>
				{/if}
			</header>

			<div class="cols" class:nomap={!track || mapFailed}>
				<div class="left">
					<dl class="main">
						{#if a.distance_m}
							<div>
								<dt>Distance</dt>
								<dd><Num value={formatDistance(a.distance_m)} /></dd>
							</div>
						{/if}
						{#if a.moving_time_s}
							<div>
								<dt>Moving time</dt>
								<dd><Num value={formatDuration(a.moving_time_s)} /></dd>
							</div>
						{/if}
						{#if a.distance_m && a.moving_time_s}
							{@const mps = a.distance_m / a.moving_time_s}
							<div>
								<dt>{family === 'run' ? 'Pace' : 'Speed'}</dt>
								<dd><Num value={(family === 'run' ? formatPace : formatSpeed)(mps)} /></dd>
							</div>
						{/if}
					</dl>
					<dl class="rest">
						{#if a.elapsed_time_s}
							<div>
								<dt>Elapsed time</dt>
								<dd><Num value={formatDuration(a.elapsed_time_s)} /></dd>
							</div>
						{/if}
						{#if a.elevation_gain_m}
							<div>
								<dt>Elevation gain</dt>
								<dd><Num value={formatElevation(a.elevation_gain_m)} /></dd>
							</div>
						{/if}
						{#if a.avg_hr}
							<div>
								<dt>Avg heart rate</dt>
								<dd><Num value={`${Math.round(a.avg_hr)} bpm`} /></dd>
							</div>
						{/if}
						{#if a.max_hr}
							<div>
								<dt>Max heart rate</dt>
								<dd><Num value={`${Math.round(a.max_hr)} bpm`} /></dd>
							</div>
						{/if}
						{#if a.avg_power_w}
							<div>
								<dt>Avg power</dt>
								<dd><Num value={`${Math.round(a.avg_power_w)} W`} /></dd>
							</div>
						{/if}
						{#if a.load_method !== 'none'}
							<div>
								<dt>Load</dt>
								<dd><Num value={loadText(a.load, a.load_method)} /></dd>
							</div>
						{/if}
					</dl>

					{#if overridden}
						<p class="muted">
							Set manually ({a.external_type} maps to {sportName(a.mapped_sport_key)})
							{#if editing}
								<Button
									variant="ghost"
									onclick={() => (pick = { kind: 'sport', key: a!.mapped_sport_key })}
								>
									Reset to {sportName(a.mapped_sport_key)}
								</Button>
							{/if}
						</p>
					{/if}

					{#if editing}
						<form onsubmit={(e) => (e.preventDefault(), void save())}>
							<label class="field">
								Name
								<input bind:value={name} maxlength="200" />
							</label>
							<SportPicker {sports} bind:value={pick} />
							<fieldset>
								<legend>RPE</legend>
								<Segmented label="RPE" options={RPE_OPTIONS} bind:value={rpe} clearable />
							</fieldset>
							<fieldset>
								<legend>Feel</legend>
								<Segmented label="Feel" options={FEEL_OPTIONS} bind:value={feel} clearable>
									{#snippet content(o: { value: number })}<FeelFace value={o.value} />{/snippet}
								</Segmented>
							</fieldset>
							<label class="comment">
								Comment
								<textarea bind:value={comment} maxlength="2000" rows="3"></textarea>
							</label>
							<div class="actions">
								<Button type="submit" variant="primary" disabled={saveState === 'saving'}>
									Save
								</Button>
								<Button onclick={() => edit(false)}>Cancel</Button>
								{#if confirming}
									<span>Delete activity?</span>
									<Button variant="danger" onclick={() => void remove()}>Confirm</Button>
									<Button onclick={() => (confirming = false)}>Keep</Button>
								{:else}
									<Button variant="danger" onclick={() => (confirming = true)}>Delete</Button>
								{/if}
							</div>
						</form>
					{:else}
						<div class="feedback">
							<span class="muted">RPE</span>
							{#if a.feedback.rpe}
								<span class="num">
									<span class="effort" style:--effort={effort(a.feedback.rpe)}>
										{a.feedback.rpe}
									</span>/10
								</span>
							{:else}-{/if}
							<span class="feel">
								{#if a.feedback.feel}
									<FeelFace value={a.feedback.feel} size={24} />
									{FEEL[a.feedback.feel - 1]}
								{:else}<span class="muted">No feel</span>{/if}
							</span>
						</div>
						{#if a.feedback.comment}
							<p class="label muted">Comment</p>
							<p class="note">{a.feedback.comment}</p>
						{/if}
					{/if}
					{#if saveState === 'saved'}<Message kind="success">Saved</Message>{/if}
					{#if deleteFailed}<Message kind="error">Could not delete</Message>{/if}
					{#if saveState === 'failed'}<Message kind="error">Could not save</Message>{/if}
				</div>

				{#if track && MapView && !mapFailed}
					<div class="right">
						<MapView
							coords={drawn}
							bounds={track.bounds}
							{marker}
							{family}
							{speed}
							{heartrate}
							shown={revealed}
							onready={() => (mapReady = true)}
							onfail={() => (mapFailed = true)}
						/>
					</div>
				{:else if track && !mapFailed}
					<div class="right" aria-busy="true"><Skeleton h="var(--map-h)" /></div>
				{/if}
			</div>

			{#if !a.has_streams}
				<p class="muted">
					{a.detail_status === 'none'
						? 'No recording for this activity.'
						: 'The recording is not downloaded yet.'}
				</p>
			{:else if streams && Charts}
				<Charts
					{streams}
					{family}
					marks={lapStarts}
					hover={lapHover}
					bind:mode
					oncursor={(i) => (cursor = i)}
				/>
			{/if}

			<div class="analysis">
				<div class="laps">
					<LapsTable
						segments={a.segments}
						match={a.plan_match}
						plan={a.plan}
						{family}
						bind:starts={lapStarts}
						bind:hover={lapHover}
						onretype={(s: SegmentSource, i: number, t: SegmentType | null) => void retype(s, i, t)}
					/>
					{#if retypeFailed}<Message kind="error">Could not save the segment type</Message>{/if}
				</div>
				<div class="zones">
					{#each zoneKinds as k (k)}<ZoneBars kind={k} zones={a.zones[k] ?? []} />{/each}
				</div>
			</div>

			{#if MetricChart && metrics.length}
				<div class="metrics">
					{#each metrics as s (s.key)}
						<MetricChart
							x={metricX}
							series={s}
							average={averageOf(s, a.avg_gap_speed)}
							index={cursor}
							oncursor={(i) => (cursor = i)}
						/>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	/* under the skeleton until everything is ready: laid out at full size, but not seen.
	   Columns follow the width of the content, not of the screen (design D1). */
	.stage {
		position: relative;
		container-type: inline-size;
	}
	.hold {
		position: absolute;
		inset: 0 0 auto;
		visibility: hidden;
	}
	header {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}
	.marker {
		width: 6px;
		align-self: stretch;
		border-radius: 3px;
	}
	.title {
		flex: 1;
	}
	h1 {
		margin: 0;
	}
	/* The dot sits in each item's left padding; the wrapper clips the inner row's negative
	   margin, so a device that wraps to line two loses its dot (design D12). */
	.meta {
		--dot: 1rem;
		overflow: hidden;
	}
	.meta > div {
		display: flex;
		flex-wrap: wrap;
		margin-left: calc(-1 * var(--dot));
	}
	.meta > div > span {
		padding-left: var(--dot);
	}
	.device {
		position: relative;
	}
	.dot {
		position: absolute;
		left: 0;
		width: var(--dot);
		text-align: center;
	}
	.feedback,
	.feel {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
	.feel {
		gap: var(--space-1);
	}
	.effort {
		color: color-mix(in oklab, var(--danger) var(--effort), var(--success));
	}
	.label {
		margin: var(--space-2) 0 0;
	}
	.note {
		margin: 0;
	}
	.left > :global(.msg) {
		width: fit-content;
		margin-top: var(--space-3);
		padding: var(--space-1) var(--space-3);
	}
	.cols {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-3);
	}
	.analysis {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		margin-top: var(--space-4);
	}
	.zones {
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}
	/* no laps: the zones take their place */
	.laps:not(:has(*)) {
		display: none;
	}
	/* at least 26rem per chart, at most three columns */
	.metrics {
		display: grid;
		grid-template-columns: repeat(
			auto-fill,
			minmax(min(100%, max(26rem, (100% - 2 * var(--space-4)) / 3)), 1fr)
		);
		gap: var(--space-4);
		margin-top: var(--space-4);
	}
	.right {
		--map-h: 18rem; /* the map and its placeholder share this height */
		order: -1;
	}
	@container (min-width: 60rem) {
		.analysis {
			grid-template-columns: minmax(0, 2fr) minmax(16rem, 1fr);
			align-items: start;
		}
		.cols:not(.nomap) {
			grid-template-columns: 1fr 1fr;
		}
		.right {
			order: 0;
			position: sticky;
			top: var(--space-3);
			align-self: start;
		}
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		align-items: center;
	}
	.note {
		white-space: pre-wrap;
	}
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	textarea,
	input {
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		margin: var(--space-3) 0;
	}
	dt {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	dd {
		margin: 0;
	}
	/* units stay small and muted next to the big number */
	.main dd {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.main dd :global(.num) {
		color: var(--text);
		font-size: var(--text-xl);
	}
	.rest dd {
		font-size: var(--text-md);
	}
	.chart-slot {
		display: grid;
		gap: var(--space-2);
		margin-top: var(--space-4);
	}
	@media (prefers-reduced-motion: no-preference) {
		.content:not(.hold) {
			animation: fade-in 200ms ease-out;
		}
		.content:not(.hold) :global(.plot) {
			animation: draw 900ms ease-out backwards;
		}
	}
	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}
	@keyframes draw {
		from {
			clip-path: inset(0 100% 0 0);
		}
		to {
			clip-path: inset(0);
		}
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
	/* or the ten RPE parts wrap on a 402 px phone */
	fieldset :global(.track button) {
		padding-inline: 8px;
	}
	.comment,
	.field {
		display: grid;
		gap: var(--space-1);
	}
</style>
