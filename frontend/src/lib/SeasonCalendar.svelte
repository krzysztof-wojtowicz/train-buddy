<script lang="ts">
	import { saveWeekPlan, type Season, type SeasonEvent, type WeekPlanIn } from '#lib/api.js';
	import { addDays, formatDuration } from '#lib/locale.js';
	import { trackPointer } from '#lib/pointer-drag.js';
	import { hoursToSeconds, secondsToHours, topEvent } from '#lib/season.js';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';

	let {
		year,
		today,
		season,
		onpickweek,
		onchanged,
		onevent
	}: {
		year: number;
		today: string;
		season: Season;
		onpickweek: (monday: string) => void;
		onchanged: () => void;
		onevent: (what: { from: string; to: string } | SeasonEvent) => void;
	} = $props();

	let weeks = $derived(season.weeks);
	let editing = $state<string | null>(null); // `${monday}:${field}`
	let draft = $state('');
	let error = $state('');
	let drag = $state<{ a: string; b: string } | null>(null);

	type Field = 'focus' | 'target' | 'note';
	const LABEL: Record<Field, string> = { focus: 'Focus', target: 'Target', note: 'Note' };
	const days = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));
	const shade = (e: SeasonEvent) =>
		e.type === 'race' ? `race-${e.priority!.toLowerCase()}` : e.type;
	const names = (monday: string) =>
		season.events
			.filter((e) => e.start_date >= monday && e.start_date <= addDays(monday, 6))
			.sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id)
			.map((e) => e.name)
			.join(', ');
	const inDrag = (d: string) =>
		!!drag && d >= [drag.a, drag.b].sort()[0] && d <= [drag.a, drag.b].sort()[1];

	function down(day: string) {
		drag = { a: day, b: day };
		const stop = trackPointer(
			(e) => {
				const d = document
					.elementFromPoint(e.clientX, e.clientY)
					?.closest<HTMLElement>('[data-day]');
				if (d && drag) drag.b = d.dataset.day!;
			},
			(commit) => {
				stop();
				const r = drag;
				drag = null;
				if (!commit || !r) return;
				const [from, to] = [r.a, r.b].sort();
				const top = from === to ? topEvent(season.events, from) : undefined;
				onevent(top ?? { from, to });
			}
		);
	}

	const value = (w: Season['weeks'][number], f: Field) =>
		f === 'target' ? secondsToHours(w.plan?.target_time_s ?? null) : (w.plan?.[f] ?? '');

	function start(monday: string, f: Field, current: string) {
		editing = `${monday}:${f}`;
		draft = current;
	}

	async function commit(w: Season['weeks'][number], f: Field) {
		if (editing !== `${w.week_start}:${f}`) return; // already saved or cancelled
		editing = null;
		error = '';
		const plan: WeekPlanIn = { focus: '', target_time_s: null, note: '', ...w.plan };
		if (f === 'target') {
			const s = draft.trim() ? hoursToSeconds(draft) : null;
			if (draft.trim() && s === null) {
				error = 'Enter the target in hours, e.g. 7.5';
				return;
			}
			plan.target_time_s = s;
		} else plan[f] = draft.trim();
		try {
			await saveWeekPlan(w.week_start, plan);
			weeks = weeks.map((x) => (x === w ? { ...x, plan } : x));
			onchanged();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed';
		}
	}
</script>

