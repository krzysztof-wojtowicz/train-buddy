// uPlot hangs on a zero-span scale, so a flat or single-value series needs a padded range.
export const paddedRange = (_u: unknown, min: number, max: number): [number, number] =>
	min === max ? [min - 1, max + 1] : [min, max];

// Load bars sit in the lower quarter of the plot; all-zero load still needs a non-zero span.
export const loadRange = (_u: unknown, _min: number, max: number): [number, number] => [
	0,
	max > 0 ? max * 4 : 1
];

// Indices of values with no non-null neighbour: a line draws nothing for them, so they get a point.
export const isolated = (values: (number | null)[]): number[] =>
	values.flatMap((v, i) =>
		v != null && values[i - 1] == null && values[i + 1] == null ? [i] : []
	);

// Bars start at zero with headroom; half a day either side keeps the end bars inside the plot.
export const barRange = (_u: unknown, _min: number, max: number): [number, number] => [
	0,
	max > 0 ? max * 1.1 : 1
];
// Local midnight, where uPlot puts its day ticks, so each label stands under its point or bar.
// shortcut: where DST skips midnight one date is labelled twice; fix if used there
export const dayStart = (date: string) => Date.parse(`${date}T00:00`) / 1000;

// The y range of a line with a normal band: the band is drawn by hand, so it has to fit the scale.
export const bandRange = (
	min: number | null,
	max: number | null,
	band: { low: number; high: number }
) => paddedRange(null, Math.min(min ?? band.low, band.low), Math.max(max ?? band.high, band.high));

export const dayPad = (_u: unknown, min: number, max: number): [number, number] => [
	min - 43200,
	max + 43200
];

// Breaks of more than `days` between neighbouring readings, as index pairs, and the readings with no other within reach.
export const breaks = (xs: ArrayLike<number>, ys: ArrayLike<number | null>, days: number) => {
	const known = Array.from(ys, (v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
	// rounded, as a day with a clock change has 23 or 25 hours
	const far = (a?: number, b?: number) =>
		a === undefined || b === undefined || Math.round((xs[b] - xs[a]) / 86400) > days;
	return {
		gaps: known.slice(1).flatMap((b, k) => (far(known[k], b) ? [[known[k], b]] : [])),
		alone: known.filter((i, k) => far(known[k - 1], i) && far(i, known[k + 1]))
	};
};

// The value in force at an index: the last one up to it, before the first reading the first one.
export const heldAt = (ys: (number | null)[], at: number): number | null =>
	ys.slice(0, at + 1).findLast((v) => v != null) ?? ys.slice(at + 1).find((v) => v != null) ?? null;
