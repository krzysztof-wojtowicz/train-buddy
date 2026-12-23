import { expect, test } from 'vitest';
import { HEALTH_METRICS, rolling7 } from './metrics';

test('rolling7 averages the days with values and keeps empty windows null', () => {
	// spec: health / Metric chart / Missing days
	expect(rolling7([null, 2, null, 4])).toEqual([null, 2, 2, 3]);
	const eight = [1, 1, 1, 1, 1, 1, 1, 8];
	expect(rolling7(eight)[7]).toBe(2); // the first day left the window
	expect(rolling7([1, null, null, null, null, null, null, null])[7]).toBeNull();
});

test('HRV band is the 60-day mean plus or minus one SD', () => {
	// spec: health / Metric chart / HRV band
	const hrv = HEALTH_METRICS.find((m) => m.key === 'hrv')!;
	expect(hrv.band!({ hrv_mean_60d: 52, hrv_sd_60d: 6 } as never)).toEqual({ low: 46, high: 58 });
	expect(hrv.band!({ hrv_mean_60d: null, hrv_sd_60d: null } as never)).toBeNull();
});
