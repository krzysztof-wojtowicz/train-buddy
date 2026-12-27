<script lang="ts">
	import { bandPosition } from '#lib/form.js';
	import Num from './Num.svelte';

	// limits: left out = the arc fills to value of 100; four limits = five rating bands;
	// null = a rating gauge that cannot rate, so the figure has no arcs.
	let {
		label,
		value,
		caption,
		tone,
		note,
		limits
	}: {
		label: string;
		value: number | null;
		caption?: string | null;
		/** Token name of the level or rating color. */
		tone?: string;
		note?: string | null;
		limits?: number[] | null;
	} = $props();

	const ARC = 'M20.16 83A46 46 0 1 1 99.84 83'; // 240 degrees around (60, 60)
	const text = $derived(value === null ? null : String(Math.round(value * 10) / 10));
	const spoken = $derived(
		text === null
			? 'No score'
			: [limits ? text : `${text} out of 100`, caption, note].filter(Boolean).join(', ')
	);
	const min = $derived(limits ? limits[0] - 10 : 0);
	const max = $derived(limits ? limits[3] + 10 : 100);
</script>

<div
	class="gauge"
	class:plain={limits === null}
	{...limits === null
		? {}
		: {
				role: 'meter',
				'aria-label': label,
				'aria-valuemin': min,
				'aria-valuemax': max,
				'aria-valuenow': Math.min(max, Math.max(min, value ?? min)),
				'aria-valuetext': spoken
			}}
>
	{#if limits !== null}
		<svg viewBox="0 0 120 90" aria-hidden="true">
			{#if limits}
				{#each [1, 2, 3, 4, 5] as n (n)}
					<path
						class="band"
						d={ARC}
						pathLength="100"
						stroke-dasharray="19 100"
						stroke-dashoffset={-(n - 1) * 20 - 0.5}
						style:stroke="var(--rating-{n})"
					/>
				{/each}
				{#if value !== null}
					<polygon
						class="pointer"
						points="111,60 118,56 118,64"
						style:transform="rotate({150 + 240 * bandPosition(value, limits)}deg)"
					/>
				{/if}
			{:else}
				<path class="track" d={ARC} />
				<path
					class="fill"
					d={ARC}
					pathLength="100"
					stroke-dasharray="{value ?? 0} 100"
					style:stroke={tone && `var(${tone})`}
				/>
			{/if}
		</svg>
	{/if}
	<div class="text">
		<span class="figure">
			{#if text === null}–{:else}<Num value={text} />{/if}
		</span>
		{#if caption}<span style:color={tone && `var(${tone})`}>{caption}</span>{/if}
		{#if note}<span class="note">{note}</span>{/if}
	</div>
</div>

<style>
	.gauge {
		position: relative;
		width: 10rem;
		max-width: 100%;
		container-type: inline-size;
	}
	svg {
		display: block;
		width: 100%;
		overflow: visible; /* the pointer reaches below the box at the end of the scale */
	}
	path {
		fill: none;
		stroke-width: 7;
	}
	.track {
		stroke: var(--surface-2);
	}
	.pointer {
		fill: var(--text);
		transform-origin: 60px 60px;
	}
	.text {
		position: absolute;
		inset: 22% 0 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		font-size: var(--text-sm);
		line-height: 1.25;
	}
	.plain .text {
		position: static;
		align-items: flex-start;
	}
	/* shrinks with a narrow gauge, so it stays clear of the arc */
	.figure {
		font-size: min(var(--text-xl), 17.5cqi);
	}
	.note {
		color: var(--muted);
		font-size: var(--text-xs);
	}
	@media (prefers-reduced-motion: no-preference) {
		.fill {
			transition:
				stroke-dasharray 300ms,
				stroke 300ms;
		}
		.pointer {
			transition: transform 300ms;
		}
	}
</style>
