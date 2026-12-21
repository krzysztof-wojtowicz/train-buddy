import type { LoadDay, LoadWeek, Sport } from './api';

const DAY_MS = 86_400_000;

const weekAgoDate = (days: LoadDay[]) =>
	new Date(Date.parse(days.at(-1)!.date) - 7 * DAY_MS).toISOString().slice(0, 10);

/** The entry 7 days before the last one, or undefined. */
export const weekAgo = (days: LoadDay[]): LoadDay | undefined =>
	days.length ? days.find((d) => d.date === weekAgoDate(days)) : undefined;

/** Whole-number change of a metric against the entry 7 days before the last one, or null. */
export const weekChange = (days: LoadDay[], key: 'ctl' | 'atl' | 'tsb'): number | null => {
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

export const FAMILIES = ['run', 'ride', 'swim', 'gym', 'racket', 'target', 'other'] as const;

export const FAMILY_NAMES: Record<string, string> = {
	run: 'Run',
	ride: 'Ride',
	swim: 'Swim',
	gym: 'Gym',
	racket: 'Racket',
	target: 'Target',
	other: 'Other'
};

/** Family of a sport key; unknown or missing families count as `other`. */
export const familyOf = (key: string, sports: Sport[]): string => {
	const f = sports.find((x) => x.key === key)?.family;
	return FAMILIES.includes(f as (typeof FAMILIES)[number]) ? (f as string) : 'other';
};

/** Load share per sport family of one week, in fixed family order; empty without load. */
export const familyLoads = (week: LoadWeek, sports: Sport[]): { family: string; pct: number }[] => {
	const total = week.sports.reduce((a, s) => a + s.load, 0);
	if (total <= 0) return [];
	const sums: Record<string, number> = {};
	for (const s of week.sports) {
		const family = familyOf(s.sport_key, sports);
		sums[family] = (sums[family] ?? 0) + s.load;
	}
	return FAMILIES.filter((f) => sums[f] > 0).map((family) => ({
		family,
		pct: (sums[family] / total) * 100
	}));
};
