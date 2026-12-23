<script lang="ts">
	import MonthCalendar from '#lib/MonthCalendar.svelte';
	import type { Sport } from '#lib/api.js';
	let sports = $state<Sport[]>([]);
	export const set = (s: Sport[]) => (sports = s);
</script>

<MonthCalendar {sports} />
