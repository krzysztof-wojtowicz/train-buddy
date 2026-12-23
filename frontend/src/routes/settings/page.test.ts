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

const empty = { hr: [], power: [], pace: [], lthr: null, ftp: null, threshold_pace: null };
const bands = Array.from({ length: 7 }, (_, i) => ({
	zone: i + 1,
	low: i * 40,
	high: i < 6 ? (i + 1) * 40 : null
}));
const ZONES: Record<string, object> = {
	ride: { ...empty, ftp: 265, lthr: 172, power: bands },
	run: { ...empty, threshold_pace: 4.08 },
	swim: empty
};
const base = { configured: true, running: false, initial_complete: true, backfill_complete: true };
const json = (b: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(b) });
// Routes status and zones; zones may be overridden or made to fail.
const api =
	(status: object, zones: (key: string) => unknown = (k) => ZONES[k]) =>
	(url: string) =>
		url.startsWith('/api/plan/zones')
			? (() => {
					try {
						return json(zones(new URL(url, 'http://x').searchParams.get('sport_key')!));
					} catch {
						return Promise.resolve({ ok: false, status: 500 });
					}
				})()
			: json(status);
const text = () => (document.body.textContent ?? '').replaceAll(' ', ' ');
const render = async (
	fetchImpl: (url: string) => Promise<unknown>,
	ready = /Up to date|Syncing|Error|Not configured|Backend unreachable/
) => {
	document.body.innerHTML = '';
	vi.stubGlobal('fetch', vi.fn(fetchImpl));
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() => expect(text()).toMatch(ready));
};
const dot = () => document.querySelector<HTMLElement>('.state i')!.style.background;

test('pressing Sync now calls triggerSync and refreshes the status', async () => {
	// spec: intervals-sync / Settings screen shows sync / Sync now from Settings
	const f = vi.fn(api(base));
	await render(f);
	f.mockClear();
	document.querySelector('button')!.click();
	await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(2));
	await tick();
	expect(f.mock.calls.map((c) => (c as unknown[]).slice(0, 2))).toEqual([
		['/api/sync', { method: 'POST' }],
		['/api/sync/status']
	]);
});

test('Not configured names the settings and disables Sync now', async () => {
	// spec: intervals-sync / Settings screen shows sync / Not configured
	await render(api({ configured: false }));
	expect(text()).toContain('Not configured');
	expect(text()).toContain('TB_INTERVALS_ATHLETE_ID');
	expect(text()).toContain('TB_INTERVALS_API_KEY');
	expect(dot()).toBe('var(--muted)');
	expect(document.querySelector('button')!.disabled).toBe(true);
});

test('Up to date shows the last sync and the counts', async () => {
	// spec: intervals-sync / Settings screen shows sync / Up to date
	await render(
		api({
			...base,
			last_success_at: '2026-01-02T12:04:00Z',
			activity_count: 5,
			wellness_count: 6,
			last_error: 'stale-error',
			last_error_at: '2026-01-01T00:00:00Z'
		})
	);
	expect(text()).toContain('Up to date');
	expect(dot()).toBe('var(--success)');
	expect(text()).toContain('Last sync');
	expect(text()).toContain('5 activities, 6 wellness days');
	expect(text()).not.toContain('stale-error');
	expect(text()).not.toContain('Backfill');
});

test('Sync running shows Syncing and disables Sync now', async () => {
	// spec: intervals-sync / Settings screen shows sync / Sync running
	await render(api({ ...base, running: true }));
	expect(text()).toContain('Syncing');
	expect(dot()).toBe('var(--accent)');
	expect(document.querySelector('button')!.disabled).toBe(true);
	expect(document.querySelector('.state .skeleton, [role=progressbar]')).toBeNull();
	// spec: app-shell / Actions keep a busy button / Sync now running
});

test('Error after the last success shows the error text', async () => {
	// spec: intervals-sync / Settings screen shows sync / Error after the last success
	await render(
		api({
			...base,
			last_success_at: '2026-01-01T00:00:00Z',
			last_error: 'boom',
			last_error_at: '2026-01-02T00:00:00Z'
		})
	);
	expect(text()).toContain('Error');
	expect(text()).toContain('boom');
	expect(dot()).toBe('var(--danger)');
});

