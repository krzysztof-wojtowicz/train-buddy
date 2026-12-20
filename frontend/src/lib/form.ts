import type { LoadDay, LoadWeek, Sport } from './api';

const DAY_MS = 86_400_000;

/** Whole-number change of a metric against the entry 7 days before the last one, or null. */
export const weekChange = (days: LoadDay[], key: 'ctl' | 'atl' | 'tsb'): number | null => {
	const today = days.at(-1);
	if (!today) return null;
	const ago = new Date(Date.parse(today.date) - 7 * DAY_MS).toISOString().slice(0, 10);
	const prev = days.find((d) => d.date === ago);
	return prev ? Math.round(today[key] - prev[key]) || 0 : null;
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
