import { afterEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';
import Card from '#lib/NotificationsCard.svelte';

let mounted: object[] = [];
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});

const KEY = 'AQID'; // base64url of the bytes 1, 2, 3
const ENDPOINT = 'https://push.example/abc';
const subscription = (bytes = [1, 2, 3]) => ({
	endpoint: ENDPOINT,
	options: { applicationServerKey: new Uint8Array(bytes).buffer },
	toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } }),
	unsubscribe: vi.fn()
});
type Sub = ReturnType<typeof subscription>;
type Call = [url: string, method: string, body: unknown];

// A browser with a push subscription (or not) and a backend that records what it is told.
function world({
	permission = 'default',
	answer = 'granted',
	existing = null as Sub | null,
	ua = 'Desktop',
	standalone = undefined as boolean | undefined,
	status = {}
}: {
	permission?: string;
	answer?: string;
	existing?: Sub | null;
	ua?: string;
	standalone?: boolean;
	status?: Record<string, number>;
} = {}) {
	let current = existing;
	const made = subscription();
	made.unsubscribe.mockImplementation(() => Promise.resolve((current = null)));
	existing?.unsubscribe.mockImplementation(() => Promise.resolve((current = null)));
	const subscribe = vi.fn((options: object) => {
		void options;
		return Promise.resolve((current = made));
	});
	const pushManager = { getSubscription: () => Promise.resolve(current), subscribe };
	const requestPermission = vi.fn(() => Promise.resolve((notification.permission = answer)));
	const notification = { permission, requestPermission };
	vi.stubGlobal('Notification', notification);
	vi.stubGlobal('PushManager', class {});
	vi.stubGlobal('navigator', {
		userAgent: ua,
		standalone,
		serviceWorker: { ready: Promise.resolve({ pushManager }) }
	});
	const calls: Call[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string, init?: RequestInit) => {
			const method = init?.method ?? 'GET';
			calls.push([url, method, init?.body ? JSON.parse(init.body as string) : null]);
			const code = status[`${method} ${url}`] ?? 200;
			return Promise.resolve({
				ok: code < 300,
				status: code,
				json: () => Promise.resolve({ time: '07:00', public_key: KEY })
			});
		})
	);
	return { calls, subscribe, requestPermission, made };
}

const text = () => document.body.textContent.replace(/\s+/g, ' ');
const button = (name: string) =>
	[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === name)!;
const pressed = () => button('On').getAttribute('aria-pressed') === 'true';
const time = () => document.querySelector<HTMLInputElement>('input[type=time]')!;
const writes = (calls: Call[]) => calls.filter((c) => c[1] !== 'GET');
const render = async () => {
	mounted.push(mount(Card, { target: document.body }));
	await vi.waitFor(() => expect(button('On').disabled && !text().includes('blocked')).toBe(false));
};
// What a keystroke does; `setTime` also leaves the field.
const typeTime = (value: string) => {
	time().value = value;
	time().dispatchEvent(new Event('input', { bubbles: true }));
	time().dispatchEvent(new Event('change', { bubbles: true }));
};
const setTime = (value: string) => {
	typeTime(value);
	time().dispatchEvent(new Event('blur'));
};
const DEVICE: Call = [
	'/api/notifications/device',
	'PUT',
	{ endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } }
];

test('turning on asks for permission, subscribes and saves this device', async () => {
	// spec: notifications / Notifications card / Turn on
	const w = world();
	await render();
	expect(pressed()).toBe(false);
	expect(time().value).toBe('07:00');
	expect(w.requestPermission).not.toHaveBeenCalled();
	button('On').click();
	expect(w.requestPermission).toHaveBeenCalled(); // within the press, as Safari requires
	await vi.waitFor(() => expect(pressed()).toBe(true));
	expect(w.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: KEY });
	expect(writes(w.calls)).toEqual([DEVICE]);
});

test('after a reload the device is still on and is sent again', async () => {
	// spec: notifications / Notifications card / Turn on (after a reload; design D10)
	const w = world({ permission: 'granted', existing: subscription() });
	await render();
	expect(pressed()).toBe(true);
	expect(w.requestPermission).not.toHaveBeenCalled();
	expect(w.subscribe).not.toHaveBeenCalled();
	expect(writes(w.calls)).toEqual([DEVICE]);
});

