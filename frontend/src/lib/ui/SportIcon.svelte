<script lang="ts">
	import { SPORT_ICONS } from './sport-icons.js';
	let { key, size = 16 }: { key: string; size?: number } = $props();
	// a week card asks by sport family, and these families are no sport keys
	const FAMILY: Record<string, string> = {
		gym: 'strength',
		racket: 'padel',
		target: 'disc_golf',
		winter: 'nordic_ski'
	};
	const icon = $derived(SPORT_ICONS[key] ? key : (FAMILY[key] ?? 'other'));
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
	data-sport-icon={icon}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- static markup from sport-icons.ts -->
	{@html SPORT_ICONS[icon]}
</svg>
