<script lang="ts">
	import { SPORT_ICONS } from './sport-icons.js';
	let { key, size = 16 }: { key: string; size?: number } = $props();
	const markup = $derived(SPORT_ICONS[key] ?? SPORT_ICONS.other);
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	data-sport-icon={SPORT_ICONS[key] ? key : 'other'}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- static markup from sport-icons.ts -->
	{@html markup}
</svg>