test('a subscription made for another server key is replaced', async () => {
	// spec: notifications / Morning notification / Daily send (the database was lost)
	const old = subscription([9, 9, 9]);
	const w = world({ permission: 'granted', existing: old });
	await render();
	expect(old.unsubscribe).toHaveBeenCalled();
	expect(w.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: KEY });
	expect(pressed()).toBe(true);
});

test('turning off removes this device only', async () => {
	// spec: notifications / Notifications card / Turn off
	const old = subscription();
	const w = world({ permission: 'granted', existing: old });
	await render();
	w.calls.length = 0;
	button('Off').click();
	await vi.waitFor(() => expect(pressed()).toBe(false));
	expect(writes(w.calls)).toEqual([
		['/api/notifications/device/remove', 'POST', { endpoint: ENDPOINT }]
	]);
	expect(old.unsubscribe).toHaveBeenCalled();
});

test('a changed time is saved at once', async () => {
	// spec: notifications / Notifications card / Change the time
	const w = world();
	await render();
	setTime('06:30');
	await vi.waitFor(() =>
		expect(writes(w.calls)).toEqual([['/api/notifications', 'PUT', { time: '06:30' }]])
	);
	expect(time().value).toBe('06:30');
});

test('an emptied time goes back to the saved one and saves nothing', async () => {
	// spec: notifications / Notifications card / Change the time (emptied field)
	const w = world();
	await render();
	setTime('');
	await vi.waitFor(() => expect(time().value).toBe('07:00'));
	expect(writes(w.calls)).toEqual([]);
	expect(text()).not.toContain('Could not');
});

test('Send a test names this device only', async () => {
	// spec: notifications / Notifications card / Send a test
	const w = world({ permission: 'granted', existing: subscription() });
	await render();
	w.calls.length = 0;
	button('Send a test').click();
	await vi.waitFor(() => expect(text()).toContain('Sent'));
	expect(w.calls).toEqual([['/api/notifications/device/test', 'POST', { endpoint: ENDPOINT }]]);
});

test('a test to a device that is gone turns the switch off', async () => {
	// spec: notifications / Lost devices / App deleted from the phone
	const old = subscription();
	world({
		permission: 'granted',
		existing: old,
		status: { 'POST /api/notifications/device/test': 404 }
	});
	await render();
	button('Send a test').click();
	await vi.waitFor(() => expect(text()).toContain('Turn notifications on again'));
	expect(pressed()).toBe(false);
	expect(old.unsubscribe).toHaveBeenCalled();
});

test('blocked notifications leave the switch off and say where to allow them', async () => {
	// spec: notifications / Notifications card / Blocked
	const w = world({ permission: 'denied', existing: subscription() });
	await render();
	expect(pressed()).toBe(false);
	expect(button('On').disabled).toBe(true);
	expect(text()).toContain('blocked');
	expect(text()).toContain('system settings');
	expect(writes(w.calls)).toEqual([]);
});

test('refusing the permission ends in the blocked state', async () => {
	// spec: notifications / Notifications card / Blocked (refused on turning on)
	const w = world({ answer: 'denied' });
	await render();
	button('On').click();
	await vi.waitFor(() => expect(text()).toContain('blocked'));
	expect(pressed()).toBe(false);
	expect(writes(w.calls)).toEqual([]);
});

