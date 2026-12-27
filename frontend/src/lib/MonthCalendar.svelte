<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		listPlanWeeks,
		listSeasonEvents,
		type PlanWeek,
		type SeasonEvent,
		type Sport
	} from '#lib/api.js';
	import { calendarDays, monthMondays } from '#lib/calendar.js';
	import { addDays, addMonths, isoDate, monthLabel, monthStart } from '#lib/locale.js';
	import { eventShade, ribbons } from '#lib/season.js';
	import Card from '#lib/ui/Card.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import Message from '#lib/ui/Message.svelte';

	let { sports }: { sports: Sport[] } = $props();

	const today = isoDate(new Date());
	let month = $state(monthStart(today));
	let weeks = $state<PlanWeek[]>([]);
	let events = $state<SeasonEvent[]>([]);
	const mondays = $derived(monthMondays(month));
	// derived, so the dots recolor when `sports` arrives after the weeks
	const cells = $derived(calendarDays(weeks, month, today, sports));
	let failed = $state(false);
	let loading = $state(true);
	let latest = 0;

	async function show(m: string) {
		month = m;
		loading = true; // the former weeks stay until the answer; cells match by date
		const mine = ++latest;
		try {
			const first = monthMondays(m)[0];
			const [got, found] = await Promise.all([
				listPlanWeeks(first, 6, today),
				listSeasonEvents(first, addDays(first, 41)).catch(() => []) // no ribbons on failure
			]);
			if (mine !== latest) return; // drop stale responses
			weeks = got;
			events = found;
			failed = false;
			loading = false;
		} catch {
			if (mine === latest) {
				failed = true;
				loading = false;
			}
		}
	}

	const shortDate = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			day: 'numeric',
			month: 'short'
		});

	onMount(() => show(month));
</script>

<Card class="month-cal" aria-busy={loading}>
	<div class="head">
		<span class="nav">
			<strong>{monthLabel(month)}</strong>
			<Button
				variant="ghost"
				aria-label="Previous month"
				onclick={() => show(addMonths(month, -1))}
			>
				<Icon name="prev" />
			</Button>
			<Button variant="ghost" aria-label="Next month" onclick={() => show(addMonths(month, 1))}>
				<Icon name="next" />
			</Button>
		</span>
		<Button
			variant="ghost"
			aria-label="Today"
			disabled={month === monthStart(today)}
			onclick={() => show(monthStart(today))}
		>
			Today
		</Button>
	</div>
	{#if failed}<Message kind="error">Could not load the calendar</Message>{/if}
	<div class="grid">
		<div class="days">
			{#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as d, i (i)}<small>{d}</small>{/each}
		</div>
		{#each mondays as monday, w (monday)}
			<div class="week">
				{#each cells.slice(7 * w, 7 * w + 7) as c (c.date)}
					<!-- three dots fit the narrowest column, three and "+n" do not -->
					{@const n = c.dots.length > 3 ? 2 : c.dots.length}
					<div class="cell" class:out={!c.inMonth} class:today={c.today}>
						<span>{Number(c.date.slice(8))}</span>
						<span class="dots">
							{#if loading && !weeks.length}<Skeleton w="8px" h="8px" radius="50%" />{/if}
							{#each c.dots.slice(0, n) as d, i (i)}
								<i class={d.kind} style:--c="var(--sport-{d.family})" role="img" aria-label={d.name}
								></i>
							{/each}
							{#if c.dots.length > n}<small class="more">+{c.dots.length - n}</small>{/if}
						</span>
					</div>
				{/each}
				{#each ribbons(events, monday) as r (r.event.id)}
					<span
						class="ribbon"
						style:grid-column="{r.start} / {r.end + 1}"
						style:background="var(--event-{eventShade(r.event)})"
						role="img"
						aria-label={r.event.name}
					></span>
				{/each}
				<a
					class="link"
					href={resolve(`/planner?week=${monday}`)}
					aria-label="Week of {shortDate(monday)}"
				></a>
			</div>
		{/each}
	</div>
</Card>

<style>
	.head {
		display: flex;
		flex-wrap: wrap; /* "Today" moves under the month when the column is narrow */
		justify-content: space-between;
		align-items: center;
		padding-bottom: var(--space-1);
	}
	.nav {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	.nav strong {
		min-width: 9.5em;
		white-space: nowrap;
		margin-right: var(--space-1);
	}
	.nav :global(.btn) {
		display: inline-grid;
		place-items: center;
		width: 32px;
		padding: 0;
	}
	.head :global(svg) {
		display: block;
	}
	.grid {
		display: grid;
		gap: 2px;
		text-align: center;
	}
	.days,
	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.week {
		position: relative;
		grid-template-rows: auto 4px; /* the ribbon lane is kept in weeks without events */
		border-radius: var(--radius-sm);
	}
	@media (hover: hover) {
		.week:hover {
			background: var(--surface-2);
		}
	}
	.cell {
		display: grid;
		gap: 2px;
		justify-items: center;
		align-content: start;
		min-height: 2.25rem;
		padding: 2px 0;
		border-radius: var(--radius-sm);
	}
	.cell,
	.ribbon {
		pointer-events: none;
	}
	.ribbon {
		grid-row: 2;
		border-radius: 2px;
	}
	.link {
		position: absolute;
		inset: 0;
		border-radius: var(--radius-sm);
	}
	.out {
		opacity: 0.4;
	}
	.today {
		outline: 1px solid var(--primary);
	}
	.dots {
		display: flex;
		flex-wrap: nowrap;
		justify-content: center;
		align-items: center;
		gap: 1px;
		height: 1.25rem; /* fits "+n", so entries never change the row height */
		line-height: 1.25rem;
	}
	.more {
		font-size: var(--text-xs);
	}
	i {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		box-sizing: border-box;
		background: var(--c);
		border: 1px solid var(--c);
	}
	i.planned,
	i.skipped {
		background: none;
	}
	i.skipped {
		opacity: 0.4;
	}
</style>
