import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { isoDate } from '#lib/locale.js';
import Page from './+page.svelte';
import source from './+page.svelte?raw';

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
const NO_PROFILE = { birth_date: null, sex: null };
// Routes status and zones; zones may be overridden or made to fail.
const FEED = '/api/calendar/s3cret.ics';
const api =
	(status: object, zones: (key: string) => unknown = (k) => ZONES[k]) =>
	(url: string) =>
		url === '/api/athlete-notes'
			? json(NO_NOTES)
			: url === '/api/athlete-profile'
				? json(NO_PROFILE)
				: url === '/api/calendar-address'
					? json({ path: FEED })
					: url === '/api/place'
						? json(null)
						: url.startsWith('/api/plan/zones')
							? (() => {
									try {
										return json(zones(new URL(url, 'http://x').searchParams.get('sport_key')!));
									} catch {
										return Promise.resolve({ ok: false, status: 500 });
									}
								})()
							: json(status);
const PUBLIC = {
	hostname: 'runtime.example.com',
	host: 'runtime.example.com',
	origin: 'https://runtime.example.com',
	hash: ''
};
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
	expect(document.querySelector('[aria-busy=true] button')).toBeNull();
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
	const chips = [...document.querySelectorAll('.family:first-of-type li')].map((li) =>
		li.textContent.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim()
	);
	expect(chips).toHaveLength(7);
	expect(chips[0]).toBe('Z1 0-40 W');
	expect(chips[6]).toBe('Z7 240+ W');
	expect(document.querySelector('.family li .zone')!.textContent).toBe('Z1');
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

test('the cards come in the phone order, Thresholds across both columns', async () => {
	// spec: settings / Settings layout / Phone column
	// manual: settings / Settings layout / Desktop columns (measured in the browser, task 5.5)
	await thresholds();
	const cards = [...document.querySelector('.cards')!.children];
	expect(cards.map((c) => c.querySelector('h2')!.textContent)).toEqual([
		'Sync',
		'Athlete notes',
		'Thresholds',
		'Athlete',
		'Weather',
		'Notifications',
		'Calendar',
		'Claude'
	]);
	expect(cards.filter((c) => c.classList.contains('full'))).toEqual([cards[2], cards[7]]);
});

const card = (title: string) =>
	[...document.querySelectorAll('h2')].find((h) => h.textContent === title)!.closest('section')!;
const copyButton = (title: string) =>
	card(title).querySelector<HTMLButtonElement>('button[aria-label=Copy]');
const copy = async (title: string, writeText: (t: string) => Promise<void>) => {
	await render(api(base));
	vi.stubGlobal('navigator', { clipboard: { writeText } });
	await vi.waitFor(() => expect(copyButton(title)).not.toBeNull());
	copyButton(title)!.click();
};

test('Copy puts the full feed address on the clipboard', async () => {
	// spec: calendar-feed / Calendar card / Copy the address
	const writeText = vi.fn(() => Promise.resolve());
	await copy('Calendar', writeText);
	await vi.waitFor(() => expect(card('Calendar').textContent).toContain('Copied'));
	expect(card('Calendar').querySelector('[data-icon=check]')).not.toBeNull();
	expect(writeText).toHaveBeenCalledWith(`${location.origin}${FEED}`);
});

test('Subscribe opens the feed with the webcal scheme', async () => {
	// spec: calendar-feed / Calendar card / Subscribe
	// manual: calendar-feed / Calendar card / Subscribe (the iPhone offer is task 8.3)
	await render(api(base));
	await vi.waitFor(() => expect(card('Calendar').querySelector('a')).not.toBeNull());
	const link = card('Calendar').querySelector('a')!;
	expect(link.textContent).toBe('Subscribe');
	expect(link.getAttribute('href')).toBe(`webcal://${location.host}${FEED}`);
	expect(card('Calendar').textContent).toContain('Anyone with the address');
	expect(card('Calendar').textContent).toContain('how often it refreshes');
});

test('Copy puts the claude mcp add command on the clipboard', async () => {
	// spec: settings / Claude card / Copy the command
	// spec: app-shell / Product name / Command for Claude
	const writeText = vi.fn(() => Promise.resolve());
	await copy('Claude', writeText);
	await vi.waitFor(() => expect(card('Claude').textContent).toContain('Copied'));
	expect(writeText).toHaveBeenCalledWith(
		'claude mcp add --transport http --scope user runtime http://localhost:8420/mcp'
	);
});

