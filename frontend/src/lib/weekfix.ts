import type { PlanWeek } from './api';

const addDays = (iso: string, n: number) =>
	new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** A PlanWeek with seven empty days; `o` overrides week fields. */
export const planWeek = (monday: string, o: Partial<PlanWeek> = {}): PlanWeek => ({
	week_start: monday,
	number: 51,
	plan: null,
	push_state: 'empty',
	pushed_at: null,
	planned: { moving_time_s: 0, load: 0 },
	done: { moving_time_s: 0, load: 0, distance_m: null },
	sports: [],
	days: Array.from({ length: 7 }, (_, i) => ({
		date: addDays(monday, i),
		load: 0,
		ctl: 50,
		atl: 55,
		tsb: -5,
		projected: false,
		workouts: [],
		unplanned: [],
		check_in: null
	})),
	...o
});
