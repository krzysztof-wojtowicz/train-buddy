import { afterEach, expect, test, vi } from 'vitest';
import { fetchHealth } from './api';

afterEach(() => vi.unstubAllGlobals());

test.each([
	['healthy', () => Promise.resolve({ ok: true, status: 200 }), 'ok'],
	['503 response', () => Promise.resolve({ ok: false, status: 503 }), 'offline'],
	['network error', () => Promise.reject(new TypeError('failed')), 'offline'],
	['login redirect', () => Promise.resolve({ ok: false, type: 'opaqueredirect' }), 'signed-out'],
	['401', () => Promise.resolve({ ok: false, status: 401 }), 'signed-out']
])('connectivity indicator: %s', async (_n, impl, expected) => {
	// spec: app-shell / Backend connectivity indicator / Backend unreachable
	// spec: app-shell / Signed-out indicator / Session expires
	const f = vi.fn(impl);
	vi.stubGlobal('fetch', f);
	expect(await fetchHealth()).toBe(expected);
	expect(f).toHaveBeenCalledWith('/api/health', {
		redirect: 'manual',
		signal: expect.any(AbortSignal) as AbortSignal
	});
});
