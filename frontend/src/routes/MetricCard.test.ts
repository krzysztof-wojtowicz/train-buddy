import { afterEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

vi.mock('#lib/WellnessChart.svelte', async () => ({
	default: (await import('./ChartStub.test.svelte')).default
}));

import MetricCard from '#lib/MetricCard.svelte';
import { METRICS } from '#lib/metrics.js';

const day = (date: string, hrv: number | null) =>
	({ date, load: 0, ctl: 0, atl: 0, tsb: 0, hrv, resting_hr: 50, sleep_s: 28800 }) as never;
let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
});
const text = () => (document.body.textContent ?? '').replaceAll(' ', ' ');
const hrv = METRICS.find((x) => x.label === 'HRV')!;

test('latest value skips trailing gaps', () => {
	m = mount(MetricCard, {
		target: document.body,
		props: { days: [day('2026-12-18', 62), day('2026-12-19', null)], metric: hrv }
	});
	expect(text()).toContain('HRV 62 ms');
});

test('no data when the measure was never recorded', () => {
	m = mount(MetricCard, {
		target: document.body,
		props: { days: [day('2026-12-19', null)], metric: hrv }
	});
	expect(text()).toContain('No data');
});
