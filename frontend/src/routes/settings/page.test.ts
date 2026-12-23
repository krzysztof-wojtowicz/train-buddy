import { afterEach, expect, test, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

let mounted: object[] = [];
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});

test('pressing Sync now calls triggerSync and refreshes the status', async () => {
	// spec: intervals-sync / Settings screen shows sync / Sync now from Settings
	const status = {
		configured: true,
		running: false,
		initial_complete: true,
		backfill_complete: true
	};
	const f = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(status) }));
	vi.stubGlobal('fetch', f);
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() => expect(document.querySelector('button')).not.toBeNull());
	f.mockClear();
	document.querySelector('button')!.click();
	await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(2));
	await tick();
	expect(f.mock.calls.map((c) => (c as unknown[]).slice(0, 2))).toEqual([
		['/api/sync', { method: 'POST' }],
		['/api/sync/status']
	]);
});

const render = async (fetchImpl: (url: string) => Promise<unknown>) => {
	document.body.innerHTML = '';
	vi.stubGlobal('fetch', vi.fn(fetchImpl));
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() =>
		expect(document.body.textContent).toMatch(
			/Backend unreachable|Sync (idle|running)|Not configured/
		)
	);
};
const ok = (s: object) => () => Promise.resolve({ ok: true, json: () => Promise.resolve(s) });

test.each([
	['not configured', { configured: false }, 'TB_INTERVALS_API_KEY'],
	['running', { configured: true, running: true }, 'Sync running']
])('Sync now is disabled when %s', async (_n, s, text) => {
	// spec: intervals-sync / Settings screen shows sync / Not configured
	await render(ok(s));
	expect(document.body.textContent).toContain(text);
	expect(document.querySelector('button')!.disabled).toBe(true);
});

test('shows an error when the backend is unreachable', async () => {
	await render(() => Promise.reject(new Error('down')));
	expect(document.querySelector('[role=alert]')?.textContent).toBe('Backend unreachable');
});

test('a failed trigger shows its own error that survives the refresh', async () => {
	// spec: intervals-sync / Settings screen shows sync / Sync now from Settings
	const f = vi.fn((url: string) =>
		url === '/api/sync'
			? Promise.resolve({ ok: false, status: 409 })
			: Promise.resolve({ ok: true, json: () => Promise.resolve({ configured: true }) })
	);
	await render(f);
	f.mockClear();
	document.querySelector('button')!.click();
	await vi.waitFor(() => expect(f).toHaveBeenCalledWith('/api/sync/status'));
	await tick();
	expect(document.body.textContent).toContain('Could not start sync');
	expect(document.body.textContent).not.toContain('Backend unreachable');
});

test('shows placeholder lines until the first status arrives', async () => {
	// spec: app-shell / Skeleton placeholders / Settings loading
	vi.stubGlobal(
		'fetch',
		vi.fn(() => new Promise(() => {}))
	);
	mounted.push(mount(Page, { target: document.body }));
	await tick();
	expect(document.querySelectorAll('[aria-busy=true] .skeleton').length).toBeGreaterThan(0);
	expect(document.querySelector('button')).toBeNull();
});

test('Sync now is disabled while running, with no placeholder or spinner', async () => {
	// spec: app-shell / Actions keep a busy button / Sync now running
	await render(ok({ configured: true, running: true }));
	expect(document.querySelector('button')!.disabled).toBe(true);
	expect(document.querySelector('.skeleton, [role=progressbar]')).toBeNull();
});
