import type { PlanWeek, Sport } from './api';
import { familyOf } from './form';
import { addDays, addMonths, mondayOf } from './locale';

export type Dot = { family: string; kind: 'done' | 'planned' | 'skipped'; name: string };
export type Cell = {
	date: string;
	inMonth: boolean;
	today: boolean;
	dots: Dot[];
	href: string | null;
};

const local = (iso: string) => new Date(`${iso}T00:00:00`);

/** Mondays of the weeks shown for a month (Monday-first grid). */
export const monthMondays = (month: string): string[] => {
	const first = mondayOf(local(month));
	const last = mondayOf(local(addDays(addMonths(month, 1), -1)));
	const out: string[] = [];
	for (let m = first; m <= last; m = addDays(m, 7)) out.push(m);
	return out;
};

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
					dots.push({ family: familyOf(w.sport_key, sports), kind: w.status, name: w.name });
				else if (w.activity) {
					ids.push(w.activity.id);
					dots.push({
						family: familyOf(w.activity.sport_key, sports),
						kind: 'done',
						name: w.activity.name
					});
				}
			}
			for (const a of day?.unplanned ?? []) {
				ids.push(a.id);
				dots.push({ family: familyOf(a.sport_key, sports), kind: 'done', name: a.name });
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
