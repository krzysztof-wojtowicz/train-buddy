<script lang="ts">
	import type { Snippet } from 'svelte';
	import { saveWeekPlan, type PlanWeek, type WeekPlanIn } from '#lib/api.js';
	import { formatDistance, formatDuration, formatWeekRange, weekTag } from '#lib/locale.js';
	import { FOCUS, sportSplit, targetLabel, timeBar } from '#lib/season.js';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import OptionPicker from '#lib/ui/OptionPicker.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import TargetPicker from '#lib/ui/TargetPicker.svelte';

	let {
		week,
		active,
		current,
		onactivate,
		onchanged,
		push
	}: {
		week: PlanWeek;
		active: boolean;
		current: string; // Monday of the current week
		onactivate: () => void;
		onchanged?: () => void;
		push?: Snippet; // the Push button, owned by the page
	} = $props();

	let plan = $derived(week.plan);
	let error = $state('');

	const future = $derived(week.week_start > current);
	const split = $derived(sportSplit(week, current));
	const sunday = $derived(week.days[6]);
	const dur = (s: number) => (s ? formatDuration(s) : '0 min');
	const n = (v: number) => String(Math.round(v));
	const pushText = $derived(
		week.push_state === 'pushed'
			? 'Pushed'
			: week.push_state === 'not_pushed'
				? 'Not pushed'
				: 'Nothing to push'
	);
	const loadText = $derived(
		future || !week.planned.load
			? n(future ? week.planned.load : week.done.load)
			: `${n(week.done.load)} / ${n(week.planned.load)}`
	);
	const bar = $derived(
		timeBar(week.done.moving_time_s, week.planned.moving_time_s, plan?.target_time_s ?? null)
	);
	const timeText = $derived(
		[
			`${dur(week.done.moving_time_s)} done`,
			`${dur(week.planned.moving_time_s)} planned`,
			plan?.target_time_s ? `${targetLabel(plan.target_time_s)} target` : ''
		]
			.filter(Boolean)
			.join(' · ')
	);
	// A stored value outside the list stays visible and selectable.
	const withCurrent = (opts: { value: string; label: string }[], v: string, label: string) =>
		v && !opts.some((o) => o.value === v) ? [...opts, { value: v, label }] : opts;
	const focusOptions = $derived(
		withCurrent(
			[{ value: '', label: 'None' }, ...FOCUS.map((f) => ({ value: f, label: f }))],
			plan?.focus ?? '',
			plan?.focus ?? ''
		)
	);
	async function save(patch: Partial<WeekPlanIn>) {
		error = '';
		const next: WeekPlanIn = { focus: '', target_time_s: null, ...plan, ...patch };
		try {
			await saveWeekPlan(week.week_start, next);
			plan = next;
			onchanged?.();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed';
		}
	}
</script>

