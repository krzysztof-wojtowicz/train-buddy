import { expect, test } from 'vitest';
import { syncSummary, type SyncStatus } from './api';

const base: SyncStatus = {
	configured: true,
	running: false,
	initial_complete: true,
	initial_completed_at: '2026-01-01T00:00:00Z',
	backfill_complete: true,
	oldest_imported: '2025-03-04T00:00:00Z',
	pending_count: 12,
	last_success_at: '2026-01-02T00:00:00Z',
	last_error: null,
	last_error_at: null,
	auth_failed: false,
	activity_count: 5,
	wellness_count: 6
};

test('Up to date', () => {
	// spec: intervals-sync / Settings screen shows sync / Up to date
	expect(syncSummary(base)).toMatchObject({
		state: 'ok',
		lastSync: '2026-01-02T00:00:00Z',
		backfill: null,
		error: null,
		activities: 5,
		wellness: 6
	});
});

test('Sync running', () => {
	// spec: intervals-sync / Settings screen shows sync / Sync running
	expect(syncSummary({ ...base, running: true }).state).toBe('running');
});

test('Not configured', () => {
	// spec: intervals-sync / Settings screen shows sync / Not configured
	expect(syncSummary({ ...base, configured: false }).state).toBe('unconfigured');
});

test('Backfill in progress shows the oldest date and pending count', () => {
	// spec: intervals-sync / Settings screen shows sync / Backfill in progress
	expect(syncSummary({ ...base, backfill_complete: false }).backfill).toEqual({
		oldest: '2025-03-04',
		pending: 12
	});
});

test('helper output never includes key material', () => {
	// spec: intervals-sync / API key is never exposed / Status does not reveal the key
	expect(JSON.stringify(syncSummary({ ...base, auth_failed: true }))).not.toMatch(
		/api_key=|secret/i
	);
});

test.each([
	['older than the last success', '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z', false],
	['newer than the last success', '2026-01-03T00:00:00Z', '2026-01-02T00:00:00Z', true],
	['with no success', '2026-01-03T00:00:00Z', null, true]
])('last error %s', (_n, errAt, okAt, shown) => {
	// spec: intervals-sync / Settings screen shows sync / Error after the last success
	const r = syncSummary({
		...base,
		last_error: 'boom',
		last_error_at: errAt,
		last_success_at: okAt
	});
	expect(r.error?.text).toBe(shown ? 'boom' : undefined);
	expect(r.state).toBe(shown ? 'error' : 'ok');
});

test('auth failure counts as an error', () => {
	// spec: intervals-sync / Settings screen shows sync / Error after the last success
	expect(syncSummary({ ...base, auth_failed: true })).toMatchObject({
		state: 'error',
		authFailed: true
	});
});
