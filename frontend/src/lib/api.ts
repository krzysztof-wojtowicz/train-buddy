export async function fetchHealth(): Promise<boolean> {
	try {
		return (await fetch('/api/health', { signal: AbortSignal.timeout(3000) })).ok;
	} catch {
		return false;
	}
}

export type SyncStatus = {
	configured: boolean;
	running: boolean;
	initial_complete: boolean;
	initial_completed_at: string | null;
	backfill_complete: boolean;
	oldest_imported: string | null;
	pending_count: number;
	last_success_at: string | null;
	last_error: string | null;
	last_error_at: string | null;
	auth_failed: boolean;
	activity_count: number;
	wellness_count: number;
};

export async function getSyncStatus(): Promise<SyncStatus> {
	const r = await fetch('/api/sync/status');
	if (!r.ok) throw new Error(`sync status ${r.status}`);
	return (await r.json()) as SyncStatus;
}

export async function triggerSync(): Promise<void> {
	const r = await fetch('/api/sync', { method: 'POST' });
	if (!r.ok) throw new Error(`sync trigger ${r.status}`);
}

const day = (iso: string) => iso.slice(0, 10);

// The backend keeps last_error after a later success, so it is current only when newer than the last success.
export function syncLines(
	s: SyncStatus,
	fmt: (iso: string) => string = (iso) => new Date(iso).toLocaleString()
): string[] {
	if (!s.configured)
		return [
			'Not configured. Set TB_INTERVALS_ATHLETE_ID and TB_INTERVALS_API_KEY in backend/.env and restart the backend.'
		];
	const lines = [s.running ? 'Sync running' : 'Sync idle'];
	lines.push(s.initial_complete ? 'Initial sync complete' : 'Initial sync in progress');
	lines.push(
		s.backfill_complete
			? 'Backfill complete'
			: `Backfill in progress: oldest imported ${s.oldest_imported ? day(s.oldest_imported) : 'none yet'}, ${s.pending_count} pending`
	);
	lines.push(
		s.last_success_at ? `Last successful sync: ${fmt(s.last_success_at)}` : 'No successful sync yet'
	);
	if (
		s.last_error &&
		(!s.last_success_at || Date.parse(s.last_error_at ?? '') > Date.parse(s.last_success_at))
	)
		lines.push(`Last error${s.last_error_at ? ` (${fmt(s.last_error_at)})` : ''}: ${s.last_error}`);
	if (s.auth_failed) lines.push('Authentication failed: check the API key');
	lines.push(`${s.activity_count} activities, ${s.wellness_count} wellness days`);
	return lines;
}

export type Sport = {
	key: string;
	name: string;
	family: string;
	has_gps: boolean;
	indoor: boolean;
};

export type LoadMethod = 'power' | 'pace' | 'hr' | 'source' | 'rpe' | 'none';

export const LOAD_LABELS: Record<Exclude<LoadMethod, 'none'>, string> = {
	power: 'Power',
	pace: 'Pace',
	hr: 'HR',
	source: 'Source',
	rpe: 'RPE'
};

export const loadText = (load: number, method: Exclude<LoadMethod, 'none'>) =>
	`Load ${load} ${LOAD_LABELS[method]}`;

export type ActivitySummary = {
	id: string;
	name: string;
	start_time: string;
	utc_offset_s: number;
	sport_key: string;
	distance_m: number | null;
	moving_time_s: number | null;
	elevation_gain_m: number | null;
	avg_hr: number | null;
	has_feedback: boolean;
	load: number;
	load_method: LoadMethod;
};

export type ActivityPage = { items: ActivitySummary[]; has_more: boolean };

export type Origin = 'user' | 'source' | null;

export type Feedback = {
	rpe: number | null;
	rpe_origin: Origin;
	feel: number | null;
	feel_origin: Origin;
	comment: string | null;
	has_feedback: boolean;
};

export type ActivityDetail = {
	id: string;
	name: string;
	start_time: string;
	utc_offset_s: number;
	external_type: string;
	sport_key: string;
	mapped_sport_key: string;
	sport_overridden: boolean;
	distance_m: number | null;
	moving_time_s: number | null;
	elapsed_time_s: number | null;
	elevation_gain_m: number | null;
	avg_hr: number | null;
	max_hr: number | null;
	avg_power_w: number | null;
	detail_status: string;
	has_streams: boolean;
	feedback: Feedback;
	load: number;
	load_method: LoadMethod;
};

export type Streams = { sample_count: number; channels: Record<string, (number | null)[]> };

export type FeedbackIn = { rpe: number | null; feel: number | null; comment: string | null };

async function json<T>(r: Response, what: string): Promise<T> {
	if (!r.ok) throw new Error(`${what} ${r.status}`);
	return (await r.json()) as T;
}

const put = (url: string, body: unknown) =>
	fetch(url, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});

export const listSports = async (): Promise<Sport[]> => json(await fetch('/api/sports'), 'sports');

export async function listActivities(
	offset: number,
	limit: number,
	sport: string | null
): Promise<ActivityPage> {
	const q = new URLSearchParams({ offset: String(offset), limit: String(limit) });
	if (sport) q.set('sport', sport);
	return json(await fetch(`/api/activities?${q}`), 'activities');
}

export const getActivity = async (id: string): Promise<ActivityDetail> =>
	json(await fetch(`/api/activities/${encodeURIComponent(id)}`), 'activity');

export const getStreams = async (id: string): Promise<Streams> =>
	json(await fetch(`/api/activities/${encodeURIComponent(id)}/streams`), 'streams');

export const saveFeedback = async (id: string, body: FeedbackIn): Promise<ActivityDetail> =>
	json(await put(`/api/activities/${encodeURIComponent(id)}/feedback`, body), 'feedback');

export const setSport = async (id: string, sport_key: string | null): Promise<ActivityDetail> =>
	json(await put(`/api/activities/${encodeURIComponent(id)}/sport`, { sport_key }), 'sport');

export type LoadDay = {
	date: string;
	load: number;
	ctl: number;
	atl: number;
	tsb: number;
	hrv: number | null;
	resting_hr: number | null;
	sleep_s: number | null;
};

export type LoadWeek = {
	week_start: string;
	moving_time_s: number;
	load: number;
	sports: { sport_key: string; moving_time_s: number; load: number }[];
};

export const getLoadDaily = async (start: string, end: string): Promise<LoadDay[]> =>
	json(await fetch(`/api/load/daily?start=${start}&end=${end}`), 'load daily');

export const getLoadWeeks = async (until: string, count: number): Promise<LoadWeek[]> =>
	json(await fetch(`/api/load/weeks?until=${until}&count=${count}`), 'load weeks');
