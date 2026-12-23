import { afterEach, expect, test, vi } from 'vitest';
import {
	createWorkout,
	deleteWorkout,
	estimateWorkout,
	getPlanWeek,
	pushWeek,
	updateWorkout,
	type WorkoutIn
} from './api';
import { addDays } from './locale';

afterEach(() => vi.unstubAllGlobals());

const W: WorkoutIn = {
	date: '2026-12-24',
	sport_key: 'ride',
	name: 'x',
	description: '',
	manual_duration_s: null,
	manual_load: null
};
const stub = (status = 200, body: unknown = {}) => {
	const f = vi.fn(() =>
		Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) })
	);
	vi.stubGlobal('fetch', f);
	return f;
};
const sent = (f: ReturnType<typeof stub>) => f.mock.calls[0] as unknown as [string, RequestInit];

test('plan calls build the expected URLs, methods and bodies', async () => {
	let f = stub();
	await getPlanWeek('2026-12-21', '2026-12-23');
	expect(f).toHaveBeenCalledWith('/api/plan/weeks/2026-12-21?today=2026-12-23');

	f = stub();
	await createWorkout(W, '2026-12-23');
	expect(sent(f)[0]).toBe('/api/plan/workouts?today=2026-12-23');
	expect(sent(f)[1]).toMatchObject({ method: 'POST', body: JSON.stringify(W) });

	f = stub();
	await updateWorkout(7, W, '2026-12-23');
	expect(sent(f)[0]).toBe('/api/plan/workouts/7?today=2026-12-23');
	expect(sent(f)[1].method).toBe('PUT');

	f = stub(204);
	await deleteWorkout(7);
	expect(sent(f)[0]).toBe('/api/plan/workouts/7');
	expect(sent(f)[1].method).toBe('DELETE');

	f = stub(200, null);
	await estimateWorkout('- 1h Z2');
	expect(sent(f)[0]).toBe('/api/plan/estimate');
	expect(sent(f)[1].body).toBe('{"description":"- 1h Z2"}');

	f = stub();
	await pushWeek('2026-12-21');
	expect(sent(f)[0]).toBe('/api/plan/weeks/2026-12-21/push');
	expect(sent(f)[1].method).toBe('POST');
});

test('push surfaces the backend detail', async () => {
	stub(409, { detail: 'Sync is not configured' });
	await expect(pushWeek('2026-12-21')).rejects.toThrow('Sync is not configured');
});

test('a forward-only 422 surfaces its detail', async () => {
	// spec: training-plan / Planning only forward / Move into the past rejected
	stub(422, { detail: 'Workouts cannot be planned in the past' });
	await expect(createWorkout(W, '2026-12-23')).rejects.toThrow('cannot be planned in the past');
});

test('week navigation crosses a year boundary', () => {
	expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
	expect(addDays('2027-01-04', -7)).toBe('2026-12-28');
});
