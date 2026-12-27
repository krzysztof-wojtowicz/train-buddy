import { afterEach, expect, test, vi } from 'vitest';
import {
	getActivity,
	getStreams,
	hideActivity,
	listActivities,
	listSports,
	saveFeedback,
	setSport
} from './api';

afterEach(() => vi.unstubAllGlobals());

const stub = () => {
	const f = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
	vi.stubGlobal('fetch', f);
	return f;
};
const calls = (f: ReturnType<typeof stub>) => f.mock.calls.map((c) => c as unknown[]);

test('read requests', async () => {
	// spec: activity-log / Activity list API / Newest first in pages (client)
	const f = stub();
	await listActivities(0, 50);
	await listActivities(50, 50, { sport: 'ride' });
	await getActivity('i1');
	await getStreams('i1');
	await listSports();
	expect(calls(f).map((c) => c[0])).toEqual([
		'/api/activities?offset=0&limit=50',
		'/api/activities?offset=50&limit=50&sport=ride',
		'/api/activities/i1',
		'/api/activities/i1/streams',
		'/api/sports'
	]);
});

test('write requests', async () => {
	// spec: activity-feedback / Feedback values / Save full feedback (client)
	const f = stub();
	await saveFeedback('i1', { rpe: 7, feel: 4, comment: 'ok' });
	await setSport('i1', null);
	const [fb, sp] = calls(f) as [string, RequestInit][];
	expect(fb[0]).toBe('/api/activities/i1/feedback');
	expect(fb[1].method).toBe('PUT');
	expect(JSON.parse(fb[1].body as string)).toEqual({ rpe: 7, feel: 4, comment: 'ok' });
	expect(sp[0]).toBe('/api/activities/i1/sport');
	expect(JSON.parse(sp[1].body as string)).toEqual({ sport_key: null });
});

test('errors are thrown', async () => {
	// spec: activity-log / Activity detail API / Activity not found (client)
	vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 404 }));
	await expect(getActivity('x')).rejects.toThrow('activity 404');
});

test('load requests', async () => {
	// spec: dashboard / Fitness chart / Default range (client URLs)
	const { getLoadDaily, getLoadWeeks } = await import('./api');
	const f = stub();
	await getLoadDaily('2026-09-20', '2026-12-20');
	await getLoadWeeks('2026-12-20', 8);
	expect(calls(f).map((c) => c[0])).toEqual([
		'/api/load/daily?start=2026-09-20&end=2026-12-20',
		'/api/load/weeks?until=2026-12-20&count=8'
	]);
});

test('list filters and hide requests', async () => {
	// spec: activity-log / Filter activities by name and date (client, with the family)
	const f = stub();
	await listActivities(0, 50, { q: 'Łódź', from: '2026-12-01', to: '2026-12-07', family: 'run' });
	await hideActivity('i1', true);
	const [list, hide] = calls(f) as [string, RequestInit][];
	expect(list[0]).toBe(
		'/api/activities?offset=0&limit=50&q=%C5%81%C3%B3d%C5%BA&from=2026-12-01&to=2026-12-07&family=run'
	);
	expect(hide[0]).toBe('/api/activities/i1/hidden');
	expect(hide[1].method).toBe('PUT');
	expect(JSON.parse(hide[1].body as string)).toEqual({ hidden: true });
});
