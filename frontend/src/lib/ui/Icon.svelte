<script lang="ts">
	const paths = {
		dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z',
		activities: 'M3 12h4l3-8 4 16 3-8h4',
		stats: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
		health: 'M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z',
		planner: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
		check: 'M5 12.5l4.5 4.5L19 7',
		edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
		prev: 'M15.5 5l-7 7 7 7',
		next: 'M8.5 5l7 7-7 7',
		settings:
			'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z'
	};
	let { name }: { name: keyof typeof paths } = $props();
</script>

<svg
	viewBox="0 0 24 24"
	width="16"
	height="16"
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	data-icon={name}
>
	<path d={paths[name]} />
</svg>
