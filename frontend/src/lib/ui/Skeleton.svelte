<script lang="ts">
	let {
		w = '100%',
		h = '1em',
		radius = 'var(--radius)'
	}: { w?: string; h?: string; radius?: string } = $props();
</script>

<span
	class="skeleton"
	aria-hidden="true"
	style:width={w}
	style:height={h}
	style:border-radius={radius}
></span>

<style>
	span {
		display: block;
		max-width: 100%;
	}
</style>
