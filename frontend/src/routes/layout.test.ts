import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';

const url = vi.hoisted(() => ({ current: new URL('http://x/activities') }));
vi.mock('$app/state', () => ({
	page: {
		get url() {
			return url.current;
		}
	}
}));

import Layout from './+layout.svelte';

let app: object | undefined;
beforeEach(() => {
	// Offline polls /api/health; tests never hit the network
	vi.stubGlobal('fetch', () => Promise.resolve({ ok: true }));
});
afterEach(() => {
	vi.unstubAllGlobals();
	if (app) void unmount(app);
	app = undefined;
	document.body.innerHTML = '';
});
const render = () => {
	const children = createRawSnippet(() => ({ render: () => '<span>page</span>' }));
	app = mount(Layout, {
		target: document.body,
		props: { children, data: {}, params: {} } as never
	});
	flushSync();
};

test('destinations have icons and labels', () => {
	// spec: app-shell / Top-level navigation / Destinations have icons and labels
	render();
	const links = [...document.querySelectorAll('nav a')];
	expect(links.map((a) => a.textContent?.trim())).toEqual([
		'Dashboard',
		'Planner',
		'Activities',
		'Stats',
		'Health'
	]);
	for (const a of links) expect(a.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
});

test('dashboard and stats have different icons', () => {
	// spec: app-shell / Top-level navigation / Distinct dashboard and stats icons
	render();
	const d = (n: string) => document.querySelector(`nav [data-icon="${n}"] path`)!.getAttribute('d');
	expect(d('dashboard')).not.toBe(d('stats'));
});

test('navigation marks the current section', () => {
	// spec: app-shell / Top-level navigation / Navigate between sections
	render();
	const current = document.querySelectorAll('nav a[aria-current="page"]');
	expect(current).toHaveLength(1);
	expect(current[0].textContent).toContain('Activities');
});

test('Stats is a destination and is marked active on its route', () => {
	// spec: app-shell / Top-level navigation / Navigate between sections
	url.current = new URL('http://x/stats');
	render();
	expect(document.querySelector('nav a[aria-current="page"]')!.textContent).toContain('Stats');
	url.current = new URL('http://x/activities');
});

test('Health is a destination and is marked active on its route', () => {
	// spec: app-shell / Top-level navigation / Navigate between sections
	url.current = new URL('http://x/health');
	render();
	expect(document.querySelector('nav a[aria-current="page"]')!.textContent).toContain('Health');
	url.current = new URL('http://x/activities');
});

test('wordmark is rendered inside the navigation', () => {
	// spec: app-shell / Top-level navigation / Wordmark on desktop
	render();
	expect(document.querySelector('nav .wordmark')!.textContent).toBe('train_buddy');
});

test('wordmark precedes destinations and links point to their routes', () => {
	// spec: app-shell / Top-level navigation / Wordmark on desktop
	render();
	const nav = document.querySelector('nav')!;
	const first = nav.querySelector('.wordmark, a')!;
	expect(first.classList.contains('wordmark')).toBe(true);
	expect([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
		'/',
		'/planner',
		'/activities',
		'/stats',
		'/health'
	]);
});

test('destination order has no Settings entry', () => {
	// spec: app-shell / Top-level navigation / Destination order
	render();
	expect([...document.querySelectorAll('nav a')].map((a) => a.textContent?.trim())).toEqual([
		'Dashboard',
		'Planner',
		'Activities',
		'Stats',
		'Health'
	]);
});

test('Settings URL marks no destination active', () => {
	// spec: app-shell / Top-level navigation / Settings outside the bar
	url.current = new URL('http://x/settings');
	render();
	expect(document.querySelectorAll('nav a[aria-current]')).toHaveLength(0);
	url.current = new URL('http://x/activities');
});
