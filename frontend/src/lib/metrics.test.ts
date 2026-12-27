import { expect, test } from 'vitest';
import { HEALTH_METRICS, rolling7 } from './metrics';

test('rolling7 averages the days with values and keeps empty windows null', () => {
	// spec: health / Heart chart cards / Missing days
	expect(rolling7([null, 2, null, 4])).toEqual([null, 2, 2, 3]);
	const eight = [1, 1, 1, 1, 1, 1, 1, 8];
	expect(rolling7(eight)[7]).toBe(2); // the first day left the window
	expect(rolling7([1, null, null, null, null, null, null, null])[7]).toBeNull();
});

test('HRV band is the HRV range of the recovery summary', () => {
	// spec: health / Heart chart cards / HRV band
	const hrv = HEALTH_METRICS.find((m) => m.key === 'hrv')!;
	const hrv_range = { low: 46, high: 58, source: 'Garmin' };
	expect(hrv.band!({ hrv_range } as never)).toEqual({ low: 46, high: 58 });
	expect(hrv.band!({ hrv_range: null } as never)).toBeNull();
});

test('resting HR band is the 60-day mean plus or minus one SD', () => {
	// spec: health / Heart chart cards / Resting HR band
	const rhr = HEALTH_METRICS.find((m) => m.key === 'resting_hr')!;
	expect(rhr.band!({ rhr_mean_60d: 49, rhr_sd_60d: 2 } as never)).toEqual({ low: 47, high: 51 });
	expect(rhr.band!({ rhr_mean_60d: null, rhr_sd_60d: null } as never)).toBeNull();
});

test('each metric has its chart color and kind', () => {
	// spec: health / Steps and floors chart cards / Floors bars
	expect(HEALTH_METRICS.map((m) => [m.key, m.color, m.kind])).toEqual([
		['hrv', '--metric-hr', 'line'],
		['resting_hr', '--metric-hr', 'line'],
		['sleep', '--metric-sleep', 'bars'],
		['steps', '--chart-2', 'bars'],
		['floors', '--chart-3', 'bars']
	]);
});
