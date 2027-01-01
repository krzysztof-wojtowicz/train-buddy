export type Connection = 'ok' | 'offline' | 'signed-out';

// Without a session Cloudflare Access redirects to its login on another origin. Followed, that
// fails like a lost connection, so the redirect itself is looked at (remote-access design D7).
export async function fetchHealth(): Promise<Connection> {
	try {
		const r = await fetch('/api/health', {
			redirect: 'manual',
			signal: AbortSignal.timeout(3000)
		});
		if (r.type === 'opaqueredirect' || r.status === 401) return 'signed-out';
		return r.ok ? 'ok' : 'offline';
	} catch {
		return 'offline';
	}
}

export type GarminStatus = {
	configured: boolean;
	last_success_at: string | null;
	last_error: string | null;
	last_error_at: string | null;
	auth_failed: boolean;
};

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
	garmin?: GarminStatus;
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

export type SyncSummary = {
	state: 'ok' | 'running' | 'error' | 'unconfigured';
	lastSync: string | null;
	backfill: { oldest: string | null; pending: number } | null;
	error: { text: string; at: string | null } | null;
	activities: number;
	wellness: number;
	authFailed: boolean;
};

// The backend keeps last_error after a later success, so it is current only when newer than the last success.
export function syncSummary(s: SyncStatus): SyncSummary {
	const stale =
		!!s.last_success_at && !(Date.parse(s.last_error_at ?? '') > Date.parse(s.last_success_at));
	const error = s.last_error && !stale ? { text: s.last_error, at: s.last_error_at } : null;
	return {
		state: !s.configured
			? 'unconfigured'
			: s.running
				? 'running'
				: error || s.auth_failed
					? 'error'
					: 'ok',
		lastSync: s.last_success_at,
		backfill: s.backfill_complete
			? null
			: { oldest: s.oldest_imported ? day(s.oldest_imported) : null, pending: s.pending_count },
		error,
		activities: s.activity_count,
		wellness: s.wellness_count,
		authFailed: s.auth_failed
	};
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
	`${load} ${LOAD_LABELS[method]}`;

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
	track: [number, number][] | null;
	profile: Segment[];
	load: number;
	load_method: LoadMethod;
	rpe: number | null;
	feel: number | null;
};

export type ActivityPage = { items: ActivitySummary[]; has_more: boolean };

export type Origin = 'user' | 'source' | null;

export type Feedback = {
	rpe: number | null;
	rpe_origin: Origin;
	feel: number | null;
	feel_origin: Origin;
	comment: string | null;
};

