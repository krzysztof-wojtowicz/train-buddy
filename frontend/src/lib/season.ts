import type { SeasonEvent } from './api';

const rank = (e: SeasonEvent) =>
	e.type === 'race' ? `0${e.priority}` : `1${['illness', 'camp', 'trip', 'other'].indexOf(e.type)}`;

const order = (a: SeasonEvent, b: SeasonEvent) =>
	a.start_date.localeCompare(b.start_date) || a.id - b.id;

/** Events covering the day, earliest start first. */
export const eventsOn = (events: SeasonEvent[], day: string): SeasonEvent[] =>
	events.filter((e) => e.start_date <= day && day <= e.end_date).sort(order);

/** The event whose color the day shows: race A, B, C, illness, camp, trip, other. */
export const topEvent = (events: SeasonEvent[], day: string): SeasonEvent | undefined =>
	eventsOn(events, day).sort((a, b) => rank(a).localeCompare(rank(b)) || order(a, b))[0];

export function hoursToSeconds(text: string): number | null {
	const s = Math.round(Number(text.trim().replace(',', '.')) * 3600);
	return Number.isFinite(s) && s > 0 ? s : null;
}

export const secondsToHours = (s: number | null): string =>
	s ? String(+(s / 3600).toFixed(2)) : '';

/** ISO week-numbering year: the year of the Thursday of that week. */
export function isoYear(day: string): number {
	const d = new Date(`${day}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
	return d.getUTCFullYear();
}
