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
const NO_NOTES = { text: '', updated_at: null };
// Routes status and zones; zones may be overridden or made to fail.
const api =
	(status: object, zones: (key: string) => unknown = (k) => ZONES[k]) =>
	(url: string) =>
		url === '/api/athlete-notes'
			? json(NO_NOTES)
			: url.startsWith('/api/plan/zones')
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
	const card = document.querySelector('.family')!.closest('section')!;
	expect(card.querySelectorAll('input, select, textarea, button')).toHaveLength(0);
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

test('Sync, Athlete notes and Thresholds cards come in that order', async () => {
	// spec: settings / Settings layout / Phone column
	// manual: settings / Settings layout / Desktop columns (viewport widths checked in 4.4)
	await thresholds();
	expect([...document.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
		'Sync',
		'Athlete notes',
		'Thresholds'
	]);
	const columns = [...document.querySelector('.cards')!.children];
	expect(columns.map((c) => c.querySelectorAll('h2').length)).toEqual([2, 1]);
});

test('zone chips take their zone color', async () => {
	// spec: settings / Thresholds card / Zone chips in zone colors
	await thresholds();
	const chips = [...document.querySelectorAll<HTMLElement>('.family:first-of-type li')];
	expect(chips).toHaveLength(7);
	expect(chips[0].style.getPropertyValue('--z')).toBe('var(--zone-1)');
	expect(chips[6].style.getPropertyValue('--z')).toBe('var(--zone-7)');
});

