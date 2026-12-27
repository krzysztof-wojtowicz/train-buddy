import type { LoadDay, LoadWeek, Sport } from './api';

const DAY_MS = 86_400_000;

/** A past or a projected day. */
type FormDay = Pick<LoadDay, 'date' | 'ctl' | 'atl' | 'tsb'>;

const weekAgoDate = (days: FormDay[]) =>
	new Date(Date.parse(days.at(-1)!.date) - 7 * DAY_MS).toISOString().slice(0, 10);

/** The entry 7 days before the last one, or undefined. */
export const weekAgo = (days: FormDay[]): FormDay | undefined =>
	days.length ? days.find((d) => d.date === weekAgoDate(days)) : undefined;

/** Whole-number change of a metric against the entry 7 days before the last one, or null. */
export const weekChange = (days: FormDay[], key: 'ctl' | 'atl' | 'tsb'): number | null => {
	const prev = weekAgo(days);
	return prev ? Math.round(days.at(-1)![key] - prev[key]) || 0 : null;
};

export const FATIGUE_RAMP = 10;

const bandDistance = (tsb: number) => Math.max(-30 - tsb, tsb - 20, 0);

/** Token name for a tile's change; what the change means depends on the metric. */
export const changeTone = (
	key: 'ctl' | 'atl' | 'tsb',
	change: number,
	tsbToday: number,
	tsbWeekAgo: number
): string => {
	if (change === 0) return '--muted';
	if (key === 'ctl') return change > 0 ? '--success' : '--danger';
	if (key === 'atl')
		return change >= FATIGUE_RAMP ? '--warning' : change < 0 ? '--success' : '--muted';
	const [now, ago] = [bandDistance(tsbToday), bandDistance(tsbWeekAgo)];
	if (now < ago) return '--success';
	return now === ago ? '--muted' : tsbToday < -30 ? '--danger' : '--warning';
};

export const formZone = (tsb: number): { name: string; color: string } =>
	tsb > 20
		? { name: 'Transition', color: '--warning' }
		: tsb > 5
			? { name: 'Fresh', color: '--accent' }
			: tsb >= -10
				? { name: 'Grey zone', color: '--muted' }
				: tsb >= -30
					? { name: 'Optimal', color: '--success' }
					: { name: 'High risk', color: '--danger' };

export const FAMILIES = [
	'run',
	'ride',
	'swim',
	'gym',
	'racket',
	'target',
	'winter',
	'other'
] as const;

export const FAMILY_NAMES: Record<string, string> = {
	run: 'Run',
	ride: 'Ride',
	swim: 'Swim',
	gym: 'Gym',
	racket: 'Racket',
	target: 'Target',
	winter: 'Winter',
	other: 'Other'
};

/** Family of a sport key; unknown or missing families count as `other`. */
export const familyOf = (key: string, sports: Sport[]): string => {
	const f = sports.find((x) => x.key === key)?.family;
	return FAMILIES.includes(f as (typeof FAMILIES)[number]) ? (f as string) : 'other';
};

export const GROUPS: Record<string, { label: string; color: string }> = {
	all_run: { label: 'All run', color: '--sport-run' },
	all_ride: { label: 'All ride', color: '--sport-ride' },
	orienteering: { label: 'Orienteering', color: '--sport-orienteering' },
	padel: { label: 'Padel', color: '--sport-racket' },
	disc_golf: { label: 'Disc golf', color: '--sport-target' },
	winter: { label: 'Winter', color: '--sport-winter' },
	other: { label: 'Other', color: '--sport-other' }
};

/** Week group of a sport key (design D9); unknown sports count as `other`. */
export const weekGroup = (key: string, sports: Sport[]): string =>
	key === 'run' || key === 'trail_run'
		? 'all_run'
		: key in GROUPS
			? key
			: familyOf(key, sports) === 'ride'
				? 'all_ride'
				: familyOf(key, sports) === 'winter'
					? 'winter'
					: 'other';

export type GroupTotal = {
	group: string;
	moving_time_s: number;
	distance_m: number | null;
	load: number;
	pct: number;
};

/** Time, distance and load per week group, highest load first; pct is the share of the week's load. */
export const groupTotals = (week: LoadWeek, sports: Sport[]): GroupTotal[] => {
	const total = week.sports.reduce((a, s) => a + s.load, 0);
	const sums = new Map<string, GroupTotal>();
	for (const s of week.sports) {
		const group = weekGroup(s.sport_key, sports);
		const g = sums.get(group) ?? { group, moving_time_s: 0, distance_m: null, load: 0, pct: 0 };
		g.moving_time_s += s.moving_time_s;
		g.load += s.load;
		if (s.distance_m !== null) g.distance_m = (g.distance_m ?? 0) + s.distance_m;
		sums.set(group, g);
	}
	return [...sums.values()]
		.map((g) => ({ ...g, pct: total > 0 ? (g.load / total) * 100 : 0 }))
		.sort((a, b) => b.load - a.load);
};

/** HRV 7-day average against the normal HRV range. */
export const hrvStatus = (
	avg: number | null,
	range: { low: number; high: number } | null
): { name: string; color: string } =>
	avg === null || range === null
		? { name: 'No baseline', color: '--muted' }
		: avg < range.low
			? { name: 'Low', color: '--warning' }
			: avg > range.high
				? { name: 'High', color: '--warning' }
				: { name: 'Balanced', color: '--success' };

/** Token name for each readiness level. */
export const READINESS_TONES = {
	Ready: '--success',
	Moderate: '--warning',
	Low: '--zone-5',
	'Very low': '--danger'
};

/** Place of a value on five equal rating arcs, 0 to 1; the open end bands are 10 units wide. */
export function bandPosition(value: number, limits: number[]): number {
	const edges = [limits[0] - 10, ...limits, limits[limits.length - 1] + 10];
	const i = limits.filter((l) => value >= l).length;
	const inside = (value - edges[i]) / (edges[i + 1] - edges[i]);
	return (i + Math.min(1, Math.max(0, inside))) / 5;
}

/** Token name for the resting heart rate difference to the 60-day mean. */
export const rhrTone = (diff: number): string => (diff >= 3 ? '--warning' : '--muted');

/** Token name for a sleep score: Garmin's Good or better, Fair, Poor bands. */
export const sleepTone = (score: number): string =>
	score >= 80 ? '--success' : score >= 60 ? '--warning' : '--danger';
