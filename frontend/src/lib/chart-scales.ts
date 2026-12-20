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
