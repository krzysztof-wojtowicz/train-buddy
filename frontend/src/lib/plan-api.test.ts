import { afterEach, expect, test, vi } from 'vitest';
import {
	createWorkout,
	deleteWorkout,
	createTemplate,
	deleteTemplate,
	errorText,
	getZones,
	estimateWorkout,
	listTemplates,
	getPlanWeek,
	listPlanWeeks,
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
	note: '',
	steps: []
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
	await listPlanWeeks('2026-12-14', 6, '2026-12-23');
	expect(f).toHaveBeenCalledWith('/api/plan/weeks?from=2026-12-14&count=6&today=2026-12-23');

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
	await estimateWorkout('ride', []);
	expect(sent(f)[0]).toBe('/api/plan/estimate');
	expect(sent(f)[1].body).toBe('{"sport_key":"ride","steps":[]}');

	f = stub(200, []);
	await listTemplates();
	expect(sent(f)[0]).toBe('/api/plan/templates');

	f = stub(201);
	await createTemplate({ ...W, name: 't' });
	expect(sent(f)[0]).toBe('/api/plan/templates');
	expect(sent(f)[1].method).toBe('POST');

	f = stub(204);
	await deleteTemplate(3);
	expect(sent(f)[0]).toBe('/api/plan/templates/3');
	expect(sent(f)[1].method).toBe('DELETE');

	f = stub();
	await pushWeek('2026-12-21', '2026-12-20');
	expect(sent(f)[0]).toBe('/api/plan/weeks/2026-12-21/push?today=2026-12-20');
	expect(sent(f)[1].method).toBe('POST');
});

test('push surfaces the backend detail', async () => {
	stub(409, { detail: 'Sync is not configured' });
	await expect(pushWeek('2026-12-21', '2026-12-20')).rejects.toThrow('Sync is not configured');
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

test('errorText turns a validation list into one readable line', () => {
	// spec: workout-editor / Dialog messages / Error message spacing
	expect(errorText([{ loc: ['body', 'name'], msg: 'Field required' }])).toBe('Name: required');
	expect(errorText('Not in the past')).toBe('Not in the past');
	expect(errorText(undefined)).toBeNull();
});

test('getZones asks for the sport', async () => {
	// spec: workout-editor / Zone picker / Pick a heart-rate zone
	const f = stub(200, { hr: [] });
	await getZones('run');
	expect(f).toHaveBeenCalledWith('/api/plan/zones?sport_key=run');
});
