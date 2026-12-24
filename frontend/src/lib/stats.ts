import type { StatsPoint, StatsWeek } from './api';
import { addDays, formatClock, mondayOf, sundayOf } from './locale';

export const PRESETS = [
	{ value: '12w', label: '12 weeks', weeks: 12 },
	{ value: '6m', label: '6 months', weeks: 26 },
	{ value: '1y', label: '1 year', weeks: 52 }
];

/** Monday of the first week to Sunday of the current one, for a preset of `weeks` weeks. */
export const presetRange = (weeks: number, today: string): { from: string; to: string } => {
	const monday = mondayOf(new Date(`${today}T12:00:00`));
	return { from: addDays(monday, -7 * (weeks - 1)), to: sundayOf(monday) };
};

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

export type Threshold = 'ftp' | 'eftp' | 'lthr' | 'threshold_pace';
const unit = { ftp: 'W', eftp: 'W', lthr: 'bpm', threshold_pace: '/km' };
const label = { ftp: 'FTP', eftp: 'eFTP', lthr: 'LTHR', threshold_pace: 'Threshold pace' };
export const THRESHOLDS = Object.keys(unit) as Threshold[];

export type ThresholdView = { label: string; latest: string; change: string; tone: string };

/** Latest value, change since the first one and its tone; null without values. */
export function thresholdView(kind: Threshold, points: StatsPoint[]): ThresholdView | null {
	if (!points.length) return null;
	const first = points[0].value;
	const last = points.at(-1)!.value;
	// pace is stored as m/s: show seconds per km, where lower is better
	const pace = kind === 'threshold_pace';
	const [a, b] = pace ? [1000 / first, 1000 / last] : [first, last];
	const diff = Math.round(b) - Math.round(a);
	const text = pace ? formatClock(Math.abs(diff)) : String(Math.abs(diff));
	const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
	return {
		label: label[kind],
		latest: `${pace ? formatClock(b) : Math.round(b)} ${unit[kind]}`,
		change: `${sign}${text}${pace ? '' : ` ${unit[kind]}`}`,
		tone:
			diff === 0 || kind === 'lthr'
				? '--muted'
				: (pace ? diff < 0 : diff > 0)
					? '--success'
					: '--danger'
	};
}

/** Tint strength in percent of a zone color: 10 for none, 60 for the column maximum. */
export const heatPct = (value: number, max: number): number =>
	max > 0 ? 10 + (50 * value) / max : 10;

/** Done time against planned time of a week, as a percentage; null without a plan. */
export const compliancePct = (w: StatsWeek): number | null =>
	w.plan && w.plan.planned_s ? Math.round((100 * w.plan.done_s) / w.plan.planned_s) : null;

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
