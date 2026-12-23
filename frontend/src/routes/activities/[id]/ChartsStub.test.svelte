<script lang="ts">
	let {
		oncursor,
		marks = [],
		hover = null
	}: {
		oncursor: (i: number | null) => void;
		marks?: number[];
		hover?: [number, number | null] | null;
	} = $props();
</script>

<div data-testid="charts" data-marks={marks.join(',')} data-hover={hover?.join(',') ?? ''}></div>
<button data-testid="hover" onclick={() => oncursor(0)}>hover</button>
