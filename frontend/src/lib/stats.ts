import type { StatsDay, StatsGroup, StatsWeek } from './api';
import { addDays } from './locale';

export const PRESETS = [
	{ value: '7d', label: '7 days', days: 7 },
	{ value: '90d', label: '90 days', days: 90 },
	{ value: '1y', label: '1 year', days: 365 }
];

/** The last `days` days ending today (the weeks overlapping it are loaded). */
export const presetRange = (days: number, today: string): { from: string; to: string } => ({
	from: addDays(today, 1 - days),
	to: today
});

export const hasTraining = (weeks: StatsWeek[]): boolean => weeks.some((w) => w.sessions > 0);

export type SplitRow = {
	group: string;
	moving_time_s: number;
	distance_m: number | null;
	sessions: number;
	pct: number;
};

/** Time, distance and sessions per sport group over all weeks, longest first. */
export const splitTotals = (weeks: StatsWeek[]): SplitRow[] => {
	const sums = new Map<string, SplitRow>();
	for (const g of weeks.flatMap((w) => w.groups)) {
		const r = sums.get(g.group) ?? {
			group: g.group,
			moving_time_s: 0,
			distance_m: null,
			sessions: 0,
			pct: 0
		};
		r.moving_time_s += g.moving_time_s;
		r.sessions += g.sessions;
		if (g.distance_m !== null) r.distance_m = (r.distance_m ?? 0) + g.distance_m;
		sums.set(g.group, r);
	}
	const total = [...sums.values()].reduce((a, r) => a + r.moving_time_s, 0);
	return [...sums.values()]
		.map((r) => ({ ...r, pct: total ? (r.moving_time_s / total) * 100 : 0 }))
		.sort((a, b) => b.moving_time_s - a.moving_time_s);
};

/** Heatmap step 0-4 of a day's moving time: none, up to 45, 90, 150 min, more. */
export const heatLevel = (seconds: number): number =>
	seconds <= 0 ? 0 : seconds <= 2700 ? 1 : seconds <= 5400 ? 2 : seconds <= 9000 ? 3 : 4;

/** Tint strength in percent of a zone color: 10 for none, 60 for the column maximum. */
export const heatPct = (value: number, max: number): number =>
	max > 0 ? 10 + (50 * value) / max : 10;

/** Done against planned workouts of a week, as a percentage; null without a plan. */
export const compliancePct = (w: StatsWeek): number | null =>
	w.plan && w.plan.planned ? Math.round((100 * w.plan.done) / w.plan.planned) : null;

export const complianceTone = (pct: number): string =>
	pct >= 90 ? '--success' : pct >= 70 ? '--warning' : '--danger';

/** h:mm of seconds, "-" for none. */
export const hm = (s: number): string =>
	s > 0 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : '–';

/** h:mm:ss of seconds, a dash for none. */
export const hms = (s: number): string =>
	s > 0
		? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
		: '–';

/** One column of the volume chart. */
export type Bar = { start: string; label: string; groups: StatsGroup[] };

/** Oldest first; the weeks come newest first. */
export const weekBars = (weeks: StatsWeek[]): Bar[] =>
	weeks
		.toReversed()
		.map((w) => ({ start: w.week_start, label: dayMonth(w.week_start), groups: w.groups }));

export const dayBars = (days: StatsDay[]): Bar[] =>
	days.map((d) => {
		const weekday = new Date(`${d.date}T00:00:00Z`).toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			weekday: 'short'
		});
		// the date stays whole when a narrow axis label wraps
		return {
			start: d.date,
			label: `${weekday} ${dayMonth(d.date).replace(' ', '\u00a0')}`,
			groups: d.groups
		};
	});

/** "14 Dec" of an ISO date. */
export const dayMonth = (iso: string): string =>
	new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
		timeZone: 'UTC',
		day: 'numeric',
		month: 'short'
	});

/** ISO week number of a Monday, "W51". */
export const weekNumber = (monday: string): string => {
	const thursday = new Date(Date.parse(`${monday}T00:00:00Z`) + 3 * 86400000);
	const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1);
	return `W${Math.floor((thursday.getTime() - jan1) / (7 * 86400000)) + 1}`;
};

/** Every how many bars the axis takes a label so that neighbours never overlap. */
export const labelStep = (bars: number, labelWidth: number, width: number) =>
	width > 0 ? Math.max(1, Math.ceil((bars * labelWidth) / width)) : 1;
