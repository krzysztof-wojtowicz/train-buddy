<script lang="ts">
	import { untrack } from 'svelte';
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { ms } from '../motion';
	import Num from './Num.svelte';

	// A number that tweens to its new value; null shows a dash.
	let { value, fmt }: { value: number | null; fmt: (n: number) => string } = $props();
	const tw = new Tween(
		untrack(() => value ?? 0),
		{ easing: cubicOut }
	);
	$effect(() => {
		if (value !== null) void tw.set(value, { duration: ms() });
	});
</script>

{#if value === null}–{:else}<Num value={fmt(tw.current)} />{/if}
