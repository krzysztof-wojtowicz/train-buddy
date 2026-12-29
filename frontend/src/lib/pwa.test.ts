import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test, vi } from 'vitest';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('manifest is installable and dark', () => {
	// spec: app-shell / Installable web app / Add to home screen
	const m = JSON.parse(read('../../static/manifest.webmanifest')) as {
		name: string;
		short_name: string;
		display: string;
		start_url: string;
		theme_color: string;
		icons: { src: string; sizes: string }[];
	};
	expect([m.name, m.short_name]).toEqual(['runtime', 'runtime']);
	expect(m.display).toBe('standalone');
	expect(m.start_url).toBe('/');
	const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
	expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
	for (const i of m.icons) readFileSync(new URL(`../../static${i.src}`, import.meta.url));
	const bg = read('./tokens.css').match(/--bg:\s*(#[0-9a-f]{6})/)![1];
	expect(m.theme_color).toBe(bg);
	expect(read('../routes/+layout.svelte')).toContain(`<meta name="theme-color" content="${bg}"`);
});

type Win = { focus: () => Promise<Win>; navigate: (url: string) => Promise<unknown> };

function loadSw(windows: Win[] = []) {
	const handlers: Record<string, (e: unknown) => void> = {};
	const cache = { put: vi.fn(), add: vi.fn() };
	const self = {
		addEventListener: (t: string, h: (e: unknown) => void) => (handlers[t] = h),
		skipWaiting: vi.fn(),
		registration: { showNotification: vi.fn(() => Promise.resolve()) },
		clients: {
			matchAll: vi.fn(() => Promise.resolve(windows)),
			openWindow: vi.fn(() => Promise.resolve()),
			claim: vi.fn()
		}
	};
	runInNewContext(read('../../static/sw.js'), {
		self,
		URL,
		caches: { open: () => Promise.resolve(cache), match: () => Promise.resolve(undefined) },
		location: { origin: 'http://x' },
		fetch: () => Promise.resolve({ ok: true, clone: () => ({}) })
	});
	return { handlers, cache, self };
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

// Runs a handler and waits for what it passed to waitUntil.
async function dispatch(handler: (e: unknown) => void, event: object) {
	const waitUntil = vi.fn();
	handler({ ...event, waitUntil });
	await (waitUntil.mock.calls[0] as [Promise<unknown>])[0];
}

test('a push shows its title and text', async () => {
	// spec: notifications / Notification content / Both known
	const { handlers, self } = loadSw();
	const data = { json: () => ({ title: 'Readiness 78, Ready', body: 'Easy run, 45 min' }) };
	await dispatch(handlers.push, { data });
	expect(self.registration.showNotification).toHaveBeenCalledWith(
		'Readiness 78, Ready',
		expect.objectContaining({ body: 'Easy run, 45 min' })
	);
});

test.each([
	['without data', null],
	[
		'with unreadable data',
		{
			json: () => {
				throw new SyntaxError();
			}
		}
	]
])('a push %s still shows a notification', async (_, data) => {
	// spec: notifications / Opening the notification / App closed (design D10: Safari needs one)
	// spec: app-shell / Product name / Notification without a title
	const { handlers, self } = loadSw();
	await dispatch(handlers.push, { data });
	expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
	expect(self.registration.showNotification).toHaveBeenCalledWith('runtime', expect.anything());
});

const press = async (windows: Win[]) => {
	const sw = loadSw(windows);
	const close = vi.fn();
	await dispatch(sw.handlers.notificationclick, { notification: { close } });
	expect(close).toHaveBeenCalled();
	return sw.self.clients.openWindow;
};

test('pressing it with the app closed opens Today', async () => {
	// spec: notifications / Opening the notification / App closed
	expect(await press([])).toHaveBeenCalledWith('/today');
});

test('pressing it with the app on another screen shows Today in that window', async () => {
	// spec: notifications / Opening the notification / App open elsewhere
	const win: Win = {
		focus: vi.fn(() => Promise.resolve(win)),
		navigate: vi.fn(() => Promise.resolve())
	};
	const open = await press([win]);
	expect(win.focus).toHaveBeenCalled();
	expect(win.navigate).toHaveBeenCalledWith('/today');
	expect(open).not.toHaveBeenCalled();
});

test('a window that cannot be moved leads to a new one', async () => {
	// spec: notifications / Opening the notification / App open elsewhere (uncontrolled window)
	const win: Win = {
		focus: vi.fn(() => Promise.resolve(win)),
		navigate: vi.fn(() => Promise.reject(new TypeError()))
	};
	expect(await press([win])).toHaveBeenCalledWith('/today');
});
