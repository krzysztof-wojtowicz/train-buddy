<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { getLoadDaily } from './api';
	import { finger } from './finger';
	import { addDays, formatDuration, isoDate, mondayOf } from './locale';
	import { dayMonth, heatLevel } from './stats';
	import Card from './ui/Card.svelte';
	import Message from './ui/Message.svelte';
	import Num from './ui/Num.svelte';
	import Skeleton from './ui/Skeleton.svelte';

	const now = new Date();
	const today = isoDate(now);
	const start = addDays(mondayOf(now), -364);
	const month = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'short' });
	const dayName = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short' });

	// seconds of moving time per date
	let seconds = $state<Map<string, number> | null>(null);
	let failed = $state(false);
	let hovered = $state<string | null>(null);
	let scroller = $state<HTMLDivElement>();

	onMount(() => {
		getLoadDaily(start, today).then(
			(days) => (seconds = new Map(days.map((d) => [d.date, d.moving_time_s]))),
			() => (failed = true)
		);
	});
	// the newest week is visible first where the grid scrolls
	$effect(() => {
		if (scroller) scroller.scrollLeft = scroller.scrollWidth;
	});

	const at = (date: string) => seconds?.get(date) ?? 0;
	const pick = (e: PointerEvent) => {
		const under = document.elementFromPoint(e.clientX, e.clientY);
		hovered = under?.closest<HTMLElement>('[data-date]')?.dataset.date ?? hovered;
	};
	const weeks = Array.from({ length: 53 }, (_, i) => {
		const monday = addDays(start, 7 * i);
		const days = Array.from({ length: 7 }, (_, d) => addDays(monday, d)).filter((d) => d <= today);
		const label = i > 0 && month(monday) !== month(addDays(monday, -7)) ? month(monday) : '';
		return { monday, days, label };
	});
	const active = $derived([...(seconds?.values() ?? [])].filter((s) => s > 0));
	const total = $derived(active.reduce((a, s) => a + s, 0));
</script>

<Card class="heatmap">
	<div class="head">
		<h2>Training days</h2>
		{#if seconds}
			<span class="summary">
				<Num
					value={hovered
						? `${dayName(hovered)} ${dayMonth(hovered)} · ${formatDuration(at(hovered))}`
						: `${active.length} active ${active.length === 1 ? 'day' : 'days'} · ${formatDuration(total)}`}
				/>
			</span>
		{/if}
	</div>
	{#if failed}
		<Message kind="error">Could not load training days</Message>
	{:else if !seconds}
		<Skeleton h="8rem" />
	{:else}
		<div class="scroll" bind:this={scroller}>
			<!-- svelte-ignore a11y_no_static_element_interactions (hover only repeats the totals line) -->
			<div
				class="grid"
				onpointerleave={(e) => e.pointerType !== 'touch' && (hovered = null)}
				use:finger={{ pick, clear: () => (hovered = null) }}
			>
				<div class="days" aria-hidden="true">
					<span></span>
					{#each ['Mon', '', 'Wed', '', 'Fri', '', ''] as d, i (i)}<span>{d}</span>{/each}
				</div>
				{#each weeks as w (w.monday)}
					<a
						class="week"
						href="{resolve('/planner')}?week={w.monday}"
						aria-label="Week of {dayMonth(w.monday)}, {formatDuration(
							w.days.reduce((a, d) => a + at(d), 0)
						)}"
					>
						<span class="month">{w.label}</span>
						{#each w.days as d (d)}
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<span
								class="square l{heatLevel(at(d))}"
								data-date={d}
								data-level={heatLevel(at(d))}
								onpointerenter={(e) => e.pointerType !== 'touch' && (hovered = d)}
							></span>
						{/each}
					</a>
				{/each}
			</div>
		</div>
		<div class="key" aria-hidden="true">
			Less
			{#each [0, 1, 2, 3, 4] as l (l)}<span class="square l{l}"></span>{/each}
			More
		</div>
	{/if}
</Card>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	h2 {
		margin: 0;
	}
	.summary,
	.key,
	.days,
	.month {
		color: var(--muted);
		font-size: var(--text-xs);
	}
	.scroll {
		overflow-x: auto; /* the card scrolls, not the page */
		/* room for the squares' hit areas, which would otherwise make it scroll by a pixel */
		padding: 0 1.5px 1.5px 0;
	}
	.grid {
		display: grid;
		grid-template-columns: auto repeat(53, minmax(11px, 1fr));
		gap: 3px;
		min-width: 48rem; /* keeps every column at least 11px */
	}
	.days,
	.week {
		display: grid;
		grid-template-rows: 1rem repeat(7, auto);
		align-content: start;
		gap: 3px;
	}
	.days {
		grid-template-rows: 1rem repeat(7, minmax(0, 1fr));
		position: sticky;
		left: 0;
		z-index: 1;
		padding-right: var(--space-1);
		background: var(--surface);
		line-height: 1;
	}
	.days span {
		align-self: center;
	}
	.week {
		grid-template-columns: minmax(0, 1fr);
		color: inherit;
		text-decoration: none;
	}
	.month {
		white-space: nowrap;
	}
	.square {
		aspect-ratio: 1;
		border-radius: 2px;
		background: var(--surface-2);
	}
	/* a sideways drag on a square picks days; the month row still scrolls to older weeks */
	.week .square {
		position: relative;
		touch-action: pan-y;
	}
	/* the hit area reaches into the 3px gaps, so a drag starting there picks too */
	.week .square::before {
		content: '';
		position: absolute;
		inset: -1.5px;
	}
	.l1 {
		background: color-mix(in srgb, var(--primary) 30%, var(--surface-2));
	}
	.l2 {
		background: color-mix(in srgb, var(--primary) 53%, var(--surface-2));
	}
	.l3 {
		background: color-mix(in srgb, var(--primary) 76%, var(--surface-2));
	}
	.l4 {
		background: var(--primary);
	}
	.key {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 3px;
		margin-top: var(--space-2);
	}
	.key .square {
		width: 11px;
	}
</style>
