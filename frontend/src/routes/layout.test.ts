import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { SvelteURL } from 'svelte/reactivity';

const url = vi.hoisted(() => ({ current: new URL('http://x/activities') }));
vi.mock('$app/state', () => ({
	page: {
		get url() {
			return url.current;
		}
	}
}));

import Layout from './+layout.svelte';
import navSource from '#lib/Nav.svelte?raw';

let app: object | undefined;
beforeEach(() => {
	// Offline polls /api/health; tests never hit the network
	vi.stubGlobal('fetch', () => Promise.resolve({ ok: true }));
});
afterEach(() => {
	url.current = new URL('http://x/activities');
	vi.restoreAllMocks();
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

const NAMES = ['Dashboard', 'Planner', 'Activities', 'Stats', 'Health', 'Settings'];
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const link = (name: string) => $(`nav a[aria-label="${name}"]`);
const current = () =>
	[...document.querySelectorAll('nav a[aria-current="page"]')].map((a) =>
		a.getAttribute('aria-label')
	);
const menu = () => $<HTMLButtonElement>('nav button[aria-label="Menu"]');
const more = () => $('nav .more');
const thumb = () => $('nav .thumb');
const at = (path: string) => (url.current = new SvelteURL(`http://x${path}`));
const phone = () =>
	vi.stubGlobal('matchMedia', (q: string) => ({
		matches: q.includes('max-width'),
		addEventListener: () => {},
		removeEventListener: () => {}
	}));
// happy-dom has no layout: every destination sits at 50 px times its place in the navigation
const layout = () => {
	const place = (el: HTMLElement) =>
		50 * [...document.querySelectorAll('nav a, nav button')].indexOf(el);
	for (const prop of ['offsetTop', 'offsetLeft'] as const)
		vi.spyOn(HTMLElement.prototype, prop, 'get').mockImplementation(function (this: HTMLElement) {
			return place(this);
		});
};
const marker = () => thumb().style.getPropertyValue('--t');
const press = (el: Element) => {
	(el as HTMLElement).click();
	flushSync();
};

test('icons with accessible names', () => {
	// spec: app-shell / Icon navigation / Icons with accessible names
	render();
	const links = [...document.querySelectorAll('nav a')];
	expect(links).toHaveLength(6);
	for (const [i, a] of links.entries()) {
		expect(a.textContent?.trim()).toBe('');
		expect(a.getAttribute('aria-label')).toBe(NAMES[i]);
		expect(a.getAttribute('title')).toBe(NAMES[i]);
		expect(a.querySelector('svg[aria-hidden="true"]')!.getAttribute('width')).toBe('22');
	}
	expect(document.body.textContent).not.toContain('train');
	expect($('nav').getAttribute('aria-label')).toBe('Main');
	expect($('nav').classList.contains('card')).toBe(true);
});

test('dashboard and stats have different icons', () => {
	// spec: app-shell / Icon navigation / Distinct dashboard and stats icons
	render();
	const d = (n: string) => $(`nav [data-icon="${n}"] path`).getAttribute('d')!;
	expect(d('dashboard')).not.toBe(d('stats'));
	expect(d('dashboard').match(/z/g)).toHaveLength(4); // four tiles
	expect(d('health')).toContain('M3.2 12h6.3'); // pulse line
});

test('navigation marks the current section', () => {
	// spec: app-shell / Icon navigation / Navigate between sections
	at('/');
	render();
	expect(current()).toEqual(['Dashboard']);
	url.current.pathname = '/activities';
	flushSync();
	expect(current()).toEqual(['Activities']);
	expect(link('Activities').getAttribute('href')).toBe('/activities');
});

test('reload keeps the Planner marked', () => {
	// spec: app-shell / Icon navigation / Reload keeps location
	at('/planner');
	render();
	expect(current()).toEqual(['Planner']);
});

test('destination order with Settings at the end', () => {
	// spec: app-shell / Icon navigation / Destination order with Settings
	render();
	const links = [...document.querySelectorAll('nav a')];
	expect(links.map((a) => a.getAttribute('aria-label'))).toEqual(NAMES);
	expect(links.map((a) => a.getAttribute('href'))).toEqual([
		'/',
		'/planner',
		'/activities',
		'/stats',
		'/health',
		'/settings'
	]);
	expect(link('Settings').classList.contains('settings')).toBe(true);
	expect(more().hasAttribute('inert')).toBe(false); // a sidebar hides nothing
});

test('Settings is a destination and is marked active', () => {
	// spec: app-shell / Icon navigation / Settings is a destination
	at('/settings');
	render();
	expect(current()).toEqual(['Settings']);
});

test('open the menu', () => {
	// spec: app-shell / Phone menu / Open the menu
	phone();
	render();
	expect(menu().getAttribute('aria-expanded')).toBe('false');
	expect(menu().getAttribute('aria-controls')).toBe(more().id);
	expect(more().hasAttribute('inert')).toBe(true);
	press(menu());
	expect(menu().getAttribute('aria-expanded')).toBe('true');
	expect(more().hasAttribute('inert')).toBe(false);
	expect(more().classList.contains('open')).toBe(true);
	expect([...more().querySelectorAll('a')].map((a) => a.getAttribute('aria-label'))).toEqual([
		'Stats',
		'Health',
		'Settings'
	]);
	press(menu()); // Menu again closes it
	expect(menu().getAttribute('aria-expanded')).toBe('false');
});

test('picking from the menu closes it', () => {
	// spec: app-shell / Phone menu / Pick from the menu
	phone();
	render();
	press(menu());
	link('Stats').addEventListener('click', (e) => e.preventDefault()); // no router here
	press(link('Stats'));
	expect(menu().getAttribute('aria-expanded')).toBe('false');
	expect(more().hasAttribute('inert')).toBe(true);
});

test('Escape closes the menu and focuses Menu', () => {
	// spec: app-shell / Phone menu / Close with Escape
	phone();
	render();
	press(menu());
	link('Stats').focus();
	window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
	flushSync();
	expect(menu().getAttribute('aria-expanded')).toBe('false');
	expect(document.activeElement).toBe(menu());
});

test('opening the menu from the keyboard focuses its first link', async () => {
	// spec: app-shell / Phone menu / Open the menu (edge: keyboard)
	phone();
	render();
	menu().focus();
	press(menu()); // click() has detail 0, as Enter and Space do
	await vi.waitFor(() => expect(document.activeElement).toBe(link('Stats')));
});

test('opening the menu with a pointer leaves focus on Menu', async () => {
	// spec: app-shell / Phone menu / Open the menu (edge: pointer)
	phone();
	render();
	menu().focus();
	menu().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
	flushSync();
	await tick();
	expect(document.activeElement).toBe(menu());
});

test('navigating, Back included, closes the menu', () => {
	// spec: app-shell / Phone menu / Pick from the menu (edge: any navigation)
	phone();
	at('/planner');
	render();
	press(menu());
	url.current.pathname = '/activities'; // no press on the menu: Back, or a link in the page
	flushSync();
	expect(menu().getAttribute('aria-expanded')).toBe('false');
});

test('a press outside closes the menu, a press inside does not', () => {
	// spec: app-shell / Phone menu / Press outside
	phone();
	render();
	press(menu());
	const down = (el: Element) => {
		el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
		flushSync();
	};
	down(more());
	expect(menu().getAttribute('aria-expanded')).toBe('true');
	down($('main'));
	expect(menu().getAttribute('aria-expanded')).toBe('false');
});

test('a page inside the menu puts the marker on Menu', () => {
	// spec: app-shell / Phone menu / Menu page is active
	phone();
	layout();
	at('/health');
	render();
	expect(current()).toEqual(['Health']);
	expect(more().contains(link('Health'))).toBe(true);
	expect(thumb().style.getPropertyValue('--l')).toBe('300px'); // Menu, after six links
	expect(menu().classList.contains('on')).toBe(true);
});

test('the marker slides to the new page, leading edge first', async () => {
	// spec: app-shell / Sliding navigation marker / Marker slides to the new page
	layout();
	at('/');
	render();
	await new Promise(requestAnimationFrame); // ready is set after the first paint
	url.current.pathname = '/activities';
	flushSync();
	expect(document.querySelectorAll('nav .thumb')).toHaveLength(1);
	expect(marker()).toBe('100px');
	expect(thumb().classList.contains('fwd')).toBe(true);
	expect(thumb().classList.contains('ready')).toBe(true);
	url.current.pathname = '/';
	flushSync();
	expect(marker()).toBe('0px');
	expect(thumb().classList.contains('back')).toBe(true);
});

test('the marker reaches Settings on desktop', () => {
	// spec: app-shell / Sliding navigation marker / Marker reaches Settings
	layout();
	at('/settings');
	render();
	expect(marker()).toBe('250px');
});

test('the marker is in place on first load', () => {
	// spec: app-shell / Sliding navigation marker / Marker on first load
	layout();
	at('/planner');
	render();
	expect(marker()).toBe('50px');
	expect(thumb().classList.contains('ready')).toBe(false); // nothing to slide from
});

test.each([
	['/activities/i123', ['Activities'], false],
	['/nope', [], true]
])('%s marks %j', (path, marked, off) => {
	// spec: app-shell / Icon navigation / Navigate between sections (edge: sub and unknown routes)
	at(path);
	render();
	expect(current()).toEqual(marked);
	expect(thumb().classList.contains('off')).toBe(off);
});

test('crossing the breakpoint moves the marker and frees the menu row', () => {
	// spec: app-shell / Phone menu / Menu page is active (edge: resize, rotation)
	let change = () => {};
	const media = {
		matches: true,
		addEventListener: (_: string, f: () => void) => (change = f),
		removeEventListener: () => {}
	};
	vi.stubGlobal('matchMedia', () => media);
	layout();
	at('/health');
	render();
	for (const [matches, left] of [
		[false, '200px'], // the Health link
		[true, '300px'] // Menu
	] as const) {
		media.matches = matches;
		change();
		flushSync();
		expect(thumb().style.getPropertyValue('--l')).toBe(left);
		expect(menu().classList.contains('on')).toBe(matches);
		expect(more().hasAttribute('inert')).toBe(matches);
	}
});

test('other keys keep the menu open, and Escape on a closed menu leaves focus alone', () => {
	// spec: app-shell / Phone menu / Close with Escape (edge)
	phone();
	render();
	const key = (k: string) => {
		window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
		flushSync();
	};
	link('Planner').focus();
	key('Escape');
	expect(document.activeElement).toBe(link('Planner'));
	press(menu());
	key('Tab');
	expect(menu().getAttribute('aria-expanded')).toBe('true');
});

test('the marker and the menu move only without reduced motion', () => {
	// spec: app-shell / Sliding navigation marker / Marker with reduced motion
	const style = navSource.slice(navSource.indexOf('<style>'));
	const moving = style.slice(style.indexOf('@media (prefers-reduced-motion: no-preference)'));
	expect(style.match(/transition/g)!.length).toBeGreaterThan(0);
	expect(moving.match(/transition/g)).toHaveLength(style.match(/transition/g)!.length);
});

test('the phone navigation stays opaque', () => {
	// spec: app-shell / Shared cards (the phone bar over scrolling content)
	const phoneStyle = navSource.slice(
		navSource.indexOf('@media (max-width: 767px)'),
		navSource.indexOf('@media (min-width: 768px)')
	);
	expect(phoneStyle).toMatch(/nav\.card\.nav\)\s*{[^}]*background:\s*var\(--surface\);/);
});
