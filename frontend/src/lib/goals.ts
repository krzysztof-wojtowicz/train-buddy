// Goal values as text (mcp-server design D9, D10). Stored values are SI.
import type { CurrentValues, GoalFamily, GoalStatus, GoalType } from './api.js';
import { addDays } from './locale.js';
import { hms } from './stats.js';
import { paceToSpeed, speedToPace } from './steps.js';

export const TYPE_LABELS: Record<GoalType, string> = {
	ftp: 'FTP',
	threshold_pace: 'Threshold pace',
	fitness: 'Fitness',
	weekly_time: 'Weekly time',
	race: 'Race',
	other: 'Other'
};
export const STATUS_LABELS: Record<GoalStatus, string> = {
	active: 'Active',
	achieved: 'Achieved',
	dropped: 'Dropped'
};

export const unit = (type: GoalType, family: GoalFamily | null): string =>
	type === 'threshold_pace'
		? family === 'swim'
			? '/100m'
			: '/km'
		: { ftp: 'W', fitness: 'CTL', weekly_time: 'h', race: '', other: '' }[type];

/** A value without its unit; "–" when unknown. */
export function formatValue(type: GoalType, family: GoalFamily | null, v: number | null): string {
	if (v === null) return '–';
	if (type === 'threshold_pace') return speedToPace(v, family === 'swim');
	if (type === 'weekly_time') return String(Math.round(v / 36) / 100);
	if (type === 'race') return hms(v);
	return String(Math.round(v));
}

export const valueText = (
	type: GoalType,
	family: GoalFamily | null,
	current: number | null,
	target: number | null
): string =>
	target === null
		? ''
		: type === 'race'
			? formatValue(type, family, target) // no current value
			: `${formatValue(type, family, current)} / ${formatValue(type, family, target)} ${unit(type, family)}`;

export const currentOf = (
	values: CurrentValues,
	type: GoalType,
	family: GoalFamily | null
): number | null =>
	({
		ftp: values.ftp,
		threshold_pace: family === 'swim' ? values.swim_pace : values.run_pace,
		fitness: values.fitness,
		weekly_time: values.weekly_time_s,
		race: null,
		other: null
	})[type];

/** The typed target as a stored value, or null when it is not one. */
export function parseTarget(
	type: GoalType,
	family: GoalFamily | null,
	text: string
): number | null {
	if (type === 'threshold_pace') return paceToSpeed(text, family === 'swim');
	if (type === 'race') {
		// all three parts, so "1:45" is never read as 105 seconds
		const m = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(text.trim());
		return (m && +m[1] * 3600 + +m[2] * 60 + +m[3]) || null;
	}
	const n = Number(text);
	if (!(n > 0 && Number.isFinite(n))) return null;
	return type === 'weekly_time' ? Math.round(n * 3600) : n;
}

export function autoName(type: GoalType, family: GoalFamily | null, target: string): string {
	const t = target.trim();
	if (!t || type === 'other') return '';
	if (type === 'weekly_time') return `${t} h a week`;
	if (type === 'threshold_pace') return `${family === 'swim' ? 'Swim' : 'Run'} pace ${t}`;
	return `${TYPE_LABELS[type]} ${t}`;
}

export function timeLeft(deadline: string, today: string): string {
	if (deadline < today) return 'Overdue';
	if (deadline === today) return 'today';
	if (deadline >= addDays(today, 14)) {
		return `${Math.floor((Date.parse(deadline) - Date.parse(today)) / (7 * 86400000))} weeks left`;
	}
	const days = (Date.parse(deadline) - Date.parse(today)) / 86400000;
	return days === 1 ? '1 day left' : `${days} days left`;
}

export const deadlineText = (deadline: string, today: string): string =>
	new Date(`${deadline}T00:00:00Z`).toLocaleDateString('en-GB', {
		timeZone: 'UTC',
		day: 'numeric',
		month: 'short',
		year: deadline.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric'
	});
