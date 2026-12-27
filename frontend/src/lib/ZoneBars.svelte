<script lang="ts">
	import type { Zone } from './api';
	import { formatClock } from './locale';
	import Num from './ui/Num.svelte';

	let { kind, zones }: { kind: 'hr' | 'power' | 'pace'; zones: Zone[] } = $props();

	const META = {
		hr: { title: 'Heart rate zones', color: '--metric-hr' },
		power: { title: 'Power zones', color: '--metric-power' },
		pace: { title: 'Pace zones', color: '--metric-speed' }
	};
	// Pace bounds arrive as speeds in m/s; the slowest zone is the one that starts at 0.
	const pace = (mps: number) => formatClock(1000 / mps);
	const bound = (v: number) => (kind === 'pace' ? pace(v) : String(Math.round(v)));
	const unit = $derived({ hr: 'bpm', power: 'W', pace: 'min/km' }[kind]);
	function bounds(z: Zone): string {
		if (kind === 'pace')
			return z.high === null
				? `< ${bound(z.low)}`
				: z.low === 0
					? `> ${bound(z.high)}`
					: `${bound(z.high)}-${bound(z.low)}`;
		return z.high === null
			? `> ${bound(z.low)}`
			: z.low === 0
				? `< ${bound(z.high)}`
				: `${bound(z.low)}-${bound(z.high)}`;
	}
	const total = $derived(zones.reduce((a, z) => a + z.secs, 0));
	const share = (z: Zone) => (total ? Math.round((z.secs / total) * 100) : 0);
	// lighter for low zones, full color for the highest
	const fill = (i: number) =>
		`color-mix(in oklab, var(${META[kind].color}) ${35 + (65 * i) / Math.max(zones.length - 1, 1)}%, var(--surface))`;
</script>

<section>
	<h3>{META[kind].title}</h3>
	{#each zones as z, i (z.zone)}
		<div class="row">
			<span>Z{z.zone}</span>
			<span class="muted"><Num value="{bounds(z)} {unit}" /></span>
			<span class="bar"><span style:width="{share(z)}%" style:background={fill(i)}></span></span>
			<span class="pct"><Num value="{share(z)} %" /></span>
			<span class="time"><Num value={formatClock(z.secs)} /></span>
		</div>
	{/each}
</section>

<style>
	section {
		padding: var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		container-type: inline-size;
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: var(--text-sm);
		font-weight: normal;
		color: var(--text);
	}
	.row {
		display: grid;
		grid-template-columns: 2rem 8rem 1fr 3rem 4rem;
		gap: var(--space-1);
		align-items: center;
		font-size: var(--text-sm);
	}
	.muted {
		color: var(--muted);
	}
	.bar {
		height: 10px;
		background: var(--surface-2);
		border-radius: var(--radius-sm);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
	}
	.pct {
		text-align: left;
	}
	.time {
		text-align: right;
		color: var(--muted);
	}
	/* a narrow card (phone, the one-third column) puts the bar on its own line */
	@container (max-width: 22rem) {
		.row {
			grid-template-columns: 2rem minmax(0, 1fr) 3rem 4rem;
		}
		.bar {
			grid-column: 1 / -1;
			order: 1;
		}
	}
</style>
