<script lang="ts">
	import type { SeasonEvent } from '#lib/api.js';
	import { addDays } from '#lib/locale.js';
	import { trackPointer } from '#lib/pointer-drag.js';
	import { eventLabel, eventShade, ribbons } from '#lib/season.js';

	let {
		monday,
		events,
		onevent
	}: {
		monday: string;
		events: SeasonEvent[];
		onevent: (what: { from: string; to: string } | SeasonEvent) => void;
	} = $props();

	let el: HTMLElement;
	let drag = $state<{ a: string; b: string } | null>(null);
	const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
	const rows = $derived(ribbons(events, monday));
	const span = $derived(drag ? [drag.a, drag.b].sort() : null);
	const inDrag = (d: string) => !!span && d >= span[0] && d <= span[1];
	const free = (i: number) => !rows.some((r) => r.start <= i + 1 && i + 1 <= r.end);

	// The day under a pointer x: ribbons cover the cells, so cells alone cannot be hit-tested.
	function at(x: number) {
		const r = el.getBoundingClientRect();
		return r.width
			? days[Math.min(6, Math.max(0, Math.floor(((x - r.left) / r.width) * 7)))]
			: undefined;
	}
	let suppressClick = false;
	// A press on a cell starts a range at once; on a ribbon only once the pointer leaves its day.
	function down(day: string, fromRibbon = false) {
		drag = fromRibbon ? null : { a: day, b: day };
		const stop = trackPointer(
			(e) => {
				const hit = document
					.elementFromPoint(e.clientX, e.clientY)
					?.closest<HTMLElement>('[data-day]');
				// the range stays within this week
				const d = hit ? (el.contains(hit) ? hit.dataset.day : undefined) : at(e.clientX);
				if (!d) return;
				if (drag) drag.b = d;
				else if (d !== day) drag = { a: day, b: d };
			},
			(commit) => {
				stop();
				const r = drag;
				drag = null;
				if (!commit || !r) return;
				suppressClick = fromRibbon;
				setTimeout(() => (suppressClick = false));
				const [from, to] = [r.a, r.b].sort();
				onevent({ from, to });
			}
		);
	}
</script>

<div class="lane" bind:this={el}>
	{#each days as d, i (d)}
		<button
			type="button"
			class="cell"
			class:sel={inDrag(d)}
			class:free={free(i)}
			data-day={d}
			aria-label="Add event {d}"
			style:grid-column={i + 1}
			onpointerdown={() => down(d)}
			onclick={(e) => e.detail === 0 && onevent({ from: d, to: d })}
		></button>
	{/each}
	{#if span}
		<!-- one outline around the whole range -->
		<span
			class="range"
			style:grid-column="{days.indexOf(span[0]) + 1} / {days.indexOf(span[1]) + 2}"
			aria-hidden="true"
		></span>
	{/if}
	{#each rows as r (r.event.id)}
		<button
			type="button"
			class="ribbon"
			style:grid-column="{r.start} / {r.end + 1}"
			style:background="var(--event-{eventShade(r.event)})"
			onpointerdown={(e) => {
				const d = at(e.clientX);
				if (d) down(d, true);
			}}
			onclick={() => !suppressClick && onevent(r.event)}
		>
			{eventLabel(r.event)}
		</button>
	{/each}
</div>

<style>
	.lane {
		display: none;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		grid-template-rows: 1.25rem;
		gap: 2px;
	}
	.cell {
		grid-row: 1;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		cursor: pointer;
		touch-action: pan-y;
		user-select: none;
	}
	.cell {
		z-index: 1;
	}
	@media (hover: hover) {
		.cell:hover {
			background: var(--border);
		}
	}
	.cell.free {
		background: var(--surface-2);
	}
	.cell.sel {
		background: var(--border);
	}
	@media (hover: hover) {
		.cell.free:hover {
			background: var(--border);
		}
	}
	.range {
		grid-row: 1;
		z-index: 2;
		border-radius: var(--radius-sm);
		outline: 2px solid var(--primary);
		pointer-events: none;
	}
	.ribbon {
		z-index: 1;
		grid-row: 1;
		opacity: 0.75;
		touch-action: pan-y;
		border: 0;
		border-radius: var(--radius-sm);
		color: var(--bg);
		font: inherit;
		font-size: var(--text-sm);
		text-align: left;
		padding: 0 var(--space-1);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		cursor: pointer;
	}
	@media (min-width: 1100px) {
		.lane {
			display: grid;
		}
	}
</style>
