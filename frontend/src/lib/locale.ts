// Week semantics: Monday first. Units: metric only.
export function weekStart(d: Date): Date {
	const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
	s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
	return s;
}

export const weekDays = (d: Date): Date[] =>
	Array.from({ length: 7 }, (_, i) => {
		const day = weekStart(d);
		day.setDate(day.getDate() + i);
		return day;
	});

export const formatDistance = (m: number): string =>
	m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;

export const formatElevation = (m: number): string => `${Math.round(m)} m`;

export const formatSpeed = (mps: number): string => `${(mps * 3.6).toFixed(1)} km/h`;

export function formatPace(mps: number): string {
	const total = Math.round(1000 / mps);
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} min/km`;
}

export function formatDuration(s: number): string {
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	if (h > 0) return `${h} h ${m} min`;
	return m > 0 ? `${m} min` : `${Math.round(s)} s`;
}

// The activity's own local time (UTC + stored offset), independent of the browser's time zone.
export function formatLocalStart(iso: string, utcOffsetS: number): string {
	const local = new Date(Date.parse(iso) + utcOffsetS * 1000);
	return local.toLocaleString('en-GB', {
		timeZone: 'UTC',
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}

// The activity's local date without time of day ("Sun, 20 Dec 2026").
export const formatLocalDate = (iso: string, utcOffsetS: number): string =>
	new Date(Date.parse(iso) + utcOffsetS * 1000).toLocaleDateString('en-GB', {
		timeZone: 'UTC',
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric'
	});

// Seconds as m:ss, or h:mm:ss from one hour (chart axes, pace).
export function formatClock(s: number): string {
	const t = Math.round(s);
	const h = Math.floor(t / 3600);
	const mm = Math.floor((t % 3600) / 60);
	const ss = String(t % 60).padStart(2, '0');
	return h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

// Local calendar date as YYYY-MM-DD (toISOString would give the UTC date).
export const isoDate = (d: Date): string =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// "14–20 Dec" for a Monday-start week (ISO date), "30 Dec – 5 Jan" across months.
export function formatWeekRange(mondayIso: string): string {
	const a = new Date(`${mondayIso}T00:00:00Z`);
	const b = new Date(a.getTime() + 6 * 86400000);
	const f = (d: Date, o: Intl.DateTimeFormatOptions) =>
		d.toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
	return a.getUTCMonth() === b.getUTCMonth()
		? `${a.getUTCDate()}–${f(b, { day: 'numeric', month: 'short' })}`
		: `${f(a, { day: 'numeric', month: 'short' })} – ${f(b, { day: 'numeric', month: 'short' })}`;
}

// Calendar arithmetic on ISO dates in UTC, so it never drifts with DST or the browser's zone.
export const addDays = (iso: string, n: number): string =>
	new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// ISO Monday / Sunday of the week holding a date (Monday-first, local calendar).
export const mondayOf = (d: Date): string => isoDate(weekStart(d));
export const sundayOf = (mondayIso: string): string => addDays(mondayIso, 6);

export const weekLabel = (mondayIso: string, currentIso: string): string =>
	mondayIso === currentIso
		? 'This week'
		: mondayIso === addDays(currentIso, -7)
			? 'Last week'
			: mondayIso === addDays(currentIso, 7)
				? 'Next week'
				: formatWeekRange(mondayIso);

// First day of the month of an ISO date, a month shifted by n, and "December 2026".
export const monthStart = (iso: string): string => `${iso.slice(0, 8)}01`;
export const addMonths = (iso: string, n: number): string => {
	const d = new Date(`${monthStart(iso)}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() + n);
	return d.toISOString().slice(0, 10);
};
export const monthLabel = (iso: string): string =>
	new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
		timeZone: 'UTC',
		month: 'long',
		year: 'numeric'
	});

export const weekTag = (number: number): string => `W${number}`;

// "46m", "1h", "2h54": duration for compact tiles.
export function formatShortDuration(s: number): string {
	const m = Math.round(s / 60);
	return m < 60
		? `${m}m`
		: `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
}
