import type { PlanWeek, SeasonEvent, SportTotals } from './api';

const rank = (e: SeasonEvent) =>
	e.type === 'race' ? `0${e.priority}` : `1${['illness', 'camp', 'trip', 'other'].indexOf(e.type)}`;

const order = (a: SeasonEvent, b: SeasonEvent) =>
	a.start_date.localeCompare(b.start_date) || a.id - b.id;

/** The event whose color the day shows: race A, B, C, illness, camp, trip, other. */
export const topEvent = (events: SeasonEvent[], day: string): SeasonEvent | undefined =>
	events
		.filter((e) => e.start_date <= day && day <= e.end_date)
		.sort((a, b) => rank(a).localeCompare(rank(b)) || order(a, b))[0];

export const FOCUS = ['Base', 'Build', 'Peak', 'Taper', 'Race', 'Recovery', 'Transition'];
export const MAX_TARGET_S = 20 * 3600;
export const TARGET_STEP_S = 1800;

export type Ribbon = { event: SeasonEvent; start: number; end: number };

/** Events overlapping the week as columns 1-7, longest first so the shortest is drawn last, on top; equal lengths: races first. */
export function ribbons(events: SeasonEvent[], monday: string): Ribbon[] {
	const day = (iso: string) => Math.round((Date.parse(iso) - Date.parse(monday)) / 86400000);
	return events
		.filter((e) => day(e.start_date) <= 6 && day(e.end_date) >= 0)
		.map((event) => ({
			event,
			start: Math.max(day(event.start_date), 0) + 1,
			end: Math.min(day(event.end_date), 6) + 1
		}))
		.sort(
			(a, b) =>
				b.end - b.start - (a.end - a.start) ||
				rank(a.event).localeCompare(rank(b.event)) ||
				order(a.event, b.event)
		);
}

/** Each sport's share of the week's time: done up to the current week, planned after it. */
export function sportSplit(
	week: PlanWeek,
	currentMonday: string
): { family: string; fraction: number }[] {
	const time = (s: SportTotals) => (week.week_start > currentMonday ? s.planned_s : s.done_s);
	const total = week.sports.reduce((n, s) => n + time(s), 0);
	return total ? week.sports.map((s) => ({ family: s.family, fraction: time(s) / total })) : [];
}

export const eventLabel = (e: SeasonEvent): string =>
	e.type === 'race' ? `${e.priority} · ${e.name}` : e.name;

/** Suffix of the `--event-*` color token. */
export const eventShade = (e: SeasonEvent): string =>
	e.type === 'race' ? `race-${e.priority!.toLowerCase()}` : e.type;

/** "5 h" or "5 h 30 min": a target time without a "0 min". */
export const targetLabel = (s: number): string =>
	[s >= 3600 && `${Math.floor(s / 3600)} h`, s % 3600 && `${Math.round((s % 3600) / 60)} min`]
		.filter(Boolean)
		.join(' ') || '0 h';

/** The week's Time bar: fills as a share of the target, or of the larger value without one; each capped at the full width. */
export function timeBar(
	done: number,
	planned: number,
	target: number | null
): { planned: number; done: number } {
	const scale = target || Math.max(planned, done);
	const pct = (v: number) => (scale ? Math.min(100, (v / scale) * 100) : 0);
	return { planned: pct(planned), done: pct(done) };
}