test('the Claude card says the server answers only on its own machine', async () => {
	// spec: settings / Claude card / Local only
	await render(api(base));
	const t = card('Claude').textContent.replace(/\s+/g, ' ');
	expect(t).toContain('MCP server');
	expect(t).toContain('http://localhost:8420/mcp');
	expect(t).toContain(
		'can read your plan, season, activities, zones, goals, recovery, check-ins and notes'
	);
	expect(t).toContain('works only on the server itself');
});

test('at the public address the Claude card gives the connector address', async () => {
	// spec: settings / Claude card / Copy the connector address
	vi.stubGlobal('location', { ...PUBLIC });
	const writeText = vi.fn(() => Promise.resolve());
	await copy('Claude', writeText);
	expect(writeText).toHaveBeenCalledWith('https://runtime.example.com/mcp');
	const t = card('Claude').textContent;
	expect(t).toContain('as a custom connector');
	expect(t).not.toContain('localhost');
	expect(t).not.toContain('only on the server');
});

const feedButton = (label: string) =>
	[...card('Calendar').querySelectorAll('button')].find((b) => b.textContent.trim() === label);
const withFeed = async (replace: () => Promise<unknown>, read = () => json({ path: FEED })) => {
	const f = vi.fn((url: string, init?: RequestInit) =>
		url === '/api/calendar-address'
			? init?.method === 'POST'
				? replace()
				: read()
			: api(base)(url)
	);
	await render(f);
	return () => f.mock.calls.filter(([, init]) => init?.method === 'POST').length;
};

test('a second press replaces the calendar address', async () => {
	// spec: calendar-feed / Replace the feed address / Address leaked
	// spec: calendar-feed / Replace the feed address / Not confirmed
	const posts = await withFeed(() => json({ path: '/api/calendar/new.ics' }));
	await vi.waitFor(() => expect(feedButton('New address')).toBeDefined());
	feedButton('New address')!.click();
	flushSync();
	expect(posts()).toBe(0);
	expect(card('Calendar').textContent).toContain('current address stop updating');
	expect(card('Calendar').textContent).toContain(FEED);
	feedButton('Confirm new address')!.click();
	await vi.waitFor(() => expect(card('Calendar').textContent).toContain('/api/calendar/new.ics'));
	expect(posts()).toBe(1);
	expect(card('Calendar').textContent).not.toContain(FEED);
	expect(feedButton('New address')).toBeDefined();
});

test('a failed replacement keeps the address', async () => {
	// spec: calendar-feed / Replace the feed address / Address leaked (edge: failure)
	await withFeed(() => Promise.resolve({ ok: false, status: 500 }));
	await vi.waitFor(() => expect(feedButton('New address')).toBeDefined());
	feedButton('New address')!.click();
	flushSync();
	feedButton('Confirm new address')!.click();
	await vi.waitFor(() => expect(card('Calendar').textContent).toContain('Could not replace'));
	expect(card('Calendar').textContent).toContain(FEED);
});

test('without an address the Calendar card offers nothing to copy', async () => {
	// spec: calendar-feed / Calendar card / Address not loaded
	const never = () => Promise.reject(new Error('unused'));
	await withFeed(never, () => Promise.reject(new TypeError('failed')));
	await vi.waitFor(() =>
		expect(card('Calendar').textContent).toContain('Could not load the address')
	);
	expect(copyButton('Calendar')).toBeNull();
	expect(card('Calendar').querySelector('a')).toBeNull();
});

test('Calendar and Claude share the copy field layout', async () => {
	// spec: settings / Connection cards / Same layout
	// manual: settings / Connection cards / Long command on a phone (measured in task 5.5)
	await render(api(base));
	await vi.waitFor(() => expect(copyButton('Calendar')).not.toBeNull());
	for (const title of ['Calendar', 'Claude']) {
		const [h2, sentence, field] = card(title).children;
		expect([h2.tagName, sentence.tagName]).toEqual(['H2', 'P']);
		expect(field.querySelector('code')).not.toBeNull();
		expect(field.querySelector('button[aria-label=Copy] [data-icon=copy]')).not.toBeNull();
		expect(card(title).querySelectorAll('p.muted').length).toBeGreaterThan(0);
	}
});

