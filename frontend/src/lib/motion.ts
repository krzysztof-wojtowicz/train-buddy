// One motion rule for every data change (app-shell: Data changes animate in place).
export const ms = (): number =>
	typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
		? 0
		: 300;
