import type { PlanWeek, Sport } from './api';
import { familyOf } from './form';
import { addDays, mondayOf } from './locale';

export type Dot = {
	family: string;
	sport: string;
	kind: 'done' | 'planned' | 'skipped';
	name: string;
};
export type Cell = {
	date: string;
	inMonth: boolean;
	today: boolean;
	dots: Dot[];
	href: string | null;
};

const local = (iso: string) => new Date(`${iso}T00:00:00`);

/** The 6 Mondays shown for a month (Monday-first grid), so the height never changes. */
export const monthMondays = (month: string): string[] =>
	Array.from({ length: 6 }, (_, i) => addDays(mondayOf(local(month)), 7 * i));

export function calendarDays(
	weeks: PlanWeek[],
	month: string,
	today: string,
	sports: Sport[]
): Cell[] {
	const byDate = new Map(weeks.flatMap((w) => w.days.map((d) => [d.date, d] as const)));
	return monthMondays(month).flatMap((monday) =>
		Array.from({ length: 7 }, (_, i): Cell => {
			const date = addDays(monday, i);
			const day = byDate.get(date);
			const dots: Dot[] = [];
			const ids: string[] = []; // ids of the activities behind the filled dots
			for (const w of day?.workouts ?? []) {
				if (w.status === 'skipped' || w.status === 'planned')
					dots.push({
						family: familyOf(w.sport_key, sports),
						sport: w.sport_key,
						kind: w.status,
						name: w.name
					});
				else if (w.activity) {
					ids.push(w.activity.id);
					dots.push({
						family: familyOf(w.activity.sport_key, sports),
						sport: w.activity.sport_key,
						kind: 'done',
						name: w.activity.name
					});
				}
			}
			for (const a of day?.unplanned ?? []) {
				ids.push(a.id);
				dots.push({
					family: familyOf(a.sport_key, sports),
					sport: a.sport_key,
					kind: 'done',
					name: a.name
				});
			}
			const single = dots.length === 1 ? ids[0] : undefined;
			return {
				date,
				inMonth: date.slice(0, 7) === month.slice(0, 7),
				today: date === today,
				dots,
				href: single ? `/activities/${single}` : dots.length ? `/planner?week=${monday}` : null
			};
		})
	);
}