export type Device = { name: string | null; kind: string };
export type Zone = { zone: number; low: number; high: number | null; secs: number };
export type SegmentType = 'warmup' | 'interval' | 'rest' | 'cooldown' | 'other';
export type SegmentRow = {
	idx: number;
	type: SegmentType;
	start_offset_s: number;
	duration_s: number;
	moving_s: number | null;
	distance_m: number | null;
	avg_speed: number | null;
	avg_hr: number | null;
	max_hr: number | null;
	avg_power: number | null;
	avg_cadence: number | null;
	ascent_m: number | null;
	intensity: number | null;
	zone: number | null;
	corrected: boolean;
};
export type SegmentSource = 'device' | 'detected';
export type PlanMatch = { score: number; approximate: boolean; workout_name: string };
export type PlanCompare = {
	workout_name: string;
	planned_duration_s: number;
	planned_load: number;
	steps: {
		type: SegmentType;
		duration_s: number;
		intensity: number | null;
		target: string | null;
		lap: boolean;
		distance_m: number | null; // of a distance step; its duration is then derived
	}[];
	source: SegmentSource | null;
	step_scores: (number | null)[] | null;
	done: SegmentRow[] | null; // the recorded part of each step, extra laps joined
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
	avg_gap_speed: number | null;
	detail_status: string;
	has_streams: boolean;
	device: Device;
	zones: Partial<Record<'hr' | 'power' | 'pace', Zone[]>>;
	segments: { device: SegmentRow[] | null; detected: SegmentRow[] };
	workout_name: string | null; // of the planned workout it fulfils
	plan_match: PlanMatch | null;
	plan: PlanCompare | null;
	day_workouts: { id: number; name: string }[];
	livelox_url: string | null;
	workout_link: number | null; // the user's choice: a workout, 0 for none, null for automatic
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

export type ActivityFilter = {
	q?: string;
	from?: string;
	to?: string;
	sport?: string;
	family?: string;
};

export async function listActivities(
	offset: number,
	limit: number,
	filter: ActivityFilter = {}
): Promise<ActivityPage> {
	const q = new URLSearchParams({ offset: String(offset), limit: String(limit) });
	for (const [k, v] of Object.entries(filter)) if (v) q.set(k, v);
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

export const setName = async (id: string, name: string | null): Promise<ActivityDetail> =>
	json(await put(`/api/activities/${encodeURIComponent(id)}/name`, { name }), 'name');

export const setLivelox = async (id: string, url: string | null): Promise<ActivityDetail> =>
	json(await put(`/api/activities/${encodeURIComponent(id)}/livelox`, { url }), 'livelox');

export const setWorkoutLink = async (
	id: string,
	workout_id: number | null
): Promise<ActivityDetail> =>
	json(await put(`/api/activities/${encodeURIComponent(id)}/workout`, { workout_id }), 'workout');

export const setSegmentType = async (
	id: string,
	source: SegmentSource,
	idx: number,
	type: SegmentType | null
): Promise<ActivityDetail> =>
	json(
		await put(`/api/activities/${encodeURIComponent(id)}/segments/${source}/${idx}`, { type }),
		'segment'
	);

export const hideActivity = async (id: string, hidden: boolean): Promise<{ hidden: boolean }> =>
	json(await put(`/api/activities/${encodeURIComponent(id)}/hidden`, { hidden }), 'hide');

export type LoadDay = {
	date: string;
	load: number;
	moving_time_s: number;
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
	distance_m: number | null;
	sports: { sport_key: string; moving_time_s: number; distance_m: number | null; load: number }[];
};

export const getLoadDaily = async (start: string, end: string): Promise<LoadDay[]> =>
	json(await fetch(`/api/load/daily?start=${start}&end=${end}`), 'load daily');

export const getLoadWeeks = async (until: string, count: number): Promise<LoadWeek[]> =>
	json(await fetch(`/api/load/weeks?until=${until}&count=${count}`), 'load weeks');

export type Target = {
	kind: 'hr' | 'pace' | 'power';
	mode: 'zone' | 'absolute';
	low: number;
	high: number | null;
};
export type Step = {
	kind: 'step';
	type: 'warmup' | 'interval' | 'rest' | 'cooldown' | 'other';
	length: { unit: 's' | 'm' | 'lap'; value: number };
	target: Target | null;
};
export type Repeat = { kind: 'repeat'; count: number; steps: Step[] };

export type Segment = {
	type: Step['type'];
	duration_s: number | null;
	intensity: number | null;
};
// low is the previous zone's upper bound, high null for the open top zone; pace bounds are m/s.
export type ZoneBand = { zone: number; low: number; high: number | null };
export type Zones = {
	hr: ZoneBand[];
	power: ZoneBand[];
	pace: ZoneBand[];
	lthr: number | null;
	ftp: number | null;
	threshold_pace: number | null;
};

export const getZones = async (sport_key: string): Promise<Zones> =>
	json(await fetch(`/api/plan/zones?sport_key=${encodeURIComponent(sport_key)}`), 'zones');

export type Estimate = {
	duration_s: number;
	load: number;
	complete: boolean;
	missing: string[];
	segments: Segment[];
};

export type WorkoutIn = {
	date: string;
	sport_key: string;
	name: string;
	note: string;
	steps: (Step | Repeat)[];
};

export type Workout = WorkoutIn & {
	id: number;
	estimate: Estimate | null;
	duration_s: number | null;
	load: number | null;
	pushed: boolean;
};

export type ActivityRef = {
	id: string;
	name: string;
	sport_key: string;
	moving_time_s: number;
	load: number;
	distance_m: number | null;
	rpe: number | null;
	feel: number | null;
	profile: Segment[];
	plan_match: PlanMatch | null;
};

export type WeekWorkout = Workout & {
	status: 'planned' | 'done' | 'modified' | 'skipped';
	activity: ActivityRef | null;
};

export type PlanDay = {
	date: string;
	load: number;
	ctl: number;
	atl: number;
	tsb: number;
	projected: boolean;
	workouts: WeekWorkout[];
	unplanned: ActivityRef[];
	check_in: CheckIn | null;
};

export type PushState = 'empty' | 'pushed' | 'not_pushed';
type Totals = { moving_time_s: number; load: number };

export type SportTotals = {
	family: string;
	done_s: number;
	distance_m: number | null;
	load: number;
	planned_s: number;
};

export type PlanWeek = {
	week_start: string;
	number: number;
	plan: WeekPlanIn | null;
	push_state: PushState;
	pushed_at: string | null;
	planned: Totals;
	done: Totals & { distance_m: number | null };
	sports: SportTotals[];
	days: PlanDay[];
};

export type PushResult = {
	push_state: PushState;
	pushed_at: string | null;
	failed: { workout_id: number; name: string; detail: string }[];
};

const send = (method: string, url: string, body?: unknown) =>
	fetch(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	});

export const getPlanWeek = async (monday: string, today: string): Promise<PlanWeek> =>
	json(await fetch(`/api/plan/weeks/${monday}?today=${today}`), 'plan week');

export const listPlanWeeks = async (
	from: string,
	count: number,
	today: string
): Promise<PlanWeek[]> =>
	json(await fetch(`/api/plan/weeks?from=${from}&count=${count}&today=${today}`), 'plan weeks');

// A string detail is shown as is, a FastAPI 422 list becomes "Name: required; ...".
export function errorText(detail: unknown): string | null {
	if (typeof detail === 'string') return detail;
	if (!Array.isArray(detail) || !detail.length) return null;
	return detail
		.map((d: { loc?: (string | number)[]; msg?: string }) => {
			const f = d.loc?.find((x): x is string => typeof x === 'string' && x !== 'body') ?? '';
			const msg = (d.msg ?? 'invalid').replace(/^(Field|Value error, )/, '').trim();
			return f ? `${f[0].toUpperCase()}${f.slice(1).replaceAll('_', ' ')}: ${msg}` : msg;
		})
		.join('; ');
}

// Backend errors carry a readable detail (forward-only 422, push 409, validation lists).
async function jsonDetail<T>(r: Response, what: string): Promise<T> {
	if (!r.ok) {
		const d = ((await r.json().catch(() => ({}))) as { detail?: unknown }).detail;
		throw new Error(errorText(d) ?? `${what} ${r.status}`);
	}
	return (await r.json()) as T;
}

const saveWorkout = (r: Response, what: string) => jsonDetail<Workout>(r, what);

export const createWorkout = async (body: WorkoutIn, today: string): Promise<Workout> =>
	saveWorkout(await send('POST', `/api/plan/workouts?today=${today}`, body), 'create workout');

// Also for a past workout, which is otherwise read-only.
export const updateWorkoutNote = async (
	id: number,
	note: string,
	today: string
): Promise<Workout> =>
	saveWorkout(
		await send('PUT', `/api/plan/workouts/${id}/note?today=${today}`, { note }),
		'save note'
	);

export const updateWorkout = async (
	id: number,
	body: WorkoutIn,
	today: string,
	position?: number
): Promise<Workout> =>
	saveWorkout(
		await send(
			'PUT',
			`/api/plan/workouts/${id}?today=${today}${position === undefined ? '' : `&position=${position}`}`,
			body
		),
		'update workout'
	);

export async function deleteWorkout(id: number): Promise<void> {
	const r = await send('DELETE', `/api/plan/workouts/${id}`);
	if (!r.ok) throw new Error(`delete workout ${r.status}`);
}

export const estimateWorkout = async (
	sport_key: string,
	steps: (Step | Repeat)[]
): Promise<Estimate | null> =>
	json(await send('POST', '/api/plan/estimate', { sport_key, steps }), 'estimate');

export type TemplateIn = Pick<WorkoutIn, 'sport_key' | 'name' | 'note' | 'steps'>;
export type Template = TemplateIn & { id: number };

export const listTemplates = async (): Promise<Template[]> =>
	json(await fetch('/api/plan/templates'), 'templates');

export const createTemplate = async (body: TemplateIn): Promise<Template> =>
	jsonDetail<Template>(await send('POST', '/api/plan/templates', body), 'create template');

export async function deleteTemplate(id: number): Promise<void> {
	const r = await send('DELETE', `/api/plan/templates/${id}`);
	if (!r.ok) throw new Error(`delete template ${r.status}`);
}

export async function pushWeek(monday: string, today: string): Promise<PushResult> {
	return jsonDetail<PushResult>(
		await send('POST', `/api/plan/weeks/${monday}/push?today=${today}`),
		'push'
	);
}

export type Recovery = {
	hrv: number | null;
	resting_hr: number | null;
	sleep_7d_s: number | null;
	hrv_range: { low: number; high: number; source: 'Garmin' | 'baseline' } | null;
	hrv_7d: number | null;
	hrv_mean_60d: number | null;
	hrv_sd_60d: number | null;
	rhr_7d: number | null;
	rhr_mean_60d: number | null;
	rhr_sd_60d: number | null;
	sleep: { date: string; seconds: number; score: number | null } | null;
};

export const getRecovery = async (today: string): Promise<Recovery> =>
	json(await fetch(`/api/wellness/recovery?today=${today}`), 'recovery');

export type Readiness = {
	date: string;
	score: number | null;
	level: 'Ready' | 'Moderate' | 'Low' | 'Very low' | null;
	provisional: boolean;
	parts: Record<'hrv' | 'sleep' | 'load' | 'rhr' | 'check_in', number | null>;
};

export const getReadiness = async (today: string): Promise<Readiness> =>
	json(await fetch(`/api/readiness?today=${today}`), 'readiness');

export type Vo2max = { value: number; date: string; source: 'Garmin' | 'intervals.icu' };
export type Rating = 'Poor' | 'Fair' | 'Good' | 'Excellent' | 'Superior';
type Vo2maxRated = Vo2max & {
	previous: { value: number; date: string } | null;
	rating: Rating | null;
	limits: number[] | null;
};
export type Performance = {
	vo2max_run: Vo2maxRated | null;
	vo2max_ride: Vo2maxRated | null;
	races: { distance_m: number; seconds: number; previous_seconds: number | null }[];
};

export const getPerformance = async (today: string): Promise<Performance> =>
	json(await fetch(`/api/performance?today=${today}`), 'performance');

type Vo2maxPoint = { date: string; value: number };
export type Vo2maxHistory = { run: Vo2maxPoint[]; ride: Vo2maxPoint[] };

export const getVo2maxHistory = async (): Promise<Vo2maxHistory> =>
	json(await fetch('/api/performance/vo2max'), 'VO2 max history');

export type EventType = 'race' | 'trip' | 'camp' | 'illness' | 'other';
export type EventIn = {
	type: EventType;
	name: string;
	start_date: string;
	end_date: string;
	priority: 'A' | 'B' | 'C' | null;
	note: string;
};
export type SeasonEvent = EventIn & { id: number };
export type WeekPlanIn = { focus: string; target_time_s: number | null };
export type SeasonSummary = {
	next_race: SeasonEvent | null;
	next_a_race: SeasonEvent | null;
	fitness: { ctl: number; tsb: number; ctl_change: number; tsb_change: number };
	week: { planned_load: number; done_load: number };
	completion_pct: number | null;
	upcoming: SeasonEvent[];
};

export const getSeasonSummary = async (today: string): Promise<SeasonSummary> =>
	json(await fetch(`/api/season/summary?today=${today}`), 'season summary');

export const listSeasonEvents = async (from: string, to: string): Promise<SeasonEvent[]> =>
	json(await fetch(`/api/season/events?from=${from}&to=${to}`), 'events');

export const createEvent = async (body: EventIn): Promise<SeasonEvent> =>
	jsonDetail(await send('POST', '/api/season/events', body), 'create event');

export const updateEvent = async (id: number, body: EventIn): Promise<SeasonEvent> =>
	jsonDetail(await send('PUT', `/api/season/events/${id}`, body), 'update event');

export async function deleteEvent(id: number): Promise<void> {
	const r = await send('DELETE', `/api/season/events/${id}`);
	if (!r.ok) throw new Error(`delete event ${r.status}`);
}

export async function saveWeekPlan(monday: string, body: WeekPlanIn): Promise<void> {
	const r = await send('PUT', `/api/season/weeks/${monday}`, body);
	if (!r.ok) {
		const d = ((await r.json().catch(() => ({}))) as { detail?: unknown }).detail;
		throw new Error(errorText(d) ?? `save week ${r.status}`);
	}
}

export type StatsGroup = {
	group: string;
	moving_time_s: number;
	sessions: number;
	distance_m: number | null;
	ascent_m: number | null;
	load: number;
	hr_zones_s: number[];
};
export type StatsPlan = { planned: number; done: number; planned_s: number; done_s: number };
export type StatsWeek = {
	week_start: string;
	moving_time_s: number;
	sessions: number;
	distance_m: number | null;
	ascent_m: number | null;
	load: number;
	feel: number | null;
	rpe: number | null;
	groups: StatsGroup[];
	plan: StatsPlan | null;
};
export const getStatsWeeks = async (
	from: string,
	to: string,
	today: string
): Promise<StatsWeek[]> =>
	json(await fetch(`/api/stats/weeks?from=${from}&to=${to}&today=${today}`), 'stats weeks');

export type StatsDay = { date: string; groups: StatsGroup[] };
export const getStatsDays = async (from: string, to: string): Promise<StatsDay[]> =>
	json(await fetch(`/api/stats/days?from=${from}&to=${to}`), 'stats days');

export type WellnessDay = {
	date: string;
	hrv: number | null;
	resting_hr: number | null;
	sleep_s: number | null;
	sleep_score: number | null;
	sleep_quality: number | null;
	steps: number | null;
	floors: number | null;
};

export const getWellnessSeries = async (from: string, to: string): Promise<WellnessDay[]> =>
	json(await fetch(`/api/wellness/series?from=${from}&to=${to}`), 'wellness series');

export type AthleteNotes = { text: string; updated_at: string | null };

export const getAthleteNotes = async (): Promise<AthleteNotes> =>
	json(await fetch('/api/athlete-notes'), 'athlete notes');

export const saveAthleteNotes = async (text: string): Promise<AthleteNotes> =>
	json(await put('/api/athlete-notes', { text }), 'save athlete notes');

export type AthleteProfile = { birth_date: string | null; sex: 'male' | 'female' | null };

export const getAthleteProfile = async (): Promise<AthleteProfile> =>
	json(await fetch('/api/athlete-profile'), 'athlete profile');

export const saveAthleteProfile = async (body: AthleteProfile): Promise<AthleteProfile> =>
	json(await put('/api/athlete-profile', body), 'save athlete profile');

export type GoalType = 'ftp' | 'threshold_pace' | 'fitness' | 'weekly_time' | 'race' | 'other';
export type GoalFamily = 'run' | 'swim';
export type GoalStatus = 'active' | 'achieved' | 'dropped';
// Values are SI: W, m/s, CTL points, seconds. A PUT replaces all of these.
export type GoalIn = {
	type: GoalType;
	name: string;
	family: GoalFamily | null;
	target_value: number | null;
	deadline: string | null;
	event_id: number | null;
	status: GoalStatus;
};
export type Goal = GoalIn & {
	id: number;
	start_value: number | null;
	current: number | null;
	progress: number | null;
};
export type CurrentValues = {
	ftp: number | null;
	run_pace: number | null;
	swim_pace: number | null;
	fitness: number | null;
	weekly_time_s: number | null;
};
export type Goals = { current: CurrentValues; goals: Goal[] };

export const getGoals = async (today: string): Promise<Goals> =>
	json(await fetch(`/api/goals?today=${today}`), 'goals');

export const createGoal = async (body: GoalIn, today: string): Promise<Goal> =>
	jsonDetail(await send('POST', `/api/goals?today=${today}`, body), 'create goal');

export const updateGoal = async (id: number, body: GoalIn, today: string): Promise<Goal> =>
	jsonDetail(await send('PUT', `/api/goals/${id}?today=${today}`, body), 'update goal');

export async function deleteGoal(id: number): Promise<void> {
	const r = await send('DELETE', `/api/goals/${id}`);
	if (!r.ok) throw new Error(`delete goal ${r.status}`);
}

// Every event, past ones included: a goal may link to one that is over.
export const listAllSeasonEvents = async (): Promise<SeasonEvent[]> =>
	json(await fetch('/api/season/events'), 'events');

// A PUT replaces the whole day.
export type CheckInIn = {
	energy: number | null;
	soreness: number | null;
	stress: number | null;
	mood: number | null;
	alcohol: number | null; // the day before: 0 none, 1 some, 2 a lot
	note: string;
};
export type CheckIn = CheckInIn & { date: string; updated_at: string | null };

export const getCheckIn = async (date: string): Promise<CheckIn> =>
	json(await fetch(`/api/check-in/${date}`), 'check-in');

export const getCheckIns = async (from: string, to: string): Promise<CheckIn[]> =>
	json(await fetch(`/api/check-ins?from=${from}&to=${to}`), 'check-ins');
export const saveCheckIn = async (date: string, body: CheckInIn): Promise<CheckIn> =>
	json(await put(`/api/check-in/${date}`, body), 'save check-in');

export type Place = { name: string; lat: number; lon: number };
export type Town = Place & { region: string | null; country: string | null };
export type Weather = {
	place: string;
	condition: string | null;
	temp_min: number | null;
	temp_max: number | null;
	rain_pct: number | null;
	wind_kmh: number | null;
};

export const searchPlaces = async (q: string): Promise<Town[]> =>
	json(await fetch(`/api/places?q=${encodeURIComponent(q)}`), 'places');

export const getPlace = async (): Promise<Place | null> => json(await fetch('/api/place'), 'place');

export const savePlace = async ({ name, lat, lon }: Place): Promise<Place> =>
	json(await put('/api/place', { name, lat, lon }), 'save place');

export async function removePlace(): Promise<void> {
	const r = await fetch('/api/place', { method: 'DELETE' });
	if (!r.ok) throw new Error(`remove place ${r.status}`);
}

// null while no place is set
export const getWeather = async (): Promise<Weather | null> =>
	json(await fetch('/api/weather'), 'weather');

export const getCalendarPath = async (): Promise<string> =>
	(await json<{ path: string }>(await fetch('/api/calendar-address'), 'calendar address')).path;

export const replaceCalendarPath = async (): Promise<string> =>
	(
		await json<{ path: string }>(
			await send('POST', '/api/calendar-address'),
			'new calendar address'
		)
	).path;

export type NotificationSettings = { time: string; public_key: string };

const done = (r: Response, what: string) => {
	if (!r.ok) throw new Error(`${what} ${r.status}`);
};

export const getNotifications = async (): Promise<NotificationSettings> =>
	json(await fetch('/api/notifications'), 'notifications');

export const saveNotificationTime = async (time: string): Promise<NotificationSettings> =>
	json(await put('/api/notifications', { time }), 'save notification time');

export const saveDevice = async (device: PushSubscriptionJSON): Promise<void> =>
	done(await put('/api/notifications/device', device), 'save device');

export const removeDevice = async (endpoint: string): Promise<void> =>
	done(await send('POST', '/api/notifications/device/remove', { endpoint }), 'remove device');

// The status tells a device that is gone (404) from a push service that failed.
export const testNotification = async (endpoint: string): Promise<number> =>
	(await send('POST', '/api/notifications/device/test', { endpoint })).status;
