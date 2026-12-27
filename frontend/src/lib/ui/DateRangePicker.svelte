<script lang="ts">
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import Popover from './Popover.svelte';
	import { monthMondays } from '../calendar.js';
	import { addDays, addMonths, isoDate, monthLabel, monthStart } from '../locale.js';

	let {
		from = $bindable(''),
		to = $bindable(''),
		single = false,
		min = '',
		clearable = true,
		empty = 'Any date'
	}: {
		from?: string;
		to?: string;
		single?: boolean;
		min?: string;
		clearable?: boolean;
		empty?: string; // trigger text without a date
	} = $props();

	let open = $state(false);
	let keyboard = $state(false);
	let picking = $state(false); // true between the first and the second click
	let month = $state(monthStart(from || isoDate(new Date())));
	let trigger = $state<HTMLButtonElement>()!;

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
	// shortcut: assumes `min` is today (true in the workout dialog), upgrade with a `today` prop if not.
	const today = $derived(min || isoDate(new Date()));
	const weeks = $derived(
		monthMondays(month).map((m) => Array.from({ length: 7 }, (_, i) => addDays(m, i)))
	);

	function show(byKey: boolean) {
		keyboard = byKey;
		if (from) month = monthStart(from);
		open = true;
	}
	function close(refocus: boolean) {
		open = false;
		picking = false;
		if (refocus) trigger.focus();
	}
	function pick(d: string) {
		if (single) {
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
		aria-expanded={open}
		onclick={(e) => (open ? close(false) : show(e.detail === 0))}
	>
		{label}
	</button>
	{#if open}
		<Popover {trigger} {keyboard} role="dialog" title="Date range" onclose={close}>
			<div class="pop">
				<div class="nav">
					<Button
						variant="ghost"
						aria-label="Previous month"
						onclick={() => (month = addMonths(month, -1))}
					>
						<Icon name="prev" />
					</Button>
					<strong>{monthLabel(month)}</strong>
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
							class:edge={d === from || d === to}
							class:today={d === today}
							data-date={d}
							disabled={d < min}
							aria-pressed={d === from || d === to}
							onclick={() => pick(d)}
						>
							{Number(d.slice(8))}
						</button>
					{/each}
				</div>
				{#if clearable && !single}<Button variant="ghost" onclick={clear}>Clear</Button>{/if}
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
