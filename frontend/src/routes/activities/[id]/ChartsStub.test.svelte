<script lang="ts">
	let { oncursor, marks = [] }: { oncursor: (i: number | null) => void; marks?: number[] } =
		$props();
</script>

<div data-testid="charts" data-marks={marks.join(',')}></div>
<button data-testid="hover" onclick={() => oncursor(0)}>hover</button>
