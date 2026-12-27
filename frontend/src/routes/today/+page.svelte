<script lang="ts">
	import { onMount } from 'svelte';
	import { onReturn } from '#lib/on-return.js';
	import { isoDate } from '#lib/locale.js';
	import Today from './Today.svelte';

	let today = $state(isoDate(new Date()));
	let returns = $state(0);

	// A screen left open overnight must not save to yesterday.
	onMount(() =>
		onReturn(() => {
			today = isoDate(new Date());
			returns++;
		})
	);
</script>

{#key today}<Today {today} {returns} />{/key}
