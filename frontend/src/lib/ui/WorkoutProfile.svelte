<script lang="ts">
	import type { Segment } from '../api';

	let { segments, height = 40 }: { segments: Segment[]; height?: number } = $props();

	// Intensity factor of each zone, as the backend estimates it (ZONE_IF).
	const ZONE_IF = [0.5, 0.65, 0.8, 0.95, 1.1, 1.3, 1.5];
	const zoneOf = (i: number) =>
		ZONE_IF.reduce((best, v, n) => (Math.abs(v - i) < Math.abs(ZONE_IF[best] - i) ? n : best), 0) +
		1;
	const FILL = {
		warmup: 'var(--step-warmup)',
		cooldown: 'var(--step-cooldown)',
		rest: 'var(--step-rest)',
		other: 'var(--step-other)'
	};
	// A missing duration takes 2% of the total (at least 1 unit), a missing intensity 10% height.
	const bars = $derived.by(() => {
		const total = segments.reduce((a, s) => a + (s.duration_s ?? 0), 0);
		let x = 0;
		return segments.map((s) => {
			const w = s.duration_s ?? Math.max(1, total * 0.02);
			const z = s.intensity === null ? null : zoneOf(s.intensity);
			const h = z === null ? 10 : Math.max(10, (z / 7) * 100);
			const fill =
				s.type === 'interval' || s.type === 'steady'
					? z
						? `var(--zone-${z})`
						: 'var(--step-rest)'
					: FILL[s.type];
			const bar = { x, w, h, fill, type: s.type, z };
			x += w;
			return bar;
		});
	});
	const width = $derived(bars.reduce((a, b) => a + b.w, 0));
</script>

<svg
	viewBox="0 0 {width} 100"
	preserveAspectRatio="none"
	width="100%"
	{height}
	role="img"
	aria-label="Workout profile"
>
	{#each bars as b (b.x)}
		<rect
			x={b.x}
			y={100 - b.h}
			width={b.w}
			height={b.h}
			fill={b.fill}
			data-type={b.type}
			data-zone={b.z}
			rx="1.5"
			stroke="var(--surface)"
			stroke-width="0.4"
			vector-effect="non-scaling-stroke"
		/>
	{/each}
</svg>
