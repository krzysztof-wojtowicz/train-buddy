<script lang="ts">
	const ICONS: Record<string, string> = {
		watch:
			'<rect x="7" y="7" width="10" height="10" rx="2.5"/><path d="M9 7l.7-4h4.6L15 7M9 17l.7 4h4.6l.7-4"/><path d="M12 10v2.3l1.5 1"/>',
		bike_computer:
			'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10 7h4M9 12l2 2 4-4"/>',
		zwift:
			'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M7 12l3-3 2.5 2.5L17 8"/>',
		other: '<rect x="5" y="5" width="14" height="14" rx="3"/><circle cx="12" cy="12" r="2.5"/>'
	};
	let { kind, size = 16 }: { kind: string; size?: number } = $props();
	const known = $derived(kind in ICONS ? kind : 'other');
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
	data-device-icon={known}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- static markup above -->
	{@html ICONS[known]}
</svg>
