<script lang="ts">
	let { value }: { value: string } = $props();
	// Odd indexes are the numbers (mono font); the rest is units and separators.
	const parts = $derived(value.split(/(-?\d[\d:.]*)/));
</script>

<!-- one element, so a flex or grid parent cannot pull a number and its unit apart -->
<span>
	{#each parts as p, i (i)}{#if i % 2}<span class="num">{p}</span>{:else}{p.replaceAll(
				' ',
				' '
			)}{/if}{/each}
</span>
