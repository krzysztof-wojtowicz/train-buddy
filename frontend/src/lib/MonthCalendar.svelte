<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { getPlanWeek, type Sport } from '#lib/api.js';
	import { calendarDays, monthMondays, type Cell } from '#lib/calendar.js';
	import { addMonths, isoDate, monthLabel, monthStart } from '#lib/locale.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Message from '#lib/ui/Message.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';

	let { sports }: { sports: Sport[] } = $props();

	const today = isoDate(new Date());
	let month = $state(monthStart(today));
	let cells = $state<Cell[]>([]);
	let failed = $state(false);
	let latest = 0;

	async function show(m: string) {
		month = m;
		cells = calendarDays([], m, today, sports);
		const mine = ++latest;
		try {
			const weeks = await Promise.all(monthMondays(m).map((mo) => getPlanWeek(mo, today)));
			if (mine !== latest) return; // drop stale responses
			cells = calendarDays(weeks, m, today, sports);
			failed = false;
		} catch {
			if (mine === latest) {
				failed = true;
			}
		}
	}

	onMount(() => show(month));
</script>

<section class="card">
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
		{#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as d, i (i)}<small>{d}</small>{/each}
		{#each cells as c (c.date)}
			{@const body = c.dots.slice(0, 3)}
			<svelte:element
				this={c.href ? 'a' : 'div'}
				class="cell"
				class:out={!c.inMonth}
				class:today={c.today}
				href={c.href ? resolve(c.href as '/') : undefined}
			>
				<span>{Number(c.date.slice(8))}</span>
				<span class="dots">
					{#each body as d, i (i)}
						<i
							class={d.kind}
							style:--c="var(--sport-{d.family})"
							title={d.name}
							role="img"
							aria-label={d.name}
						></i>
					{/each}
					{#if c.dots.length === 1}
						<span
							style:color={c.dots[0].kind === 'skipped'
								? 'var(--muted)'
								: `var(--sport-${c.dots[0].family})`}
						>
							<SportIcon key={c.dots[0].sport} size={12} />
						</span>
					{/if}
					{#if c.dots.length > 3}<small>+{c.dots.length - 3}</small>{/if}
				</span>
			</svelte:element>
		{/each}
	</div>
</section>

<style>
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: var(--space-2) var(--space-3);
		height: 100%; /* fills the stretched column, natural height when stacked */
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
	}
	.head {
		display: flex;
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
		flex: 1;
		grid-template-rows: auto;
		grid-auto-rows: 1fr; /* weekday header keeps its height, week rows spread */
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 2px;
		text-align: center;
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.cell {
		display: grid;
		gap: 2px;
		justify-items: center;
		align-content: start;
		min-height: 3rem;
		padding: var(--space-1) 0;
		border-radius: var(--radius-sm);
		color: inherit;
		text-decoration: none;
	}
	a.cell:hover {
		background: var(--surface-2);
	}
	.out {
		opacity: 0.4;
	}
	.today {
		outline: 1px solid var(--primary);
	}
	.dots {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 2px;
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
