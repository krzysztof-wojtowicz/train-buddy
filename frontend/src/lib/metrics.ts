import type { LoadDay, Recovery, WellnessDay } from './api';
import { formatDuration } from './locale';

export type Metric = {
	label: string;
	unit: string;
	pick: (d: LoadDay) => number | null;
	/** Latest value text; defaults to the rounded value with its unit. */
	format?: (v: number) => string;
};

export const METRICS: Metric[] = [
	{ label: 'HRV', unit: 'ms', pick: (d) => d.hrv },
	{ label: 'Resting HR', unit: 'bpm', pick: (d) => d.resting_hr },
	{
		label: 'Sleep',
		unit: 'h',
		pick: (d) => (d.sleep_s == null ? null : d.sleep_s / 3600),
		format: (h) => formatDuration(h * 3600)
	}
];

/** Trailing mean over the last 7 days that have a value; null when the window has none. */
export const rolling7 = (values: (number | null)[]): (number | null)[] =>
	values.map((_, i) => {
		const w = values.slice(Math.max(0, i - 6), i + 1).filter((v) => v !== null);
		return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
	});

/** Whole number with a space as the thousands separator, e.g. "9 812". */
export const num = (n: number): string => Math.round(n).toLocaleString('en').replace(/,/g, ' ');

export type HealthMetric = {
	key: string;
	label: string;
	unit: string;
	pick: (d: WellnessDay) => number | null;
	format?: (v: number) => string;
	/** Token name of the chart color. */
	color: string;
	kind: 'line' | 'bars';
	/** Normal range drawn behind the chart. */
	band?: (r: Recovery) => { low: number; high: number } | null;
};

const band = (mean: number | null, sd: number | null) =>
	mean === null || sd === null ? null : { low: mean - sd, high: mean + sd };

export const HEALTH_METRICS: HealthMetric[] = [
	{
		key: 'hrv',
		label: 'HRV',
		unit: 'ms',
		pick: (d) => d.hrv,
		color: '--metric-hr',
		kind: 'line',
		band: (r) => r.hrv_range && { low: r.hrv_range.low, high: r.hrv_range.high }
	},
	{
		key: 'resting_hr',
		label: 'Resting HR',
		unit: 'bpm',
		pick: (d) => d.resting_hr,
		color: '--metric-hr',
		kind: 'line',
		band: (r) => band(r.rhr_mean_60d, r.rhr_sd_60d)
	},
	{
		key: 'sleep',
		label: 'Sleep',
		unit: 'h',
		pick: (d) => (d.sleep_s == null ? null : d.sleep_s / 3600),
		format: (h) => formatDuration(h * 3600),
		color: '--metric-sleep',
		kind: 'bars'
	},
	{
		key: 'steps',
		label: 'Steps',
		unit: '',
		pick: (d) => d.steps,
		format: num,
		color: '--chart-2',
		kind: 'bars'
	},
	{
		key: 'floors',
		label: 'Floors',
		unit: '',
		pick: (d) => d.floors,
		format: num,
		color: '--chart-3',
		kind: 'bars'
	}
];
