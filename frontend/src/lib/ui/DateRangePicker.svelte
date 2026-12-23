<script lang="ts">
	import { tick } from 'svelte';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import { monthMondays } from '../calendar.js';
	import { addDays, addMonths, isoDate, monthLabel, monthStart } from '../locale.js';

	let {
		from = $bindable(''),
		to = $bindable(''),
		single = false,
		min = ''
	}: { from?: string; to?: string; single?: boolean; min?: string } = $props();

	let open = $state(false);
	let above = $state(false);
	let maxH = $state(0);
	let end = $state(false); // right-aligned when it would leave the viewport
	let picking = $state(false); // true between the first and the second click
	let month = $state(monthStart(from || isoDate(new Date())));
	let root: HTMLElement;
	let trigger: HTMLButtonElement;

	const fmt = (iso: string, year: boolean) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			day: 'numeric',
			month: 'short',
			year: year ? 'numeric' : undefined
		});
	const label = $derived.by(() => {
		if (!from) return 'Any date';
		if (from === to) return fmt(from, true);
		const sameYear = from.slice(0, 4) === to.slice(0, 4);
		return `${fmt(from, !sameYear)} – ${fmt(to, true)}`;
	});
	// shortcut: assumes `min` is today (true in the workout dialog), upgrade with a `today` prop if not.
	const today = $derived(min || isoDate(new Date()));
	const weeks = $derived(
		monthMondays(month).map((m) => Array.from({ length: 7 }, (_, i) => addDays(m, i)))
	);

	async function show() {
		open = true;
		if (from) month = monthStart(from);
		maxH = 0;
		await tick();
		const el = root.querySelector<HTMLElement>('.pop');
		el?.focus();
		const r = el?.getBoundingClientRect();
		const t = trigger.getBoundingClientRect();
		// 8 mirrors --space-2
		const below = innerHeight - t.bottom - 8;
		above = below < (r?.height ?? 0) && t.top > below;
		maxH = Math.max(above ? t.top - 8 : below, 96);
		end = t.left + (r?.width ?? 0) > innerWidth;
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
	$effect(() => {
		if (!open) return;
		const away = (e: PointerEvent) => root.contains(e.target as Node) || close(false);
		document.addEventListener('pointerdown', away);
		return () => document.removeEventListener('pointerdown', away);
	});
</script>

<div class="picker" bind:this={root}>
	<button
		type="button"
		class="trigger"
		bind:this={trigger}
		aria-haspopup="dialog"
		aria-expanded={open}
		onclick={() => (open ? close(false) : void show())}
		onkeydown={(e) => e.key === 'Escape' && close(false)}
	>
		{label}
	</button>
	{#if open}
		<div
			class="pop"
			class:above
			class:end
			class:compact={single}
			style:max-height={maxH ? `${maxH}px` : undefined}
			role="dialog"
			aria-label="Date range"
			tabindex="-1"
			onkeydown={(e) => e.key === 'Escape' && close(true)}
		>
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
				{#each ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as w (w)}<small>
						{single ? w[0] : w}
					</small>{/each}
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
			{#if !single}<Button variant="ghost" onclick={clear}>Clear</Button>{/if}
		</div>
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
		min-width: 12rem;
		justify-content: flex-start;
		text-align: left;
		padding: 0 var(--space-2);
		border-radius: var(--radius);
		cursor: pointer;
	}
	.trigger:focus-visible,
	.day:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.pop {
		overflow: auto;
		position: absolute;
		top: 100%;
		left: 0;
		z-index: 10;
		width: 100%;
		box-sizing: border-box;
		display: grid;
		gap: var(--space-2);
		margin: var(--space-1) 0 0;
		padding: var(--space-1);
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.pop.above {
		top: auto;
		bottom: 100%;
		margin: 0 0 var(--space-1);
	}
	.pop.end {
		left: auto;
		right: 0;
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
	/* Single-date variant: borderless cells, a filled circle for the chosen day, a ring for today. */
	.compact {
		width: 17rem;
		padding: var(--space-2);
	}
	.compact .day {
		width: 2rem;
		height: 2rem;
		justify-self: center;
		border-radius: 50%;
	}
	.compact .day:hover:not(:disabled, .edge) {
		background: var(--border);
	}
	.compact .day.today:not(.edge) {
		box-shadow: inset 0 0 0 1.5px var(--primary);
	}
</style>
