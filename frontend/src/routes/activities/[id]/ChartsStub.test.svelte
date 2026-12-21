<script lang="ts">
	let { oncursor }: { oncursor: (i: number | null) => void } = $props();
</script>

<div data-testid="charts"></div>
<button data-testid="hover" onclick={() => oncursor(0)}>hover</button>