test('an iPhone browser is told to add the app to the Home Screen and has no switch', async () => {
	// spec: notifications / Notifications card / Not installed on an iPhone
	const w = world({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
	mounted.push(mount(Card, { target: document.body }));
	await vi.waitFor(() => expect(text()).toContain('Home Screen'));
	expect(button('On')).toBeUndefined();
	expect(w.calls).toEqual([]);
});

test('the installed app on an iPhone has the switch', async () => {
	// spec: notifications / Notifications card / Not installed on an iPhone (the installed app)
	world({ ua: 'Mozilla/5.0 (iPhone)', standalone: true });
	await render();
	expect(button('On')).toBeDefined();
	expect(text()).not.toContain('Home Screen');
});

test.each([
	['turning on', 'PUT /api/notifications/device', () => button('On').click()],
	['the time', 'PUT /api/notifications', () => setTime('06:30')]
])('a failed save of %s shows the last saved state', async (_, request, act) => {
	// spec: notifications / Notifications card / Save fails
	world({ status: { [request]: 500 } });
	await render();
	act();
	await vi.waitFor(() => expect(text()).toContain('Could not save'));
	expect(pressed()).toBe(false);
	expect(time().value).toBe('07:00');
});

test('a failed turn off stays on', async () => {
	// spec: notifications / Notifications card / Save fails
	const old = subscription();
	world({
		permission: 'granted',
		existing: old,
		status: { 'POST /api/notifications/device/remove': 500 }
	});
	await render();
	button('Off').click();
	await vi.waitFor(() => expect(text()).toContain('Could not save'));
	expect(pressed()).toBe(true);
	expect(old.unsubscribe).not.toHaveBeenCalled();
});

test('a time typed digit by digit is saved only as typed in full', async () => {
	// spec: notifications / Notifications card / Change the time
	// Chromium fires `change` per keystroke: typing 08:00 over 07:00 passes 00:00, which the server
	// takes for a time already gone today and so sends nothing at 08:00.
	const w = world();
	await render();
	time().focus();
	typeTime('00:00');
	typeTime('08:00');
	time().blur();
	await vi.waitFor(() =>
		expect(writes(w.calls)).toEqual([['/api/notifications', 'PUT', { time: '08:00' }]])
	);
});

test('a new key refused without a press is recovered by turning on again', async () => {
	// spec: notifications / Notifications card / Turn on (Safari may want a press to subscribe)
	const old = subscription([9, 9, 9]);
	const w = world({ permission: 'granted', existing: old });
	w.subscribe.mockRejectedValueOnce(new DOMException('no gesture', 'NotAllowedError'));
	await render();
	expect(pressed()).toBe(false);
	expect(text()).toContain('Could not save');
	button('On').click();
	await vi.waitFor(() => expect(pressed()).toBe(true));
	expect(text()).not.toContain('Could not save');
	expect(writes(w.calls)).toEqual([DEVICE]);
});

test('dismissing the permission prompt leaves it off without a complaint', async () => {
	// spec: notifications / Notifications card / Turn on (neither allowed nor blocked)
	const w = world({ answer: 'default' });
	await render();
	button('On').click();
	await vi.waitFor(() => expect(button('On').disabled).toBe(false));
	expect(pressed()).toBe(false);
	expect(text()).not.toMatch(/blocked|Could not/);
	expect(writes(w.calls)).toEqual([]);
});

test('a failed test send says so and stays on', async () => {
	// spec: notifications / Notifications card / Send a test (the push service refuses)
	const old = subscription();
	world({
		permission: 'granted',
		existing: old,
		status: { 'POST /api/notifications/device/test': 502 }
	});
	await render();
	button('Send a test').click();
	await vi.waitFor(() => expect(text()).toContain('Could not send a test'));
	expect(pressed()).toBe(true);
	expect(old.unsubscribe).not.toHaveBeenCalled();
});

test('a failed load has no switch and is retried on return', async () => {
	// spec: notifications / Notifications card (load failure)
	const status = { 'GET /api/notifications': 500 };
	world({ status });
	mounted.push(mount(Card, { target: document.body }));
	await vi.waitFor(() => expect(text()).toContain('Could not load notifications'));
	expect(button('On')).toBeUndefined();
	status['GET /api/notifications'] = 200;
	window.dispatchEvent(new Event('focus'));
	await vi.waitFor(() => expect(button('On')).toBeDefined());
	expect(text()).not.toContain('Could not');
});

test('a browser without push is told why and has no switch', async () => {
	// spec: notifications / Notifications card (not supported, e.g. plain HTTP)
	const w = world();
	vi.stubGlobal('navigator', { userAgent: 'Desktop' });
	mounted.push(mount(Card, { target: document.body }));
	await vi.waitFor(() => expect(text()).toContain('need HTTPS'));
	expect(button('On')).toBeUndefined();
	expect(w.calls).toEqual([]);
});
