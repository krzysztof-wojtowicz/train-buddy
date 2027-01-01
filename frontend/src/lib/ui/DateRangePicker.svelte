<script lang="ts">
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import Popover from './Popover.svelte';
	import { monthMondays } from '../calendar.js';
	import { addDays, addMonths, isoDate, mondayOf, monthLabel, monthStart } from '../locale.js';

	let {
		from = $bindable(''),
		to = $bindable(''),
		single = false,
		week = false,
		min = '',
		max = '',
		years = false,
		clearable = true,
		empty = 'Any date',
		label: name
	}: {
		from?: string;
		to?: string;
		single?: boolean;
		week?: boolean; // one click picks the whole week of a day, Monday to Sunday
		min?: string;
		max?: string;
		years?: boolean; // a date long ago: starts with the year, then the month
		clearable?: boolean;
		empty?: string; // trigger text without a date
		label?: string; // names the trigger and the popup
	} = $props();

	let open = $state(false);
	let keyboard = $state(false);
	let hot = $state(''); // Monday of the week under the pointer
	let picking = $state(false); // true between the first and the second click
	let month = $state(monthStart(from || isoDate(new Date())));
	let trigger = $state<HTMLButtonElement>()!;
	let view = $state<'days' | 'months' | 'years'>('days');

	const fmt = (iso: string, year: boolean) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			day: 'numeric',
			month: 'short',
			year: year ? 'numeric' : undefined
		});
	const label = $derived.by(() => {
		if (!from) return empty;
		if (from === to) return fmt(from, true);
		const sameYear = from.slice(0, 4) === to.slice(0, 4);
		return `${fmt(from, !sameYear)} – ${fmt(to, true)}`;
	});
	const today = isoDate(new Date());
	const newest = $derived(Number((max || today).slice(0, 4)));
	const oldest = $derived(min ? Number(min.slice(0, 4)) : newest - 99);
	const yearList = $derived(Array.from({ length: newest - oldest + 1 }, (_, i) => oldest + i));
	const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
	const monthName = (m: string) =>
		new Date(`2026-${m}-01T00:00:00Z`).toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			month: 'short'
		});
	// without a date the list opens 30 years back, not at a newborn
	const nearYear = $derived(from ? Number(from.slice(0, 4)) : newest - 30);
	const toNear = (el: HTMLElement) => {
		const b = el.querySelector<HTMLElement>('[data-near]');
		if (b) el.scrollTop = b.offsetTop - (el.clientHeight - b.offsetHeight) / 2;
	};
	const weeks = $derived(
		monthMondays(month).map((m) => Array.from({ length: 7 }, (_, i) => addDays(m, i)))
	);

	function show(byKey: boolean) {
		keyboard = byKey;
		if (from) month = monthStart(from);
		view = years && !from ? 'years' : 'days';
		open = true;
	}
	function close(refocus: boolean) {
		open = false;
		picking = false;
		if (refocus) trigger.focus();
	}
	const monday = (d: string) => mondayOf(new Date(`${d}T00:00:00`));
	function pick(d: string) {
		if (week) {
			[from, to] = [monday(d), addDays(monday(d), 6)];
			close(true);
		} else if (single) {
			[from, to] = [d, d];
			close(true);
		} else if (!picking) {
			[from, to] = [d, d];
			picking = true;
		} else {
			[from, to] = d < from ? [d, from] : [from, d];
			close(true);
		}
	}
	function clear() {
		[from, to] = ['', ''];
		close(true);
	}
</script>