// The notes endpoint alone varies; sync and zones answer as usual.
type Notes = (init?: RequestInit) => Promise<unknown>;
const withNotes = async (notes: Notes, ready: () => void = () => expect(area()).not.toBeNull()) => {
	const f = vi.fn((url: string, init?: RequestInit) =>
		url === '/api/athlete-notes' ? notes(init) : api(base)(url)
	);
	vi.stubGlobal('fetch', f);
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(ready);
	return f;
};
// A stored text that Save replaces, like the real endpoint.
const stored = (text: string) => {
	const server = { text };
	const notes: Notes = (init) => {
		if (init?.method === 'PUT')
			server.text = (JSON.parse(init.body as string) as { text: string }).text;
		return json({ text: server.text, updated_at: null });
	};
	return { server, notes };
};
const area = () => document.querySelector('textarea');
const save = () =>
	[...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Save')!;
const type = async (value: string) => {
	area()!.value = value;
	area()!.dispatchEvent(new Event('input', { bubbles: true }));
	await tick();
};
const comeBack = () => window.dispatchEvent(new Event('focus'));
const gets = (f: { mock: { calls: unknown[][] } }) =>
	f.mock.calls.filter((c) => c[0] === '/api/athlete-notes' && !c[1]).length;

test('editing the notes and saving confirms it', async () => {
	// spec: athlete-notes / Notes card / Edit the notes
	const { server, notes } = stored('Old');
	await withNotes(notes);
	expect(area()!.value).toBe('Old');
	const label = area()!.getAttribute('aria-labelledby')!;
	expect(document.getElementById(label)?.textContent).toBe('Athlete notes');
	expect(text()).toContain('Claude reads these notes when planning');
	await type('Max 8 h a week');
	expect(save().disabled).toBe(false);
	save().click();
	await vi.waitFor(() => expect(text()).toContain('Saved'));
	expect(save().disabled).toBe(true);
	expect(server.text).toBe('Max 8 h a week');
	await type('Max 9 h a week');
	expect(text()).not.toContain('Saved');
	// a reload shows the stored text
	document.body.innerHTML = '';
	await withNotes(notes);
	expect(area()!.value).toBe('Max 8 h a week');
});

test('an unchanged text cannot be saved', async () => {
	// spec: athlete-notes / Notes card / Nothing to save
	await withNotes(stored('Old').notes);
	expect(save().disabled).toBe(true);
	await type('New');
	await type('Old');
	expect(save().disabled).toBe(true);
});

test('empty notes show an example as placeholder', async () => {
	// spec: athlete-notes / Notes card / Empty notes
	await withNotes(stored('').notes);
	expect(area()!.value).toBe('');
	expect(area()!.placeholder).toMatch(/example/i);
});

test('the character count shows near the limit', async () => {
	// spec: athlete-notes / Notes card / Edit the notes (design D11: count from 3600)
	await withNotes(stored('').notes);
	await type('x'.repeat(3599));
	expect(text()).not.toContain('/ 4000');
	await type('x'.repeat(3600));
	expect(text()).toContain('3600 / 4000');
	expect(area()!.maxLength).toBe(4000);
});

test('a failed save keeps the typed text', async () => {
	// spec: athlete-notes / Notes card / Save fails
	await withNotes((init) => (init ? Promise.resolve({ ok: false, status: 500 }) : json(NO_NOTES)));
	await type('Typed');
	save().click();
	await vi.waitFor(() => expect(text()).toContain('Could not save notes'));
	expect(area()!.value).toBe('Typed');
	expect(save().disabled).toBe(false);
});

test('notes that cannot load leave the other cards working', async () => {
	// spec: athlete-notes / Notes card / Notes unavailable
	await withNotes(
		() => Promise.resolve({ ok: false, status: 500 }),
		() => expect(text()).toContain('Could not load notes')
	);
	expect(area()).toBeNull();
	await vi.waitFor(() => expect(text()).toContain('Up to date'));
	await vi.waitFor(() => expect(text()).toContain('265 W'));
});

test('returning shows notes saved elsewhere', async () => {
	// spec: athlete-notes / Notes refresh on return / Changed by Claude
	const { server, notes } = stored('Old');
	await withNotes(notes);
	server.text = 'No training on Fridays';
	comeBack();
	await vi.waitFor(() => expect(area()!.value).toBe('No training on Fridays'));
	expect(save().disabled).toBe(true);
});

test('returning keeps unsaved text', async () => {
	// spec: athlete-notes / Notes refresh on return / Unsaved text kept
	const { server, notes } = stored('Old');
	const f = await withNotes(notes);
	await type('Half typed');
	server.text = 'From Claude';
	f.mockClear();
	vi.useFakeTimers();
	comeBack();
	vi.runAllTimers(); // past the window that merges the two return events
	vi.useRealTimers();
	expect(gets(f)).toBe(0);
	expect(area()!.value).toBe('Half typed');
});

test('text typed while a reload is in flight is kept', async () => {
	// spec: athlete-notes / Notes refresh on return / Unsaved text kept
	let answer: (() => void) | undefined;
	let calls = 0;
	await withNotes(() =>
		calls++
			? new Promise((r) => (answer = () => r(json({ text: 'From Claude', updated_at: null }))))
			: json(NO_NOTES)
	);
	comeBack();
	await vi.waitFor(() => expect(answer).toBeDefined());
	await type('Typed meanwhile');
	answer!();
	await tick();
	await tick();
	expect(area()!.value).toBe('Typed meanwhile');
});

test('the notes card shows placeholder lines until the notes arrive', async () => {
	// spec: app-shell / Skeleton placeholders / Settings loading
	await withNotes(
		() => new Promise(() => {}),
		() => expect(text()).toContain('Up to date')
	);
	const card = [...document.querySelectorAll('h2')]
		.find((h) => h.textContent === 'Athlete notes')!
		.closest('section')!;
	expect(card.getAttribute('aria-busy')).toBe('true');
	expect(card.querySelector('.skeleton')).not.toBeNull();
	expect(card.querySelector('textarea, button')).toBeNull();
});

// Requests of one method wait until the test answers them; the others answer at once.
const held = (method: 'GET' | 'PUT', first: string) => {
	const server = { text: first };
	const waiting: (() => void)[] = [];
	let loaded = false;
	const notes: Notes = (init) => {
		const put = init?.method === 'PUT';
		if (put) server.text = (JSON.parse(init.body as string) as { text: string }).text;
		const body = { text: server.text, updated_at: null }; // as it was when asked
		if ((put ? 'PUT' : 'GET') !== method || (!put && !loaded)) {
			loaded = true;
			return json(body);
		}
		return new Promise((r) => waiting.push(() => r(json(body))));
	};
	return { server, waiting, notes };
};
const settle = () => new Promise((r) => setTimeout(r));
const comeBackNow = () => {
	vi.useFakeTimers();
	comeBack();
	vi.runAllTimers(); // past the window that merges the two return events
	vi.useRealTimers();
};

test('text typed while a save is in flight stays unsaved', async () => {
	// spec: athlete-notes / Notes refresh on return / Unsaved text kept (save in flight)
	const { server, waiting, notes } = held('PUT', 'Old');
	const f = await withNotes(notes);
	await type('Sent');
	save().click();
	await tick();
	expect(save().disabled).toBe(true); // no second save meanwhile
	await type('Sent, and more');
	f.mockClear();
	comeBackNow();
	expect(gets(f)).toBe(0);
	waiting[0]();
	await settle();
	expect(area()!.value).toBe('Sent, and more');
	expect(server.text).toBe('Sent');
	expect(text()).not.toContain('Saved');
	expect(save().disabled).toBe(false);
});

test('a reload that started before a save does not bring the old text back', async () => {
	// spec: athlete-notes / Notes refresh on return / Unsaved text kept (save in flight)
	const { waiting, notes } = held('GET', 'Old');
	await withNotes(notes);
	comeBackNow();
	expect(waiting).toHaveLength(1);
	await type('New');
	save().click();
	await vi.waitFor(() => expect(text()).toContain('Saved'));
	waiting[0](); // answers with "Old", and the card is clean again
	await settle();
	expect(area()!.value).toBe('New');
	expect(save().disabled).toBe(true);
});

test('returning retries notes that could not load, and keeps them when a later load fails', async () => {
	// spec: athlete-notes / Notes refresh on return / Changed by Claude (failed requests)
	let up = false;
	await withNotes(
		() =>
			up ? json({ text: 'Back', updated_at: null }) : Promise.resolve({ ok: false, status: 500 }),
		() => expect(text()).toContain('Could not load notes')
	);
	up = true;
	comeBack();
	await vi.waitFor(() => expect(area()?.value).toBe('Back'));
	expect(text()).not.toContain('Could not load notes');
	up = false;
	comeBackNow();
	await settle();
	expect(area()!.value).toBe('Back');
	expect(text()).not.toContain('Could not load notes');
});
