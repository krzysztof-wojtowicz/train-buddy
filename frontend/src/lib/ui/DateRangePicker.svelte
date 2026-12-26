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
	let above = $state(false);
	let maxH = $state(0);
	let pos = $state({ left: 0, top: 0, bottom: 0 }); // fixed, so a dialog's overflow never clips or grows
	let picking = $state(false); // true between the first and the second click
	let month = $state(monthStart(from || isoDate(new Date())));
	let root: HTMLElement;
	let pop = $state<HTMLElement>();
	let trigger: HTMLButtonElement;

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

	// Mounted on the body (or on the enclosing modal dialog, which makes the rest inert), so no
	// ancestor can become its containing block or clip it.
	function portal(node: HTMLElement) {
		(trigger.closest('dialog') ?? document.body).appendChild(node);
		return { destroy: () => node.remove() };
	}

	// measured from the rendered popover, so the clamp uses its real width
	function place() {
		const r = pop?.getBoundingClientRect();
		const t = trigger.getBoundingClientRect();
		// 8 mirrors --space-2
		const below = innerHeight - t.bottom - 8;
		above = below < (r?.height ?? 0) && t.top > below;
		maxH = Math.max(above ? t.top - 8 : below, 96);
		const w = r?.width ?? 0;
		// the visible window: excludes a scrollbar and follows a zoomed or sideways-scrolled page
		const vv = window.visualViewport;
		const x0 = vv?.offsetLeft ?? 0;
		const vw = vv?.width || document.documentElement.clientWidth || innerWidth;
		// aligned with the trigger's left edge, shifted left only as far as needed to stay inside
		pos = {
			left: Math.max(x0 + 8, Math.min(t.left, x0 + vw - w - 8)),
			top: t.bottom + 4,
			bottom: innerHeight - t.top + 4
		};
	}
	async function show() {
		open = true;
		if (from) month = monthStart(from);
		maxH = 0;
		await tick();
		pop?.focus();
		place();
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
		const inside = (e: Event) => root.contains(e.target as Node) || pop?.contains(e.target as Node);
		const away = (e: PointerEvent) => inside(e) || close(false);
		// the popup is fixed at the trigger's spot, so any scroll outside it would leave it adrift
		const drift = (e: Event) => inside(e) || close(false);
		const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : undefined;
		if (pop) ro?.observe(pop);
		document.addEventListener('pointerdown', away);
		document.addEventListener('scroll', drift, true);
		addEventListener('resize', place);
		return () => {
			document.removeEventListener('pointerdown', away);
			document.removeEventListener('scroll', drift, true);
			removeEventListener('resize', place);
			ro?.disconnect();
		};
	});
</script>

<div class="picker" bind:this={root}>
	<button
		type="button"
		class="trigger fixed"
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
			use:portal
			bind:this={pop}
			class="pop"
			class:above
			style:max-height={maxH ? `${maxH}px` : undefined}
			style:left="{pos.left}px"
			style:top={above ? undefined : `${pos.top}px`}
			style:bottom={above ? `${pos.bottom}px` : undefined}
			role="dialog"
			aria-label="Date range"
			tabindex="-1"
			onkeydown={(e) => {
				if (e.key !== 'Escape') return;
				e.preventDefault(); // a parent dialog must not close too
				e.stopPropagation();
				close(true);
			}}
			onfocusout={(e) => {
				const to = e.relatedTarget as Node | null;
				if (to && !pop?.contains(to) && !trigger.contains(to)) close(true);
			}}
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
		overflow: auto;
		position: fixed;
		z-index: 10;
		width: min(17rem, calc(100vw - 16px));
		box-sizing: border-box;
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-2);
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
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
