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
		plan,
		family,
		starts = $bindable([]),
		hover = $bindable(null),
		onretype
	}: {
		segments: ActivityDetail['segments'];
		match: ActivityDetail['plan_match'];
		plan: ActivityDetail['plan'];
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

	type View = 'plan' | SegmentSource;
	const options = $derived(
		[
			plan && { value: 'plan', label: 'Plan' },
			segments.device && { value: 'device', label: 'Device' },
			segments.detected.length && { value: 'detected', label: 'Detected' }
		].filter((o) => !!o) as { value: View; label: string }[]
	);
	let choice = $state<View | null>(null);
	const view = $derived(options.find((o) => o.value === choice)?.value ?? options[0]?.value);
	// The source of the shown rows; the Plan view uses its paired source, else the device laps.
	const shown: SegmentSource = $derived(
		view === 'plan' ? (plan?.source ?? (segments.device ? 'device' : 'detected')) : view
	);
	const laps: SegmentRow[] = $derived(segments[shown] ?? []);
	$effect(() => {
		starts = laps.slice(1).map((l) => l.start_offset_s);
	});
	// Step i's paired segment: the scored steps take the segments in order.
	const pair = $derived.by(() => {
		let n = 0;
		return (plan?.step_scores ?? []).map((sc) => (sc === null ? null : (laps[n++] ?? null)));
	});
	const total = (xs: { duration_s: number | null }[]) =>
		xs.reduce((a, x) => a + (x.duration_s ?? 0), 0);
	const span = $derived(Math.max(total(plan?.steps ?? []), total(laps)) || 1);
	const grade = (sc: number) => (sc >= 90 ? 'good' : sc >= 70 ? 'warn' : 'bad');
	const hasPower = $derived(laps.some((l) => l.avg_power !== null));
	const run = $derived(family === 'run');
	// Touch: a press on a row (start offset) shades it until that row or another is pressed. A scroll sends no click.
	let picked = $state<number | null>(null);
	let touched = false;
	const down = (e: PointerEvent) => (touched = e.pointerType === 'touch');
	const press = (e: MouseEvent, l: SegmentRow | null, next: SegmentRow | undefined) => {
		// the type picker and its list are controls of their own
		if (!touched || (e.target as Element).closest('button, [popover]')) return;
		picked = !l || picked === l.start_offset_s ? null : l.start_offset_s;
		hover = picked === null ? null : [picked, next?.start_offset_s ?? null];
	};
	// another set of rows starts without a pick
	$effect(() => {
		void view;
		picked = null;
		hover = null;
	});
	const dash = (v: number | null, f: (n: number) => string) => (v ? f(v) : '-');
	const paceUnit = $derived(run ? '/km' : 'km/h'); // in the heading on a phone
</script>

<!-- the unit is hidden on a phone, where the heading or the column says it once -->
{#snippet measure(text: string)}
	{@const [n, ...unit] = text.split(' ')}
	<Num value={n} />{#if unit.length}<span class="unit">{`\u00a0${unit.join(' ')}`}</span>{/if}
{/snippet}

<!-- shortcut: hidden while segments are not computed yet (pending); a placeholder card when it matters -->
{#if view}
	<section>
		<div class="head">
			<h3>Laps</h3>
			{#if match}
				<span class="match" title={match.workout_name}>
					Plan match {match.approximate ? '~' : ''}{match.score}%
				</span>
			{/if}
			{#if options.length > 1}
				<span class="toggle">
					<Segmented
						label="Segment source"
						{options}
						bind:value={() => view ?? null, (v) => (choice = v)}
					/>
				</span>
			{/if}
		</div>
		{#if view === 'plan' && plan}
			<div class="profile" style:width="{(total(plan.steps) / span) * 100}%">
				<WorkoutProfile segments={plan.steps} />
			</div>
			<div class="profile" style:width="{(total(laps) / span) * 100}%">
				<WorkoutProfile segments={laps} />
			</div>
			{#if plan.source}
				<table>
					<thead>
						<tr>
							<th>Step</th><th class="wide">Length</th><th class="wide">Target</th><th>Time</th><th>
								Avg HR
							</th>
							{#if hasPower}<th class="wide">Avg power</th>{/if}
							<th data-unit={paceUnit}>{run ? 'Pace' : 'Speed'}</th><th>Score</th>
						</tr>
					</thead>
					<tbody>
						{#each plan.steps as st, i (i)}
							{@const l = pair[i]}
							{@const sc = plan.step_scores?.[i] ?? null}
							{@const len = st.lap ? 'Lap' : dash(st.duration_s, formatClock)}
							<tr
								class:picked={!!l && picked === l.start_offset_s}
								onpointerdown={down}
								onclick={(e) => press(e, l, l ? laps[laps.indexOf(l) + 1] : undefined)}
								onpointerenter={(e) =>
									e.pointerType !== 'touch' &&
									l &&
									(hover = [l.start_offset_s, laps[laps.indexOf(l) + 1]?.start_offset_s ?? null])}
								onpointerleave={(e) => e.pointerType !== 'touch' && (hover = null)}
							>
								<td class="type">
									<span class="chip" style:--c="var(--step-{st.type})">{name(st.type)}</span>
									<!-- phone: instead of the Length and Target columns -->
									<span class="sub">
										<span><Num value={len} /></span>
										{#if st.target}<span><Num value={st.target} /></span>{/if}
									</span>
								</td>
								<td class="wide"><Num value={len} /></td>
								<td class="wide target"><Num value={st.target ?? '-'} /></td>
								<td><Num value={l ? formatClock(l.duration_s) : '-'} /></td>
								<td>{@render measure(dash(l?.avg_hr ?? null, (n) => `${Math.round(n)} bpm`))}</td>
								{#if hasPower}<td class="wide">
										<Num value={dash(l?.avg_power ?? null, (n) => `${Math.round(n)} W`)} />
									</td>{/if}
								<td>
									{@render measure(dash(l?.avg_speed ?? null, run ? formatPace : formatSpeed))}
								</td>
								<td class="score {sc === null ? '' : grade(sc)}">
									<Num value={sc === null ? '-' : String(sc)} />
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}
				<p class="note">Laps do not follow the plan steps</p>
			{/if}
		{:else}
			<WorkoutProfile segments={laps} />
			<table>
				<thead>
					<tr>
						<th>#</th><th>Type</th><th>Time</th><th class="wide">Distance</th><th
							data-unit={paceUnit}
						>
							{run ? 'Pace' : 'Speed'}
						</th><th> Avg HR </th>
						{#if hasPower}<th class="wide">Avg power</th>{/if}
					</tr>
				</thead>
				<tbody>
					{#each laps as l, i (l.idx)}
						<tr
							class:picked={picked === l.start_offset_s}
							onpointerdown={down}
							onclick={(e) => press(e, l, laps[i + 1])}
							onpointerenter={(e) =>
								e.pointerType !== 'touch' &&
								(hover = [l.start_offset_s, laps[i + 1]?.start_offset_s ?? null])}
							onpointerleave={(e) => e.pointerType !== 'touch' && (hover = null)}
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
										<span
											class="chip"
											class:corrected={l.corrected}
											style:--c="var(--step-{l.type})"
										>
											{#if l.corrected}<Icon name="edit" />{/if}
											{name(l.type)}{l.zone ? ` Z${l.zone}` : ''}
										</span>
									{/snippet}
								</OptionPicker>
								<!-- phone: instead of the Distance and Avg power columns -->
								<span class="sub">
									<span><Num value={dash(l.distance_m, formatDistance)} /></span>
									{#if hasPower}
										<span><Num value={dash(l.avg_power, (n) => `${Math.round(n)} W`)} /></span>
									{/if}
								</span>
							</td>
							<td><Num value={formatClock(l.duration_s)} /></td>
							<td class="wide"><Num value={dash(l.distance_m, formatDistance)} /></td>
							<td>{@render measure(dash(l.avg_speed, run ? formatPace : formatSpeed))}</td>
							<td>{@render measure(dash(l.avg_hr, (n) => `${Math.round(n)} bpm`))}</td>
							{#if hasPower}<td class="wide">
									<Num value={dash(l.avg_power, (n) => `${Math.round(n)} W`)} />
								</td>{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</section>
{/if}

<style>
	section {
		padding: var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
	}
	thead {
		border-bottom: 1px solid var(--border);
	}
	@media (hover: hover) {
		tbody tr:hover {
			background: var(--surface-2);
		}
	}
	tr.picked {
		background: var(--surface-2);
	}
	/* iOS sends a delegated click only from an element that looks clickable */
	@media (hover: none) {
		tbody tr {
			cursor: pointer;
		}
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-1);
	}
	.match {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.profile {
		margin-bottom: var(--space-1);
	}
	.note {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.good {
		color: var(--success);
	}
	.warn {
		color: var(--warning);
	}
	.bad {
		color: var(--danger);
	}
	.sub {
		display: none;
		flex-direction: column;
		color: var(--muted);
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
	/* last, to win over the cell rules above */
	@media (max-width: 480px) {
		section {
			padding: var(--space-2);
		}
		th,
		td {
			padding: 2px;
		}
		.wide {
			display: none;
		}
		.sub {
			display: flex;
		}
		.unit {
			display: none;
		}
		th[data-unit]::after {
			content: ' ' attr(data-unit);
		}
	}
</style>
