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
