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