{#snippet stat(name: string, value: number)}
	<span class="stat">
		<span class="k">{name}</span>
		<span class="v"><Num value={n(value)} /></span>
	</span>
{/snippet}

<header class="head" class:active>
	<button type="button" class="toggle" aria-expanded={active} onclick={onactivate}>
		<span class="title">
			<span class="id">
				<strong>{weekTag(week.number)}</strong>
				<span class="dates">{formatWeekRange(week.week_start)}</span>
				{#if !active && week.push_state === 'not_pushed'}
					<span class="dot" role="img" aria-label="Not pushed"></span>
				{/if}
			</span>
			{#if plan?.focus}
				<span
					class="focus"
					style:color="var(--{FOCUS.includes(plan.focus)
						? `focus-${plan.focus.toLowerCase()}`
						: 'muted'})"
				>
					{plan.focus}
				</span>
			{/if}
		</span>
		<span class="totals">
			<span class="g">
				<Num value={dur(future ? week.planned.moving_time_s : week.done.moving_time_s)} />
			</span>
			{#if !future && week.done.distance_m !== null}
				<span class="g"><Num value={formatDistance(week.done.distance_m)} /></span>
			{/if}
			<span class="g ld"><Num value={loadText} /></span>
		</span>
		<span class="split" aria-hidden="true">
			{#each split as s (s.family)}
				<span style:flex-grow={s.fraction} style:background="var(--sport-{s.family})"></span>
			{/each}
		</span>
	</button>
	<div class="more" inert={!active}>
		<div class="inner">
			<ul class="sports">
				{#each week.sports.filter((s) => s.done_s) as s (s.family)}
					<li aria-label={s.family}>
						<span style:color="var(--sport-{s.family})">
							<SportIcon key={s.family} size={16} />
						</span>
						<span><Num value={formatDuration(s.done_s)} /></span>
						<span class="dist">
							{#if s.distance_m !== null}<Num value={formatDistance(s.distance_m)} />{/if}
						</span>
						<span class="ld">
							{#if s.load}<Num value={n(s.load)} />{/if}
						</span>
					</li>
				{/each}
			</ul>
			{#if sunday}
				<div class="end" class:projected={sunday.projected}>
					{@render stat('Fitness', sunday.ctl)}
					{@render stat('Fatigue', sunday.atl)}
					{@render stat('Form', sunday.tsb)}
				</div>
			{/if}
			<div class="time">
				<span class="lbl">Time</span>
				<span class="track" role="img" aria-label={timeText} title={timeText}>
					<span class="tp" style:width="{bar.planned}%"></span>
					<span class="td" style:width="{bar.done}%"></span>
				</span>
			</div>
			<div class="plan">
				<span class="field stack">
					<span class="lbl">Focus</span>
					<OptionPicker
						label="Focus week {week.number}"
						options={focusOptions}
						value={plan?.focus ?? ''}
						onpick={(v: string) => save({ focus: v })}
					/>
				</span>
				<span class="field stack">
					<span class="lbl">Target</span>
					<TargetPicker
						label="Target week {week.number}"
						value={plan?.target_time_s ?? null}
						onpick={(v: number | null) => save({ target_time_s: v })}
					/>
				</span>
			</div>
			{#if error}<Message kind="error">{error}</Message>{/if}
			<div class="pushrow">
				<span class="chip">{pushText}</span>
				{@render push?.()}
			</div>
		</div>
	</div>
</header>

<style>
	.head {
		position: relative;
		min-width: 0;
		overflow: hidden;
		padding: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
	}
	.active {
		border-color: var(--primary);
	}
	.toggle {
		display: grid;
		gap: var(--space-1);
		width: 100%;
		padding: 0;
		background: none;
		border: 0;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	/* the whole compact header presses as one button */
	.toggle::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.active .toggle {
		pointer-events: none;
		cursor: default;
	}
	.active .toggle::after {
		content: none;
	}
	.title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.id,
	.totals {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
	.title strong {
		font-size: var(--text-md);
	}
	.dates {
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.totals {
		font-size: var(--text-sm);
	}
	.g + .g {
		padding-left: var(--space-2);
		border-left: 1px solid var(--border);
	}
	.ld {
		color: var(--muted);
	}
	.focus {
		flex: none;
		padding: 0 var(--space-2);
		border: 1px solid currentColor;
		border-radius: var(--radius);
		font-size: var(--text-xs);
	}
	.dot {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		background: var(--primary);
	}
	.split {
		display: flex;
		height: 0.25rem;
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--surface-2);
	}
	.more {
		display: grid;
		grid-template-rows: 0fr;
		opacity: 0;
		transition:
			grid-template-rows 200ms ease-out,
			opacity 150ms;
	}
	.active .more {
		grid-template-rows: 1fr;
		opacity: 1;
	}
	@media (prefers-reduced-motion: reduce) {
		.more {
			transition: none;
		}
	}
	.more > .inner {
		overflow: hidden;
		min-height: 0;
		display: grid;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}
	.sports {
		margin: 0;
	}
	.inner > :first-child {
		margin-top: var(--space-2); /* margin, not padding: it collapses with the row */
	}
	.lbl {
		font-size: var(--text-xs);
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted);
	}
	.time {
		display: grid;
		gap: var(--space-1);
	}
	.track {
		position: relative;
		display: block;
		height: 0.25rem;
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--surface-2);
	}
	.tp,
	.td {
		position: absolute;
		inset: 0 auto 0 0;
	}
	.tp {
		background: var(--accent);
	}
	.td {
		background: var(--success);
	}
	.sports {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, auto));
		justify-content: start;
		column-gap: var(--space-3);
		row-gap: var(--space-1);
		padding: 0;
		list-style: none;
	}
	.sports li {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		align-items: center;
	}
	.sports li > :first-child {
		display: flex;
	}
	.end {
		display: flex;
		gap: var(--space-1);
	}
	.stat {
		display: grid;
		flex: 1;
		min-width: 0;
		justify-items: start;
		padding: var(--space-1);
		background: var(--surface-2);
		border-radius: var(--radius);
	}
	.stat .k {
		font-size: var(--text-xs);
		color: var(--muted);
	}
	.stat .v {
		font-size: var(--text-md);
		font-weight: 600;
	}
	.projected {
		font-style: italic;
	}
	.plan {
		display: grid;
		gap: var(--space-3);
	}
	.plan .field {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.plan .stack {
		display: grid;
		justify-content: stretch;
		gap: var(--space-1);
	}
	.plan :global(.picker),
	.plan :global(.trigger) {
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
	}
	.pushrow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.pushrow > :global(button) {
		flex: none;
	}
	.chip {
		min-width: 0;
		overflow-wrap: anywhere;
		color: var(--primary);
	}
</style>