<div class="picker">
	<button
		type="button"
		class="trigger fixed"
		bind:this={trigger}
		aria-haspopup="dialog"
		aria-label={name && `${name}, ${label}`}
		aria-expanded={open}
		onclick={(e) => (open ? close(false) : show(e.detail === 0))}
	>
		{label}
	</button>
	{#if open}
		<Popover {trigger} {keyboard} role="dialog" title={name ?? 'Date range'} onclose={close}>
			<div class="pop">
				{#if view === 'years'}
					<div class="grid pick" role="group" aria-label="Year" use:toNear>
						{#each yearList as y (y)}
							<button
								type="button"
								class="day"
								class:edge={!!from && y === nearYear}
								data-near={y === nearYear ? '' : undefined}
								onclick={() => ((month = `${y}${month.slice(4)}`), (view = 'months'))}
							>
								{y}
							</button>
						{/each}
					</div>
				{:else if view === 'months'}
					<Button variant="ghost" onclick={() => (view = 'years')}>{month.slice(0, 4)}</Button>
					<div class="grid pick" role="group" aria-label="Month">
						{#each MONTHS as m (m)}
							{@const first = `${month.slice(0, 4)}-${m}-01`}
							<button
								type="button"
								class="day"
								class:edge={from.slice(0, 7) === first.slice(0, 7)}
								disabled={(!!max && first > max) || first.slice(0, 7) < min.slice(0, 7)}
								onclick={() => ((month = first), (view = 'days'))}
							>
								{monthName(m)}
							</button>
						{/each}
					</div>
				{:else}
					<div class="nav">
						<Button
							variant="ghost"
							aria-label="Previous month"
							disabled={month.slice(0, 7) <= min.slice(0, 7)}
							onclick={() => (month = addMonths(month, -1))}
						>
							<Icon name="prev" />
						</Button>
						{#if years}
							<Button variant="ghost" onclick={() => (view = 'years')}>{monthLabel(month)}</Button>
						{:else}
							<strong>{monthLabel(month)}</strong>
						{/if}
						<Button
							variant="ghost"
							aria-label="Next month"
							onclick={() => (month = addMonths(month, 1))}
						>
							<Icon name="next" />
						</Button>
					</div>
					<div class="grid">
						{#each ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as w (w)}<small>{w}</small>{/each}
						{#each weeks.flat() as d (d)}
							<button
								type="button"
								class="day"
								class:out={d.slice(0, 7) !== month.slice(0, 7)}
								class:in={from && d >= from && d <= to}
								class:edge={!week && (d === from || d === to)}
								class:hot={week && hot === monday(d)}
								class:today={d === today}
								data-date={d}
								disabled={d < min || (!!max && d > max)}
								aria-pressed={d === from || d === to}
								onpointerenter={() => (hot = week ? monday(d) : '')}
								onpointerleave={() => (hot = '')}
								onclick={() => pick(d)}
							>
								{Number(d.slice(8))}
							</button>
						{/each}
					</div>
				{/if}
				{#if week && !(from <= today && today <= to)}
					<Button variant="ghost" onclick={() => pick(today)}>This week</Button>
				{/if}
				{#if clearable && (years ? from : !single)}
					<Button variant="ghost" onclick={clear}>Clear</Button>
				{/if}
			</div>
		</Popover>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		display: inline-block;
	}
	.trigger {
		display: inline-flex;
		align-items: center;
		border: 0;
		background: var(--surface-2);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		height: 32px;
		justify-content: flex-start;
		text-align: left;
		padding: 0 var(--space-2);
		border-radius: var(--radius);
		cursor: pointer;
	}
	.fixed {
		width: 14rem; /* fits "28 Dec 2025 – 24 Dec 2026" so the trigger never resizes */
		font-variant-numeric: tabular-nums;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.trigger:focus-visible,
	.day:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.pop {
		width: 17rem;
		max-width: 100%;
		display: grid;
		gap: var(--space-2);
		padding: var(--space-1);
	}
	@media (max-width: 767px), (max-height: 480px) {
		.pop {
			width: auto;
		}
	}
	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: var(--text-sm);
	}
	.nav strong {
		min-width: 0;
		text-align: center;
	}
	.pop :global(.btn) {
		padding: 0 var(--space-1);
		display: inline-grid;
		place-items: center;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 0;
		text-align: center;
	}
	.pick {
		position: relative; /* the offset parent of its scroll position */
		grid-template-columns: repeat(4, minmax(0, 1fr));
		max-height: 15rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.day {
		height: 2rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.day:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}
	.day.out {
		color: var(--muted);
	}
	.day.hot {
		background: var(--surface-2);
	}
	.day.in {
		background: var(--border);
	}
	.day.edge {
		background: var(--primary);
		color: var(--on-primary);
	}
	.day.today:not(.edge) {
		box-shadow: inset 0 0 0 1.5px var(--primary);
	}
</style>
