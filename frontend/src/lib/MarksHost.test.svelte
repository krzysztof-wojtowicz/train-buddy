<script lang="ts">
	import ActivityChart from './ActivityChart.svelte';
	import type { Streams } from './api';
	let { streams }: { streams: Streams } = $props();
	let marks = $state<number[]>([100]);
	export const set = (m: number[]) => (marks = m);
</script>

<ActivityChart {streams} family="ride" {marks} oncursor={() => {}} />
