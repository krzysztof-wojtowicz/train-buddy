import { expect, test } from 'vitest';
import { syncLines, type SyncStatus } from './api';

const base: SyncStatus = {
	configured: true,
	running: false,
	initial_complete: true,
	initial_completed_at: '2026-01-01T00:00:00Z',
	backfill_complete: false,
	oldest_imported: '2025-03-04T00:00:00Z',
	pending_count: 12,
	last_success_at: '2026-01-02T00:00:00Z',
	last_error: null,
	last_error_at: null,
	auth_failed: false,
	activity_count: 5,
	wellness_count: 6
};

test('Not configured names the settings', () => {
	// spec: intervals-sync / Settings screen shows sync / Not configured
	const text = syncLines({ ...base, configured: false }).join('\n');
	expect(text).toContain('TB_INTERVALS_ATHLETE_ID');
	expect(text).toContain('TB_INTERVALS_API_KEY');
});

test('backfill line shows the oldest date and pending count', () => {
	// spec: intervals-sync / Sync status / Status during backfill
	expect(syncLines(base)).toContain('Backfill in progress: oldest imported 2025-03-04, 12 pending');
});

test('helper output never includes key material', () => {
	// spec: intervals-sync / API key is never exposed / Status does not reveal the key
	expect(JSON.stringify(syncLines({ ...base, auth_failed: true }))).not.toMatch(/api_key=|secret/i);
});

test.each([
	['older than the last success', '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z', false],
	['newer than the last success', '2026-01-03T00:00:00Z', '2026-01-02T00:00:00Z', true],
	['with no success', '2026-01-03T00:00:00Z', null, true]
])('last error %s', (_n, errAt, okAt, shown) => {
	const lines = syncLines({
		...base,
		last_error: 'boom',
		last_error_at: errAt,
		last_success_at: okAt
	});
	expect(lines.some((l) => l.includes('boom'))).toBe(shown);
});

test('last success is shown through the formatter, not as raw ISO', () => {
	const lines = syncLines(base, (iso) => `fmt(${iso})`);
	expect(lines).toContain('Last successful sync: fmt(2026-01-02T00:00:00Z)');
});