test.each([
	['refused', { writeText: () => Promise.reject(new Error('denied')) }],
	['missing (plain http)', undefined]
])('a %s clipboard says so', async (_, clipboard) => {
	// spec: calendar-feed / Calendar card / Copy the address (edge: no clipboard)
	await render(api(base));
	vi.stubGlobal('navigator', { clipboard });
	await vi.waitFor(() => expect(copyButton('Calendar')).not.toBeNull());
	copyButton('Calendar')!.click();
	await vi.waitFor(() => expect(card('Calendar').textContent).toContain('Could not copy'));
	expect(card('Calendar').textContent).not.toContain('Copied');
	expect(card('Calendar').querySelector('[data-icon=check]')).toBeNull();
});

// manual: settings / Thresholds card / Families aligned (measured in task 5.5)
// manual: settings / Thresholds card / Thresholds on a phone (measured in task 5.5)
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
	// the muted text follows the title in its row and describes the field
	const help = document.getElementById(area()!.getAttribute('aria-describedby')!)!;
	expect(help.textContent).toBe('Notes for agents');
	expect(help.classList).toContain('help');
	expect(help.previousElementSibling?.id).toBe(label);
	expect(text()).not.toContain('Claude reads these notes');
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

const garmin = (o: object) => ({
	...base,
	garmin: {
		configured: true,
		last_success_at: null,
		last_error: null,
		last_error_at: null,
		auth_failed: false,
		...o
	}
});
const flat = (e: Element) => e.textContent.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim();
// the source row and, after it, the row with its error
const garminLine = () =>
	[...document.querySelectorAll('tr.garmin > *, tr.garmin + tr.why > *')].map(flat).join(' ');
const sources = () => [...document.querySelectorAll('.sources tbody th')].map(flat);

test('Both sources are listed, each with its last read', async () => {
	// spec: intervals-sync / Settings screen shows sync / Both sources
	await render(
		api({
			...garmin({ last_success_at: new Date(2026, 11, 27, 7, 10).toISOString() }),
			last_success_at: new Date(2026, 11, 27, 12, 4).toISOString()
		}),
		/Garmin/
	);
	expect(sources()).toEqual(['intervals.icu', 'Garmin']);
	expect(flat(document.querySelector('tr.intervals')!)).toContain('12:04');
	expect(garminLine()).toContain('07:10');
	expect(text()).toContain('Reads intervals.icu and Garmin');
});

test('Only intervals.icu is read without a Garmin key', async () => {
	// spec: intervals-sync / Settings screen shows sync / Only intervals.icu
	await render(api(garmin({ configured: false })), /Garmin/);
	expect(text()).toContain('Reads intervals.icu');
	expect(text()).not.toContain('Reads intervals.icu and Garmin');
	expect(garminLine()).toContain('Not configured');
});

test('Garmin connected shows the last successful read', async () => {
	// spec: garmin-sync / Garmin status in Settings / Connected
	await render(
		api(garmin({ last_success_at: new Date(2026, 11, 27, 7, 10).toISOString() })),
		/Garmin/
	);
	expect(garminLine()).toMatch(/^Garmin .*0?7:10/);
});

test('Garmin not configured names the setting', async () => {
	// spec: garmin-sync / Garmin status in Settings / Not configured
	await render(api(garmin({ configured: false })), /Garmin/);
	expect(garminLine()).toContain('Not configured');
	expect(garminLine()).toContain('TB_GARMIN_API_KEY');
});

test('a Garmin error leaves the sync state Up to date', async () => {
	// spec: garmin-sync / Garmin failures stay isolated / Garmin down
	await render(api(garmin({ last_error: 'Garmin key rejected or expired' })), /Garmin/);
	expect(garminLine()).toContain('Garmin key rejected or expired');
	expect(text()).toContain('Up to date');
});

test('Garmin before its first read says so', async () => {
	// spec: garmin-sync / Garmin status in Settings / Connected (not read yet)
	await render(api(garmin({})), /Garmin/);
	expect(garminLine()).toContain('Garmin Not read yet');
});

