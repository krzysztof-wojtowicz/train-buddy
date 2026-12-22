<script lang="ts">
	import type { Lap } from './api';
	import { formatClock, formatDistance, formatPace, formatSpeed } from './locale';
	import Num from './ui/Num.svelte';

	let { laps, family }: { laps: Lap[]; family: string } = $props();

	const hasPower = $derived(laps.some((l) => l.avg_power !== null));
	const run = $derived(family === 'run');
	const dash = (v: number | null, f: (n: number) => string) => (v ? f(v) : '-');
</script>

<section>
	<h3>Laps</h3>
	<table>
		<thead>
			<tr>
				<th>#</th><th>Time</th><th>Distance</th><th>{run ? 'Pace' : 'Speed'}</th><th>Avg HR</th>
				{#if hasPower}<th>Avg power</th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each laps as l (l.idx)}
				<tr>
					<td><Num value={String(l.idx + 1)} /></td>
					<td><Num value={formatClock(l.elapsed_s)} /></td>
					<td><Num value={dash(l.distance_m, formatDistance)} /></td>
					<td><Num value={dash(l.avg_speed, run ? formatPace : formatSpeed)} /></td>
					<td><Num value={dash(l.avg_hr, (n) => `${Math.round(n)} bpm`)} /></td>
					{#if hasPower}<td><Num value={dash(l.avg_power, (n) => `${Math.round(n)} W`)} /></td>{/if}
				</tr>
			{/each}
		</tbody>
	</table>
</section>

<style>
	section {
		padding: var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	thead {
		border-bottom: 1px solid var(--border);
	}
	tbody tr:hover {
		background: var(--surface-2);
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: var(--text-sm);
		font-weight: normal;
		color: var(--text);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	th {
		color: var(--muted);
		font-weight: normal;
	}
	th,
	td {
		text-align: right;
		padding: 2px var(--space-1);
	}
	th:first-child,
	td:first-child {
		text-align: left;
	}
</style>
