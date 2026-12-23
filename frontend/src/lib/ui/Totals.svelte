<script lang="ts">
	import Num from '#lib/ui/Num.svelte';

	// time, distance and load as groups with dividers, load muted; `aligned` sets fixed columns
	let {
		time,
		distance = null,
		load,
		aligned = false
	}: { time: string; distance?: string | null; load: string; aligned?: boolean } = $props();
</script>

<span class="set" class:aligned>
	<span class="g"><Num value={time} /></span>
	{#if distance !== null}<span class="g"><Num value={distance} /></span>{/if}
	<span class="g ld"><Num value={load} /></span>
</span>

<style>
	.set {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
	.g + .g {
		padding-left: var(--space-2);
		border-left: 1px solid var(--border);
	}
	.ld {
		color: var(--muted);
	}
	.aligned {
		display: grid;
		grid-template-columns: 6rem 5rem 3rem;
		gap: 0;
	}
	.aligned .g {
		text-align: right;
		padding-right: var(--space-2);
	}
	.aligned .g:last-child {
		padding-right: 0;
	}
</style>