const krakow = {
	name: 'Kraków',
	region: 'Lesser Poland',
	country: 'Poland',
	lat: 50.06,
	lon: 19.94
};
const weather = async (towns: object[]) => {
	let place: object | null = null;
	const other = api(base);
	const f = vi.fn((url: string, init?: RequestInit) => {
		if (url === '/api/place') {
			if (init?.method === 'PUT') place = JSON.parse(init.body as string) as object;
			if (init?.method === 'DELETE') place = null;
			return json(place);
		}
		return url.startsWith('/api/places') ? json(towns) : other(url);
	});
	await render(f);
	const box = card('Weather');
	await vi.waitFor(() => expect(box.textContent).toContain('No town chosen'));
	const input = box.querySelector('input')!;
	input.value = 'Krak';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
	box.querySelector('form')!.requestSubmit();
	return { f, box };
};
const button = (box: Element, label: string) =>
	[...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;

test('Pick a town shows it on the card, and it can be removed', async () => {
	// spec: daily-briefing / Weather place / Pick a town
	const { f, box } = await weather([krakow]);
	const label = 'Kraków, Lesser Poland, Poland';
	await vi.waitFor(() => expect(button(box, label)).toBeTruthy());
	expect(f.mock.calls.some(([u]) => u === '/api/places?q=Krak')).toBe(true);
	button(box, label).click();
	await vi.waitFor(() => expect(box.querySelector('strong')?.textContent).toBe('Kraków'));
	const sent = f.mock.calls.find(([, init]) => init?.method === 'PUT')![1]!.body as string;
	expect(JSON.parse(sent)).toEqual({ name: 'Kraków', lat: 50.06, lon: 19.94 });
	button(box, 'Remove').click();
	await vi.waitFor(() => expect(box.textContent).toContain('No town chosen'));
});

test('the search is shown only without a town', async () => {
	// spec: daily-briefing / Weather place / Town set
	const { box } = await weather([krakow]);
	await vi.waitFor(() => expect(box.querySelector('li button')).not.toBeNull());
	box.querySelector<HTMLButtonElement>('li button')!.click();
	await vi.waitFor(() => expect(button(box, 'Remove')).toBeTruthy());
	expect(box.querySelector('input')).toBeNull();
	button(box, 'Remove').click();
	await vi.waitFor(() => expect(box.querySelector('input')).not.toBeNull());
});

test('No match says that no town was found', async () => {
	// spec: daily-briefing / Weather place / No match
	const { box } = await weather([]);
	await vi.waitFor(() => expect(box.textContent).toContain('No town found'));
});

test.each([
	['search', 'Could not search'],
	['PUT', 'Could not save the town']
])('a failed town %s says so', async (failing, message) => {
	// spec: daily-briefing / Weather place / Pick a town (edge: failure)
	const other = api(base);
	const f = vi.fn((url: string, init?: RequestInit) => {
		if (init?.method === failing || (failing === 'search' && url.startsWith('/api/places')))
			return Promise.resolve({ ok: false, status: 502 });
		return url.startsWith('/api/places') ? json([krakow]) : other(url);
	});
	await render(f);
	const box = card('Weather');
	await vi.waitFor(() => expect(box.textContent).toContain('No town chosen'));
	const input = box.querySelector('input')!;
	input.value = 'Krak';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
	box.querySelector('form')!.requestSubmit();
	if (failing === 'PUT') {
		await vi.waitFor(() => expect(box.querySelector('li button')).not.toBeNull());
		box.querySelector<HTMLButtonElement>('li button')!.click();
	}
	await vi.waitFor(() => expect(box.textContent).toContain(message));
	expect(box.textContent).toContain('No town chosen');
});

const trigger = () =>
	card('Athlete').querySelector<HTMLButtonElement>('[aria-label^="Birth date"]')!;
const shownDate = () => trigger().textContent.trim();
const press = (selector: string, label?: string) => {
	const all = [...document.querySelectorAll<HTMLButtonElement>(`[popover] ${selector}`)];
	all.find((b) => !label || b.textContent.trim() === label)!.click();
	flushSync();
};
/** Year, month and day in the date picker; '' clears it. */
const set = (iso: string) => {
	const chosen = shownDate() !== 'Not set';
	trigger().click();
	flushSync();
	if (!iso) return press('button', 'Clear');
	if (chosen) press('.nav button:nth-of-type(2)');
	press('[aria-label="Year"] button', iso.slice(0, 4));
	press(`[aria-label="Month"] button:nth-child(${Number(iso.slice(5, 7))})`);
	press(`[data-date="${iso}"]`);
};

const profile = async (stored: object, put: 'ok' | 'fail' = 'ok') => {
	const server = { ...stored };
	const f = vi.fn((url: string, init?: RequestInit) => {
		if (url !== '/api/athlete-profile') return api(base)(url);
		if (init?.method === 'PUT') {
			if (put === 'fail') return Promise.resolve({ ok: false, status: 422 });
			Object.assign(server, JSON.parse(init.body as string));
		}
		return json({ ...server });
	});
	await render(f);
	await vi.waitFor(() => expect(trigger()).not.toBeNull());
	const puts = () => f.mock.calls.filter(([, init]) => init?.method === 'PUT');
	return { f, server, puts };
};

test('birth date and sex are saved when changed, without a Save button', async () => {
	// spec: settings / Athlete card / Set the birth date
	const { server } = await profile(NO_PROFILE);
	expect(shownDate()).toBe('Not set');
	expect(card('Athlete').querySelector('input')).toBeNull(); // the app's own picker
	expect(card('Athlete').textContent).toContain(
		'Used to rate VO2 max and as the start of the week picker'
	);
	expect(button(card('Athlete'), 'Save')).toBeUndefined();
	set('1992-05-10');
	button(card('Athlete'), 'Male').click();
	await vi.waitFor(() => expect(server).toEqual({ birth_date: '1992-05-10', sex: 'male' }));
	expect(shownDate()).toBe('10 May 1992');
	// a reload shows both
	document.body.innerHTML = '';
	await profile(server);
	expect(shownDate()).toBe('10 May 1992');
	expect(button(card('Athlete'), 'Male').getAttribute('aria-pressed')).toBe('true');
});

test('a failed save says so and shows the last saved value', async () => {
	// spec: settings / Athlete card / Save fails
	await profile({ birth_date: '1990-01-02', sex: 'female' }, 'fail');
	set('1991-01-01');
	button(card('Athlete'), 'Male').click();
	await vi.waitFor(() => expect(card('Athlete').textContent).toContain('Could not save'));
	await vi.waitFor(() => expect(shownDate()).toBe('2 Jan 1990'));
	expect(button(card('Athlete'), 'Female').getAttribute('aria-pressed')).toBe('true');
});

test('days after today cannot be picked', async () => {
	// spec: settings / Athlete card / Pick a year
	const now = new Date();
	const next = isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
	await profile({ birth_date: isoDate(now), sex: null });
	trigger().click();
	flushSync();
	const day = document.querySelector<HTMLButtonElement>(`[popover] [data-date="${next}"]`);
	expect(day?.disabled ?? true).toBe(true);
	press('.nav button:nth-of-type(2)');
	const years = [...document.querySelectorAll('[popover] [aria-label="Year"] button')];
	expect(years.at(-1)!.textContent.trim()).toBe(String(now.getFullYear()));
	expect(years).toHaveLength(100);
});

test('clearing the date and the sex saves empty values', async () => {
	// spec: settings / Athlete card / Set the birth date (edge: clearing, both optional)
	const { server } = await profile({ birth_date: '1992-05-10', sex: 'female' });
	set('');
	button(card('Athlete'), 'Female').click();
	await vi.waitFor(() => expect(server).toEqual(NO_PROFILE));
});

test('after a failed save a later one that succeeds is what the card shows', async () => {
	// spec: settings / Athlete card / Save fails (edge: slow request, a second change meanwhile)
	const answers: ((ok: boolean) => void)[] = [];
	const f = vi.fn((url: string, init?: RequestInit) => {
		if (url !== '/api/athlete-profile') return api(base)(url);
		if (init?.method !== 'PUT') return json(NO_PROFILE);
		return new Promise((r) =>
			answers.push((ok) =>
				r(ok ? json(JSON.parse(init.body as string)) : { ok: false, status: 500 })
			)
		);
	});
	await render(f);
	await vi.waitFor(() => expect(trigger()).not.toBeNull());
	const male = () => button(card('Athlete'), 'Male');
	set('1992-05-10');
	male().click();
	await settle();
	expect(answers).toHaveLength(1); // one at a time, so the last change wins on the server
	answers[0](false);
	await vi.waitFor(() => expect(answers).toHaveLength(2));
	answers[1](true); // saves 1992-05-10 and male
	await settle();
	expect(male().getAttribute('aria-pressed')).toBe('true');
	expect(shownDate()).toBe('10 May 1992');
	expect(card('Athlete').textContent).not.toContain('Could not save');
});

test('a profile that cannot load says so and offers no fields', async () => {
	// spec: settings / Athlete card (edge: load failure)
	await render((url) =>
		url === '/api/athlete-profile' ? Promise.resolve({ ok: false, status: 500 }) : api(base)(url)
	);
	await vi.waitFor(() =>
		expect(card('Athlete').textContent).toContain('Could not load the profile')
	);
	expect(card('Athlete').querySelector('input, button')).toBeNull();
});

test('the last sync time has room on a phone', () => {
	// spec: intervals-sync / Settings screen shows sync (edge: the time stays on one line)
	// jsdom has no layout: the source column takes only its names; measured in group 7
	expect(source).toMatch(/\.sources tr > th:first-child \{\s*width: 1%;\s*white-space: nowrap;/);
});
