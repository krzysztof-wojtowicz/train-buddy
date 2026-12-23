// 0% (RPE 1) is fully success, 100% (RPE 10) fully danger.
export const effort = (n: number): string => `${((n - 1) / 9) * 100}%`;
