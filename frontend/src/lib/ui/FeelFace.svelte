<script lang="ts">
	// Mouth control-point height per feel: 1 frown ... 5 broad smile (design D10).
	const MOUTH = [10.5, 13, 15.5, 18, 20.5];
	const COLORS = [
		'var(--danger)',
		'var(--warning)',
		'var(--muted)',
		'color-mix(in srgb, var(--success) 60%, var(--muted))',
		'var(--success)'
	];
	let { value, size = 24 }: { value: number; size?: number } = $props();
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	aria-hidden="true"
	data-feel={value}
	style:color={COLORS[value - 1]}
>
	<circle cx="12" cy="12" r="9.5" />
	<path d="M8.5 9.5h.01M15.5 9.5h.01" stroke-width="2.4" />
	<path class="mouth" d="M8 15.5Q12 {MOUTH[value - 1]} 16 15.5" />
</svg>
