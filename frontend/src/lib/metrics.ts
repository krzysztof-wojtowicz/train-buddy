import type { LoadDay } from './api';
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
