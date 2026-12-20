<script lang="ts">
	import { splitUnit } from '../locale';
	let { value }: { value: string } = $props();
	const [num, unit] = $derived(splitUnit(value));
</script>

<span class="num">{num}</span>{#if unit}&nbsp;{unit}{/if}
