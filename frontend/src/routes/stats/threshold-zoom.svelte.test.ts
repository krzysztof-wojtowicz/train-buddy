import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('uplot', () => {
	const U = vi.fn(function () {
		return { setSize: vi.fn(), destroy: vi.fn(), setData: vi.fn(), scales: { x: {} } };
	}) as unknown as { paths: object };
	U.paths = { spline: () => () => null, bars: () => () => null };
	return { default: U };
});

import ThresholdCards from '#lib/ThresholdCards.svelte';

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});

test('a range change zooms the existing threshold plot instead of rebuilding it', async () => {
	// spec: stats / Smooth range change on Stats / Threshold charts zoom
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	const none = { ftp: [], eftp: [], lthr: [], threshold_pace: [] };
	const s = $state({
		thresholds: { ...none, ftp: [{ date: '2026-12-01', value: 250 }] },
		from: '2026-11-24'
	});
	m = mount(ThresholdCards, {
		target: document.body,
		props: {
			get thresholds() {
				return s.thresholds;
			},
			get from() {
				return s.from;
			},
			to: '2026-12-23'
		}
	});
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	const before = U.mock.calls.length;
	s.thresholds = { ...none, ftp: [{ date: '2026-12-01', value: 250 }] }; // a fresh object, as a reload gives
	s.from = '2025-12-24';
	flushSync();
	expect(U.mock.calls.length).toBe(before);
	expect((U.mock.results[0].value as { setData: () => void }).setData).toHaveBeenCalledOnce();
});
