<script lang="ts">
	import ActivityChart from './ActivityChart.svelte';
	import type { Streams } from './api';
	let { streams }: { streams: Streams } = $props();
	let marks = $state<number[]>([100]);
	let hover = $state<[number, number | null] | null>(null);
	export const setHover = (h: typeof hover) => (hover = h);
	export const set = (m: number[]) => (marks = m);
</script>

<ActivityChart {streams} family="ride" {marks} {hover} oncursor={() => {}} />