test('Backfill in progress shows the oldest date and pending count', async () => {
	// spec: intervals-sync / Settings screen shows sync / Backfill in progress
	await render(
		api({
			...base,
			backfill_complete: false,
			oldest_imported: '2025-03-04T00:00:00Z',
			pending_count: 12
		})
	);
	expect(text()).toContain('oldest 2025-03-04, 12 pending');
});

test('shows an error when the backend is unreachable', async () => {
	await render(() => Promise.reject(new Error('down')));
	expect(document.querySelector('[role=alert]')?.textContent).toBe('Backend unreachable');
});

test('a failed trigger shows its own error that survives the refresh', async () => {
	// spec: intervals-sync / Settings screen shows sync / Sync now from Settings
	const f = vi.fn((url: string) =>
		url === '/api/sync' ? Promise.resolve({ ok: false, status: 409 }) : api(base)(url)
	);
	await render(f);
	f.mockClear();
	document.querySelector('button')!.click();
	await vi.waitFor(() => expect(f).toHaveBeenCalledWith('/api/sync/status'));
	await tick();
	expect(text()).toContain('Could not start sync');
	expect(text()).not.toContain('Backend unreachable');
});

test('shows placeholder lines until the first response arrives', async () => {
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

const thresholds = async (zones?: (k: string) => unknown) => {
	await render(api(base, zones), /Thresholds[\s\S]*(From intervals|Could not load)/);
	return text();
};

test('Ride thresholds show FTP, LTHR and the power zones', async () => {
	// spec: settings / Thresholds card / Ride thresholds
	const t = await thresholds();
	expect(t).toContain('265 W');
	expect(t).toContain('172 bpm');
	expect(t).toContain('Z1 · 0-40 W');
	expect(t).toContain('Z7 · 240+ W');
});

test('Run pace is shown per km', async () => {
	// spec: settings / Thresholds card / Run pace
	expect(await thresholds()).toContain('4:05 /km');
});

test('a family without values has no row', async () => {
	// spec: settings / Thresholds card / Family without values
	const t = await thresholds();
	expect(t).toContain('Ride');
	expect(t).toContain('Run');
	expect(t).not.toContain('Swim');
});

test('a missing single value shows a dash', async () => {
	// spec: settings / Thresholds card / Run pace (edge: missing value)
	expect(await thresholds()).toMatch(/LTHR\s*–/);
});

test('Thresholds are read-only and say where they come from', async () => {
	// spec: settings / Thresholds card / Read-only
	await thresholds();
	expect(text()).toContain('From intervals.icu');
	expect(document.querySelectorAll('input, select, textarea')).toHaveLength(0);
	expect(document.querySelectorAll('button')).toHaveLength(1); // only Sync now
});

test('Thresholds unavailable leaves the Sync card working', async () => {
	// spec: settings / Thresholds card / Thresholds unavailable
	await thresholds(() => {
		throw new Error('boom');
	});
	expect(text()).toContain('Could not load thresholds');
	expect(text()).toContain('Up to date');
	expect(document.querySelector('button')!.disabled).toBe(false);
});

test('Sync and Thresholds cards come in that order', async () => {
	// spec: settings / Settings layout / Phone column
	// manual: settings / Settings layout / Desktop columns (viewport widths checked in 2.4)
	await thresholds();
	expect([...document.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
		'Sync',
		'Thresholds'
	]);
});

test('zone chips take their zone color', async () => {
	// spec: settings / Thresholds card / Zone chips in zone colors
	await thresholds();
	const chips = [...document.querySelectorAll<HTMLElement>('.family:first-of-type li')];
	expect(chips).toHaveLength(7);
	expect(chips[0].style.getPropertyValue('--z')).toBe('var(--zone-1)');
	expect(chips[6].style.getPropertyValue('--z')).toBe('var(--zone-7)');
});
