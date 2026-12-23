<script lang="ts">
	import type { ActivityDetail, SegmentRow, SegmentSource, SegmentType } from './api';
	import { formatClock, formatDistance, formatPace, formatSpeed } from './locale';
	import Icon from './ui/Icon.svelte';
	import Num from './ui/Num.svelte';
	import OptionPicker from './ui/OptionPicker.svelte';
	import Segmented from './ui/Segmented.svelte';
	import WorkoutProfile from './ui/WorkoutProfile.svelte';

	let {
		segments,
		match,
		family,
		starts = $bindable([]),
		hover = $bindable(null),
		onretype
	}: {
		segments: ActivityDetail['segments'];
		match: ActivityDetail['plan_match'];
		family: string;
		starts?: number[]; // start offsets (s) of the shown source except the first, for the chart
		hover?: [number, number | null] | null; // span (s) of the hovered row, for the chart
		onretype: (source: SegmentSource, idx: number, type: SegmentType | null) => void;
	} = $props();

	const TYPES: [SegmentType, string][] = [
		['warmup', 'Warm up'],
		['interval', 'Interval'],
		['steady', 'Steady'],
		['rest', 'Rest'],
		['cooldown', 'Cool down'],
		['other', 'Other']
	];
	const OPTIONS = [
		{ value: 'auto', label: 'Auto' },
		...TYPES.map(([value, label]) => ({ value, label }))
	];
	const name = (t: SegmentType) => TYPES.find(([v]) => v === t)![1];

	let source = $state<SegmentSource>('device');
	const shown: SegmentSource = $derived(
		segments.device && source === 'device' ? 'device' : 'detected'
	);
	const laps: SegmentRow[] = $derived(segments[shown] ?? []);
	$effect(() => {
		starts = laps.slice(1).map((l) => l.start_offset_s);
	});
	const hasPower = $derived(laps.some((l) => l.avg_power !== null));
	const run = $derived(family === 'run');
	const dash = (v: number | null, f: (n: number) => string) => (v ? f(v) : '-');
</script>

<!-- shortcut: hidden while segments are not computed yet (pending); a placeholder card when it matters -->
{#if laps.length}
	<section>
		<div class="head">
			<h3>Laps</h3>
			{#if match}
				<span class="match" title={match.workout_name}>
					Plan match {match.approximate ? '~' : ''}{match.score}%
				</span>
			{/if}
			{#if segments.device}
				<span class="toggle">
					<Segmented
						label="Segment source"
						options={[
							{ value: 'device', label: 'Device' },
							{ value: 'detected', label: 'Detected' }
						]}
						bind:value={source}
					/>
				</span>
			{/if}
		</div>
		<WorkoutProfile segments={laps} />
		<table>
			<thead>
				<tr>
					<th>#</th><th>Type</th><th>Time</th><th>Distance</th><th>{run ? 'Pace' : 'Speed'}</th><th>
						Avg HR
					</th>
					{#if hasPower}<th>Avg power</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each laps as l, i (l.idx)}
					<tr
						onmouseenter={() => (hover = [l.start_offset_s, laps[i + 1]?.start_offset_s ?? null])}
						onmouseleave={() => (hover = null)}
					>
						<td><Num value={String(l.idx + 1)} /></td>
						<td class="type">
							<OptionPicker
								label="Type of segment {l.idx + 1}: {name(l.type)}{l.corrected
									? ' (corrected)'
									: ''}"
								options={OPTIONS}
								value={l.corrected ? l.type : 'auto'}
								onpick={(v) => onretype(shown, l.idx, v === 'auto' ? null : (v as SegmentType))}
							>
								{#snippet trigger()}
									<span class="chip" class:corrected={l.corrected} style:--c="var(--step-{l.type})">
										{#if l.corrected}<Icon name="edit" />{/if}
										{name(l.type)}{l.zone ? ` Z${l.zone}` : ''}
									</span>
								{/snippet}
							</OptionPicker>
						</td>
						<td><Num value={formatClock(l.duration_s)} /></td>
						<td><Num value={dash(l.distance_m, formatDistance)} /></td>
						<td><Num value={dash(l.avg_speed, run ? formatPace : formatSpeed)} /></td>
						<td><Num value={dash(l.avg_hr, (n) => `${Math.round(n)} bpm`)} /></td>
						{#if hasPower}<td>
								<Num value={dash(l.avg_power, (n) => `${Math.round(n)} W`)} />
							</td>{/if}
					</tr>
				{/each}
			</tbody>
		</table>
	</section>
{/if}

<style>
	section {
		padding: var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	thead {
		border-bottom: 1px solid var(--border);
	}
	tbody tr:hover {
		background: var(--surface-2);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-1);
	}
	.match {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.toggle {
		margin-left: auto;
	}
	.type {
		text-align: left;
	}
	.type :global(.trigger) {
		min-width: 0;
		height: auto;
		padding: 0;
		background: none;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: 1px var(--space-1);
		border-radius: var(--radius-sm);
		background: color-mix(in oklab, var(--c) 25%, transparent);
		border: 1px solid var(--c);
	}
	.chip.corrected {
		font-weight: bold;
	}
	.chip :global(svg) {
		width: 0.9em;
		height: 0.9em;
	}
	h3 {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: normal;
		color: var(--text);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	th {
		color: var(--muted);
		font-weight: normal;
	}
	th,
	td {
		text-align: right;
		padding: 2px var(--space-1);
	}
	th:first-child,
	td:first-child,
	th:nth-child(2) {
		text-align: left;
	}
</style>
