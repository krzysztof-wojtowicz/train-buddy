<script module lang="ts">
	import Skeleton from '#lib/ui/Skeleton.svelte';

	// The loading week: same grid as a loaded one.
	export { placeholder };
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ActivityRef, PlanWeek, SeasonEvent, WeekWorkout } from '#lib/api.js';
	import { formatMinutes } from '#lib/locale.js';
	import CheckInDots from '#lib/CheckInDots.svelte';
	import { eventLabel, eventShade, ribbons } from '#lib/season.js';
	import PlannedTile from '#lib/PlannedTile.svelte';
	import WeekHeader from '#lib/WeekHeader.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Num from '#lib/ui/Num.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import WeekActivityTile from '#lib/ui/WeekActivityTile.svelte';
	import { resolve } from '$app/paths';
	import { flip } from 'svelte/animate';

	let {
		week,
		active,
		current,
		today,
		family,
		onactivate,
		onchanged,
		onopen,
		onadd,
		ongrab,
		lifted = null,
		events = [],
		onevent,
		lane,
		push
	}: {
		week: PlanWeek;
		active: boolean;
		current: string; // Monday of the current week
		today: string;
		family: (sportKey: string) => string;
		onactivate: () => void;
		onchanged?: () => void;
		onopen: (w: WeekWorkout) => void;
		onadd: (date: string) => void;
		ongrab?: (e: PointerEvent, w: WeekWorkout, index: number) => void;
		// The tile being dragged: it leaves its day and a placeholder marks where it would land.
		lifted?: { id: number; height: number; at: { date: string; index: number } } | null;
		events?: SeasonEvent[];
		onevent?: (what: { from: string; to: string } | SeasonEvent) => void;
		lane?: Snippet;
		push?: Snippet;
	} = $props();

	const bars = $derived(ribbons(events, week.week_start));
	const covering = (i: number) => bars.filter((r) => r.start <= i + 1 && i + 1 <= r.end);
	function items(d: PlanWeek['days'][number]) {
		const all: { w?: WeekWorkout; i: number }[] = d.workouts.map((w, i) => ({ w, i }));
		if (!lifted) return all;
		const out = all.filter((x) => x.w?.id !== lifted.id);
		if (lifted.at.date === d.date) out.splice(lifted.at.index, 0, { w: undefined, i: -1 });
		return out;
	}
	type Tile = { key: string; s: number; a?: ActivityRef; w?: WeekWorkout };
	// A compact day shows its two longest tiles and the count of the rest.
	function compact(d: PlanWeek['days'][number]) {
		const all: Tile[] = [
			...d.workouts.map((w) =>
				w.activity
					? { key: `a${w.activity.id}`, s: w.activity.moving_time_s ?? 0, a: w.activity }
					: { key: `w${w.id}`, s: w.duration_s ?? 0, w }
			),
			...d.unplanned.map((a) => ({ key: `a${a.id}`, s: a.moving_time_s ?? 0, a }))
		];
		if (all.length <= 2) return { shown: all, extra: 0 };
		return { shown: [...all].sort((x, y) => y.s - x.s).slice(0, 2), extra: all.length - 2 };
	}
	const dayLabel = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			weekday: 'short',
			day: 'numeric',
			month: 'short'
		});
</script>

