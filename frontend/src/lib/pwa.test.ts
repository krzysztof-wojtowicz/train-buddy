import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test, vi } from 'vitest';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('manifest is installable and dark', () => {
	// spec: app-shell / Installable web app / Add to home screen
	const m = JSON.parse(read('../../static/manifest.webmanifest')) as {
		display: string;
		start_url: string;
		theme_color: string;
		icons: { src: string; sizes: string }[];
	};
	expect(m.display).toBe('standalone');
	expect(m.start_url).toBe('/');
	const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
	expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
	for (const i of m.icons) readFileSync(new URL(`../../static${i.src}`, import.meta.url));
	const bg = read('./tokens.css').match(/--bg:\s*(#[0-9a-f]{6})/)![1];
	expect(m.theme_color).toBe(bg);
	expect(read('../routes/+layout.svelte')).toContain(`<meta name="theme-color" content="${bg}"`);
});

function loadSw() {
	const handlers: Record<string, (e: unknown) => void> = {};
	const cache = { put: vi.fn(), add: vi.fn() };
	const self = {
		addEventListener: (t: string, h: (e: unknown) => void) => (handlers[t] = h),
		skipWaiting: vi.fn()
	};
	runInNewContext(read('../../static/sw.js'), {
		self,
		URL,
		caches: { open: () => Promise.resolve(cache), match: () => Promise.resolve(undefined) },
		location: { origin: 'http://x' },
		fetch: () => Promise.resolve({ ok: true, clone: () => ({}) })
	});
	return { handlers, cache };
}

test.each([
	['/api/health', 'GET', 'http://x', false],
	['/api/activities', 'GET', 'http://x', false],
	['/planner', 'POST', 'http://x', false],
	['/foo.js', 'GET', 'http://other', false],
	['/planner', 'GET', 'http://x', true]
])('service worker %s %s %s intercepted=%s', async (path, method, origin, intercepted) => {
	// spec: app-shell / Installable web app / Add to home screen (SW never caches API)
	const { handlers, cache } = loadSw();
	const respondWith = vi.fn();
	handlers.fetch({ request: { url: origin + path, method }, respondWith });
	expect(respondWith).toHaveBeenCalledTimes(intercepted ? 1 : 0);
	if (intercepted) await (respondWith.mock.calls[0] as [Promise<unknown>])[0];
	await Promise.resolve();
	await Promise.resolve();
	expect(cache.put).toHaveBeenCalledTimes(intercepted ? 1 : 0);
});
