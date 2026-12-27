<script lang="ts">
	import type { ActivitySummary } from '#lib/api.js';
	import ActivityTile from '#lib/ui/ActivityTile.svelte';

	let { activity, family }: { activity: ActivitySummary; family: string } = $props();
</script>

<ActivityTile {activity} {family} label="Last activity" feedback />