{#snippet placeholder(active: boolean)}
	<section class="row" class:active aria-busy="true">
		<div class="head"><Skeleton h={active ? '20rem' : '3.5rem'} /></div>
		<div class="lane"></div>
		<div class="days">
			{#each { length: 7 }, i (i)}
				<div class="day"><Skeleton h={active ? '5rem' : 'var(--ct-h)'} /></div>
			{/each}
		</div>
	</section>
{/snippet}

{#snippet meta(seconds: number | null, load: number | null)}
	{#if seconds}<Num value={formatMinutes(seconds)} />{/if}
	{#if load}<span class="ld"><Num value={String(Math.round(load))} /></span>{/if}
{/snippet}

{#snippet label(d: string, text: string, weekday?: string)}
	<button
		type="button"
		class="dl"
		aria-label={dayLabel(d)}
		onclick={() => onevent?.({ from: d, to: d })}
	>
		{#if weekday}<span class="wd">{weekday}&nbsp;</span>{/if}{text}
	</button>
{/snippet}

{#snippet compactActivity(a: ActivityRef)}
	<a
		class="ct"
		href={resolve('/activities/[id]', { id: a.id })}
		aria-label={a.name}
		style:color="var(--sport-{family(a.sport_key)})"
	>
		<SportIcon key={a.sport_key} size={14} />
		<span class="m">{@render meta(a.moving_time_s, a.load)}</span>
	</a>
{/snippet}

<section class="row" class:active data-week={week.week_start}>
	<WeekHeader {week} {active} {current} {onactivate} {onchanged} {push} />
	<div class="lane">{@render lane?.()}</div>
	<div class="days">
		{#each week.days as d, i (d.date)}
			<section
				class="day"
				class:two={!active && compact(d).shown.length === 2}
				class:today={d.date === today}
				class:logged={!!d.check_in}
				aria-label={dayLabel(d.date)}
				aria-current={d.date === today ? 'date' : undefined}
				data-date={d.date}
			>
				<div class="bars">
					{#each covering(i) as r (r.event.id)}
						<span class="bar" style:background="var(--event-{eventShade(r.event)})"></span>
					{/each}
				</div>
				{#each covering(i).filter((r) => r.start === i + 1) as r (r.event.id)}
					<button
						type="button"
						class="rname"
						style:color="var(--event-{eventShade(r.event)})"
						onclick={() => onevent?.(r.event)}
					>
						{eventLabel(r.event)}
					</button>
				{/each}
				{#if active}
					<div class="top">
						<h2>
							{@render label(d.date, dayLabel(d.date))}
							<span class="tsb" class:projected={d.projected}>
								Form <Num value={String(Math.round(d.tsb))} />
							</span>
						</h2>
						{#if d.check_in}<CheckInDots checkIn={d.check_in} />{/if}
					</div>
					{#each items(d) as it (it.w?.id ?? 'ph')}
						<div class="item" data-tile={it.w ? '' : undefined} animate:flip={{ duration: 150 }}>
							{#if !it.w}
								<div class="ph" style:height="{lifted?.height}px"></div>
							{:else if it.w.activity}
								<WeekActivityTile
									activity={it.w.activity}
									family={family(it.w.activity.sport_key)}
									planned={it.w}
								/>
							{:else}
								<PlannedTile
									w={it.w}
									family={family(it.w.sport_key)}
									{onopen}
									ongrab={(e: PointerEvent) => ongrab?.(e, it.w!, it.i)}
								/>
							{/if}
						</div>
					{/each}
					{#each d.unplanned as a (a.id)}
						<WeekActivityTile activity={a} family={family(a.sport_key)} />
					{/each}
					{#if d.date >= today}
						<Button variant="ghost" aria-label="Add workout" onclick={() => onadd(d.date)}>
							+ Add
						</Button>
					{/if}
				{:else}
					<h2>
						{@render label(d.date, String(Number(d.date.slice(8))), dayLabel(d.date).slice(0, 3))}
					</h2>
					{@const c = compact(d)}
					{#if c.extra}<span class="plus" aria-label="{c.extra} more">+{c.extra}</span>{/if}
					<div class="line">
						<div class="tiles">
							{#each c.shown as t (t.key)}
								{#if t.a}
									{@render compactActivity(t.a)}
								{:else if t.w}
									<button
										class="ct planned"
										class:muted={t.w.status === 'skipped'}
										aria-label={t.w.name}
										style:color="var(--sport-{family(t.w.sport_key)})"
										onclick={() => onopen(t.w!)}
									>
										<SportIcon key={t.w.sport_key} size={14} />
										<span class="m">{@render meta(t.w.duration_s, t.w.load)}</span>
									</button>
								{/if}
							{/each}
						</div>
						{#if d.check_in}<CheckInDots checkIn={d.check_in} />{/if}
					</div>
				{/if}
			</section>
		{/each}
	</div>
</section>

<style>
	.row {
		--ct-h: 1.5rem;
		display: grid;
		gap: var(--space-2);
		min-width: 0;
		scroll-margin-top: calc(1rem + env(safe-area-inset-top));
		scroll-margin-bottom: 1rem;
	}
	/* the bottom bar covers the end of the screen */
	@media (max-width: 767px) {
		.row {
			scroll-margin-bottom: calc(var(--bar-height) + 1rem);
		}
	}
	/* below the wide layout a switch changes sizes at once; the new tiles fade in */
	@media (max-width: 1099.98px) and (prefers-reduced-motion: no-preference) {
		.row.active:not([aria-busy]) .days {
			animation: fade-in 150ms;
		}
	}
	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}
	div.head {
		padding: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
	}
	.bars {
		position: absolute;
		inset: 0 auto 0 0;
		display: flex;
		max-width: var(--space-2); /* overlapping events get thinner, not over the text */
	}
	.bar {
		width: 4px;
	}
	.rname,
	.dl {
		border: 0;
		background: none;
		font: inherit;
		font-size: var(--text-sm);
		text-align: left;
		padding: 0;
		cursor: pointer;
	}
	.dl {
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
	.rname {
		grid-column: 1 / -1;
	}
	.days {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}
	.day {
		position: relative;
		display: grid;
		grid-template-columns: 4rem minmax(0, 1fr);
		align-content: start;
		gap: var(--space-1) var(--space-2);
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		min-width: 0;
	}
	.active .day {
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		padding: var(--space-2);
	}
	.day.today {
		border-color: var(--primary);
	}
	h2 {
		margin: 0;
		font-size: var(--text-md);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-1);
	}
	.tsb {
		display: block;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.projected {
		font-style: italic;
	}
	.ph {
		box-sizing: border-box;
		border: 1px dashed var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		opacity: 0.5;
	}
	.item {
		min-width: 0;
	}
	.day :global(.card) {
		min-width: 0;
		max-width: 100%;
	}
	/* side by side below the wide layout: a compact day is one line, the circles at its end */
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-1);
		min-width: 0;
	}
	.line :global(.checkin) {
		margin-left: auto;
	}
	.tiles {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-1);
		min-width: 0;
		max-width: 100%;
	}
	.plus {
		position: absolute;
		top: var(--space-1);
		right: var(--space-2);
		font-size: var(--text-xs);
		color: var(--muted);
	}
	.ld {
		padding-left: var(--space-1);
		border-left: 1px solid var(--border);
		color: var(--muted);
	}
	.ct {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		max-width: 100%;
		overflow: hidden;
		height: var(--ct-h);
		padding: 0 var(--space-1);
		box-sizing: border-box;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		font: inherit;
		font-size: var(--text-sm);
		text-decoration: none;
		cursor: pointer;
	}
	.ct .m {
		min-width: 0;
		white-space: nowrap;
		color: var(--text);
	}
	.planned {
		border-style: dashed;
	}
	.muted {
		opacity: 0.6;
		font-style: italic;
	}
	/* the +N marker keeps its own room beside the tiles and a ribbon name */
	@media (max-width: 1099.98px) {
		.day:has(.plus) {
			padding-right: 1.25rem;
		}
		.day:has(.plus) .plus {
			right: var(--space-1);
		}
		/* two three-digit tiles still share the line at 360 px */
		.day:has(.plus) .ct {
			gap: 2px;
			padding: 0 2px;
		}
	}
	@media (min-width: 1100px) {
		.lane {
			min-height: 1.25rem;
		}
		.bars,
		.rname,
		.wd {
			display: none;
		}
		.tiles {
			flex-direction: column;
			flex-wrap: nowrap;
		}
		.dl {
			pointer-events: none;
		}
		.row {
			grid-template-columns: minmax(15rem, 15rem) repeat(7, minmax(0, 1fr));
			grid-template-rows: auto 1fr; /* the lane keeps its height, the days take the rest */
			column-gap: var(--space-1);
			row-gap: 0;
		}
		/* the header sits beside the days so the two stretch together */
		.row > :global(.head) {
			grid-column: 1;
			grid-row: 1 / 3;
		}
		.lane {
			grid-row: 1;
			margin-bottom: var(--space-1);
		}
		.lane,
		.days {
			grid-column: 2 / -1;
		}
		.days {
			grid-row: 2;
		}
		.row:not(.active) .day {
			height: calc(var(--ct-h) * 2 + var(--space-1) * 4 + 1.75rem);
			overflow: hidden;
		}
		.row:not(.active) .day.two {
			padding-bottom: var(--space-2);
		}
		.days {
			grid-template-columns: subgrid;
		}
		.day,
		.active .day {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
		}
		/* a compact day: the circles beside the date, the tiles under both */
		.line {
			display: contents;
		}
		.row:not(.active) .day.logged {
			grid-template-columns: auto minmax(0, 1fr);
		}
		.line .tiles {
			grid-column: 1 / -1;
			grid-row: 2;
		}
		.line :global(.checkin) {
			grid-column: 2;
			grid-row: 1;
			justify-self: start;
			margin: 0;
		}
	}
	/* a narrow desktop column: the date and the circles need the side padding */
	@media (min-width: 1100px) and (max-width: 1279.98px) {
		.row:not(.active) .day.logged {
			column-gap: 2px;
			padding-inline: var(--space-1);
		}
		/* no room for +N beside the circles: tighter rows free a strip for it under the tiles */
		.row:not(.active) .day.logged:has(.plus) {
			row-gap: 0;
		}
		.row:not(.active) .day.logged:has(.plus) .tiles {
			gap: 2px;
		}
		.row:not(.active) .day.logged .plus {
			top: auto;
			bottom: 0;
			line-height: 1;
		}
		/* a three-digit load stays readable */
		.row:not(.active) .day.logged .ct {
			gap: 2px;
			padding-inline: 1px;
			font-size: var(--text-xs);
		}
		.row:not(.active) .day.logged .ld {
			padding-left: 2px;
		}
	}
</style>