{#snippet field(w: Season['weeks'][number], f: Field)}
	{@const label = `${LABEL[f]} week ${w.number}`}
	{#if editing === `${w.week_start}:${f}`}
		<!-- svelte-ignore a11y_autofocus -->
		<input
			aria-label={label}
			bind:value={draft}
			autofocus
			onblur={() => commit(w, f)}
			onkeydown={(e) => {
				if (e.key === 'Enter') void commit(w, f);
				else if (e.key === 'Escape') editing = null;
			}}
		/>
	{:else}
		<button
			type="button"
			class="text"
			aria-label={label}
			onclick={() => start(w.week_start, f, value(w, f))}
		>
			{#if value(w, f)}{value(w, f)}{#if f === 'target'}&nbsp;h{/if}{/if}
		</button>
	{/if}
{/snippet}

{#if error}<Message kind="error">{error}</Message>{/if}
<div class="cal" aria-label="Season {year}">
	{#each weeks as w (w.week_start)}
		<div class="row" class:current={days(w.week_start).includes(today)} data-week={w.week_start}>
			<button
				type="button"
				class="wk"
				aria-label="Open week {w.number}"
				onclick={() => onpickweek(w.week_start)}
			>
				{w.number}
			</button>
			<div class="focus">{@render field(w, 'focus')}</div>
			<div class="days">
				{#each days(w.week_start) as d (d)}
					{@const top = topEvent(season.events, d)}
					<button
						type="button"
						class="day"
						class:sel={inDrag(d)}
						data-day={d}
						aria-label={top ? `${d} ${top.name}` : d}
						aria-current={d === today ? 'date' : undefined}
						style={top ? `background: var(--event-${shade(top)}); color: var(--bg)` : undefined}
						onpointerdown={() => down(d)}
						onclick={(e) => e.detail === 0 && onevent(top ?? { from: d, to: d })}
					>
						{Number(d.slice(8))}
					</button>
				{/each}
			</div>
			<div class="done">
				{#if w.done}
					<Num value={formatDuration(w.done.moving_time_s)} />
					<span title="Load" aria-label="Load">
						<Num value={String(Math.round(w.done.load))} />
					</span>
					{#if w.ctl != null}
						<span title="Fitness (CTL)" aria-label="Fitness (CTL)">
							<Num value={String(Math.round(w.ctl))} />
						</span>
					{/if}
				{/if}
			</div>
			<div class="target">{@render field(w, 'target')}</div>
			<div class="note">
				{@render field(w, 'note')}
				{#if names(w.week_start)}<span class="names">{names(w.week_start)}</span>{/if}
			</div>
		</div>
	{/each}
</div>

<style>
	.cal {
		display: grid;
		gap: 2px;
		font-size: var(--text-sm);
	}
	.row {
		display: grid;
		grid-template-columns: 2.5rem 8rem minmax(0, 20rem) 11rem 4rem minmax(0, 1fr);
		grid-template-areas: 'wk focus days done target note';
		align-items: center;
		gap: var(--space-2);
	}
	.row.current {
		background: var(--surface-2);
		border-radius: var(--radius-sm);
	}
	.wk {
		grid-area: wk;
		font-weight: 600;
	}
	.focus {
		grid-area: focus;
	}
	.days {
		grid-area: days;
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 2px;
	}
	.done {
		grid-area: done;
		display: flex;
		gap: var(--space-2);
		color: var(--muted);
	}
	.target {
		grid-area: target;
	}
	.note {
		grid-area: note;
		display: flex;
		gap: var(--space-2);
		align-items: center;
		min-width: 0;
	}
	.names {
		color: var(--muted);
	}
	.day {
		height: 2rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		cursor: pointer;
		touch-action: pan-y;
		user-select: none;
	}
	.day[aria-current='date'] {
		outline: 2px solid var(--text);
		font-weight: 700;
	}
	.day.sel {
		outline: 2px solid var(--primary);
		box-shadow: inset 0 0 0 2px var(--primary);
	}
	.wk,
	.text {
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		min-height: 1.5rem;
		min-width: 1.5rem;
		padding: 0;
	}
	input {
		font: inherit;
		width: 100%;
		box-sizing: border-box;
	}
	@media (max-width: 767px) {
		.row {
			grid-template-columns: 2.5rem minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 0.6fr) minmax(
					0,
					1.4fr
				);
			grid-template-areas:
				'wk days days days days'
				'focus focus done target note';
			padding-bottom: var(--space-2);
		}
		.focus,
		.done,
		.target,
		.note {
			font-size: var(--text-xs);
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.text {
			max-width: 100%;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
</style>
