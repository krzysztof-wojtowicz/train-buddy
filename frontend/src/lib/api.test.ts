import { afterEach, expect, test, vi } from 'vitest';
import { fetchHealth } from './api';

afterEach(() => vi.unstubAllGlobals());

test.each([
	['healthy', () => Promise.resolve({ ok: true }), true],
	['503 response', () => Promise.resolve({ ok: false }), false],
	['network error', () => Promise.reject(new TypeError('failed')), false]
])('connectivity indicator: %s', async (_n, impl, expected) => {
	// spec: app-shell / Backend connectivity indicator / Backend unreachable
	const f = vi.fn(impl);
	vi.stubGlobal('fetch', f);
	expect(await fetchHealth()).toBe(expected);
	expect(f).toHaveBeenCalledWith('/api/health', { signal: expect.any(AbortSignal) as AbortSignal });
});
