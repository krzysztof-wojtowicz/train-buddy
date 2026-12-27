import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { type Component, createRawSnippet, flushSync, mount, unmount } from 'svelte';
import Button from './Button.svelte';
import Segmented from './Segmented.svelte';
import segmentedSource from './Segmented.svelte?raw';
import Message from './Message.svelte';
import Icon from './Icon.svelte';
import Num from './Num.svelte';
import SportIcon from './SportIcon.svelte';

let mounted: object[] = [];
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

const text = (t: string) => createRawSnippet(() => ({ render: () => `<span>${t}</span>` }));
const render = (c: unknown, props: Record<string, unknown>) => {
	mounted.push(mount(c as Component<Record<string, unknown>>, { target: document.body, props }));
	flushSync();
};

test.each(['primary', 'secondary', 'ghost', 'danger'] as const)('Button %s variant', (variant) => {
	// spec: app-shell / Shared buttons / Same look on every screen
	render(Button, { variant, children: text('Go'), title: 'tip' });
	const b = document.querySelector('button')!;
	expect(b.dataset.variant).toBe(variant);
	expect(b.type).toBe('button');
	expect(b.title).toBe('tip');
});

test('disabled Button ignores clicks', () => {
	// spec: app-shell / Shared buttons / Disabled button
	const onclick = vi.fn();
	render(Button, { disabled: true, onclick, children: text('Go') });
	const b = document.querySelector('button')!;
	b.click();
	expect(b.disabled).toBe(true);
	expect(onclick).not.toHaveBeenCalled();
});

const options = [
	{ value: '3m', label: '3m' },
	{ value: '1y', label: '1y' }
];
const pressed = () =>
	[...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'));

test('Segmented marks the selected option as pressed', () => {
	// spec: app-shell / Shared single-choice toggle / Pick a chart range
	render(Segmented, { options, value: '1y', label: 'Range' });
	expect(pressed()).toEqual(['false', 'true']);
	expect(document.querySelector('[role=group]')!.getAttribute('aria-label')).toBe('Range');
});

test('Segmented keeps the selection unless clearable', () => {
	// spec: app-shell / Shared single-choice toggle / Pick a chart range
	render(Segmented, { options, value: '1y', label: 'Range' });
	document.querySelectorAll('button')[1].click();
	flushSync();
	expect(pressed()).toEqual(['false', 'true']);
	document.querySelectorAll('button')[0].click();
	flushSync();
	expect(pressed()).toEqual(['true', 'false']);
});

test('clearable Segmented clears on the selected option', () => {
	// spec: app-shell / Shared single-choice toggle / Pick a chart range
	render(Segmented, { options, value: '1y', clearable: true, label: 'Range' });
	document.querySelectorAll('button')[1].click();
	flushSync();
	expect(pressed()).toEqual(['false', 'false']);
});

test('clearable Segmented hides the marker when cleared', () => {
	// spec: app-shell / Shared single-choice toggle / Cleared selection
	render(Segmented, { options, value: '1y', clearable: true, label: 'Range' });
	const thumb = document.querySelector('[data-testid=thumb]')!;
	expect(thumb.classList.contains('off')).toBe(false);
	document.querySelectorAll('button')[1].click();
	flushSync();
	expect(thumb.classList.contains('off')).toBe(true);
});

test('Segmented thumb is shown and direction follows the selection', () => {
	// spec: app-shell / Shared single-choice toggle / Marker slides
	render(Segmented, { options, value: '1y', label: 'Range' });
	const thumb = document.querySelector('[data-testid=thumb]')!;
	expect(thumb.classList.contains('off')).toBe(false);
	expect(thumb.classList.contains('fwd')).toBe(true);
	document.querySelectorAll('button')[0].click();
	flushSync();
	expect(thumb.classList.contains('back')).toBe(true);
	expect(thumb.classList.contains('off')).toBe(false);
});

test.each([
	['error', 'alert', 'Could not save'],
	['success', 'status', 'Saved'],
	['warning', 'status', 'Careful']
] as const)('Message %s', (kind, role, msg) => {
	// spec: app-shell / Status messages / Error message
	// spec: app-shell / Status messages / Success message
	render(Message, { kind, children: text(msg) });
	const el = document.querySelector(`[role=${role}]`)!;
	expect(el.classList.contains(kind)).toBe(true);
	expect(el.textContent).toBe(msg);
});

test.each(['dashboard', 'activities', 'planner', 'stats', 'health', 'settings', 'menu'] as const)(
	'Icon %s',
	(name) => {
		// spec: app-shell / Icon navigation / Icons with accessible names
		render(Icon, { name });
		expect(document.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
		expect(document.querySelector('svg')!.dataset.icon).toBe(name);
	}
);

test('Num puts the number in .num and the unit outside', () => {
	// spec: app-shell / Typography / Numbers align in columns
	render(Num, { value: '42.18 km' });
	expect(document.querySelector('.num')!.textContent).toBe('42.18');
	expect(document.body.textContent).toBe('42.18\u00a0km');
});

test('Num puts every number in .num, units outside', () => {
	// spec: app-shell / Typography / Numbers align in columns
	render(Num, { value: '1 h 24 min' });
	expect([...document.querySelectorAll('.num')].map((n) => n.textContent)).toEqual(['1', '24']);
	expect(document.body.textContent).toBe('1\u00a0h\u00a024\u00a0min');
	document.body.innerHTML = '';
	render(Num, { value: '4:49 /km' });
	expect(document.querySelector('.num')!.textContent).toBe('4:49');
});

test.each([
	['-7', ['-7'], '-7'],
	['1:32:05', ['1:32:05'], '1:32:05'],
	['218 W', ['218'], '218 W'],
	['42.18 km', ['42.18'], '42.18 km']
])('Num %s', (value, nums, all) => {
	// spec: app-shell / Typography / Numbers align in columns
	render(Num, { value });
	expect([...document.querySelectorAll('.num')].map((n) => n.textContent)).toEqual(nums);
	expect(document.body.textContent).toBe(all);
});

// WeekPicker: current week is Monday 21 Dec 2026
import WeekPicker from './WeekPicker.svelte';
const CUR = '2026-12-21';
const picker = (value: string) => {
	const props = {
		current: CUR,
		get value() {
			return value;
		},
		set value(v: string) {
			value = v;
		}
	};
	render(WeekPicker, props);
	return props;
};
const btn = (label: string) =>
	document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
const trigger = () => document.querySelector<HTMLButtonElement>('.trigger')!;
const opts = () => [...document.querySelectorAll<HTMLElement>('[role=option]')];
const press = (el: Element, key: string) => {
	el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
	flushSync();
};

test('Previous week by arrow', () => {
	// spec: dashboard / Week picker controls / Previous week by arrow
	const p = picker('2026-12-14');
	btn('Previous week').click();
	flushSync();
	expect(p.value).toBe('2026-12-07');
});

test('No week after the current one', () => {
	// spec: dashboard / Week picker controls / No week after the current one
	const p = picker(CUR);
	expect(btn('Next week').disabled).toBe(true);
	btn('Next week').click();
	expect(p.value).toBe(CUR);
});

test('spec: dashboard / Week picker controls / Oldest week reached', () => {
	picker('2026-11-23');
	expect(btn('Previous week').disabled).toBe(true);
});

test('spec: dashboard / Week picker controls / Week list length', () => {
	picker('2026-12-14');
	trigger().click();
	flushSync();
	expect(opts().map((o) => o.textContent?.trim())).toEqual([
		'This week',
		'Last week',
		'7–13 Dec',
		'30 Nov – 6 Dec',
		'23–29 Nov'
	]);
	expect(btn('Previous week').disabled).toBe(false);
});

test('Pick from the list', () => {
	// spec: dashboard / Week picker controls / Pick from the list
	const p = picker('2026-12-14');
	trigger().click();
	flushSync();
	expect(trigger().getAttribute('aria-expanded')).toBe('true');
	expect(opts()).toHaveLength(5);
	expect(
		opts()
			.map((o) => o.textContent?.trim())
			.slice(0, 3)
	).toEqual(['This week', 'Last week', '7–13 Dec']);
	expect(opts()[1].getAttribute('aria-selected')).toBe('true');
	opts()[3].click();
	flushSync();
	expect(p.value).toBe('2026-11-30');
	expect(document.querySelector('[role=listbox]')).toBeNull();
});

test('Close by keyboard', async () => {
	// spec: dashboard / Week picker controls / Close by keyboard
	const p = picker('2026-12-14');
	trigger().click();
	await vi.waitFor(() => expect(document.activeElement).toBe(opts()[1]));
	press(opts()[1], 'ArrowDown');
	expect(document.activeElement).toBe(opts()[2]);
	press(opts()[2], 'Escape');
	expect(document.querySelector('[role=listbox]')).toBeNull();
	expect(document.activeElement).toBe(trigger());
	expect(p.value).toBe('2026-12-14');
	trigger().click();
	await vi.waitFor(() => expect(opts()).toHaveLength(5));
	press(document.activeElement!, 'Enter');
	expect(p.value).toBe('2026-12-14');
});

test('Click outside closes the list', async () => {
	// spec: dashboard / Week picker controls (list closes on a click outside it)
	picker(CUR);
	trigger().click();
	await vi.waitFor(() => expect(opts()).toHaveLength(5));
	document.querySelector<HTMLElement>('[popover]')!.hidePopover(); // light dismiss
	flushSync();
	expect(document.querySelector('[role=listbox]')).toBeNull();
});

test('List stays on screen', async () => {
	// spec: dashboard / Week picker controls / List stays on screen
	vi.stubGlobal('innerHeight', 700);
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
		height: 300,
		top: 568,
		bottom: 600
	} as DOMRect);
	picker(CUR);
	trigger().click();
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('[popover]')?.style.bottom).toBe('136px')
	);
});

test('List opens below when there is room', async () => {
	// spec: dashboard / Week picker controls / List stays on screen (edge: room below)
	vi.stubGlobal('innerHeight', 1000);
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
		height: 300,
		top: 168,
		bottom: 200
	} as DOMRect);
	picker(CUR);
	trigger().click();
	await vi.waitFor(() => expect(opts()).toHaveLength(5));
	const list = document.querySelector<HTMLElement>('[popover]')!;
	expect([list.style.top, list.style.bottom]).toEqual(['204px', '']);
});

test('spec: app-shell / Sport icons / Sport without icon', () => {
	render(SportIcon, { key: 'kitesurf' });
	expect(document.querySelector('svg')!.dataset.sportIcon).toBe('other');
	expect(document.querySelectorAll('svg circle, svg path').length).toBeGreaterThan(0);
});

test('spec: app-shell / Sport icons (a sport family shows one of its icons)', () => {
	// every family of the week card (FAMILIES in backend/app/api/plan.py)
	const families = ['run', 'ride', 'swim', 'gym', 'racket', 'target', 'winter', 'other'];
	const icons = families.map((key) => {
		document.body.innerHTML = '';
		render(SportIcon, { key });
		return document.querySelector('svg')!.dataset.sportIcon;
	});
	const own = ['run', 'ride', 'swim', 'strength', 'padel', 'disc_golf', 'nordic_ski', 'other'];
	expect(icons).toEqual(own);
});

test('spec: app-shell / Sport icons (every catalog sport has its own icon)', async () => {
	const { SPORT_ICONS } = await import('./sport-icons.js');
	const keys = [
		'run',
		'trail_run',
		'orienteering',
		'ride',
		'mtb_ride',
		'gravel_ride',
		'indoor_ride',
		'swim',
		'strength',
		'yoga',
		'mobility',
		'padel',
		'disc_golf',
		'other'
	];
	for (const k of keys) expect(SPORT_ICONS[k], k).toBeTruthy();
});

test('Segmented content snippet replaces the text, keeps the label and resets when clearable', () => {
	// spec: activity-feedback / Feedback form on the detail screen / Save on screen (feel slider)
	const opts = [1, 2, 3].map((v) => ({ value: v, label: `Feel ${v}` }));
	let value: number | null = 2;
	render(Segmented, {
		options: opts,
		label: 'Feel',
		clearable: true,
		content: createRawSnippet<[{ value: number }]>((o) => ({
			render: () => `<svg data-face="${o().value}"></svg>`
		})),
		get value() {
			return value;
		},
		set value(v: number | null) {
			value = v;
		}
	});
	const b = [...document.querySelectorAll('button')];
	expect(b.map((x) => x.getAttribute('aria-label'))).toEqual(['Feel 1', 'Feel 2', 'Feel 3']);
	expect(b.map((x) => x.textContent.trim())).toEqual(['', '', '']);
	expect(b[1].querySelector('[data-face="2"]')).not.toBeNull();
	b[2].click();
	flushSync();
	expect(value).toBe(3);
	b[2].click(); // keyboard Enter/Space on a button fires click
	flushSync();
	expect(value).toBeNull();
});

// Card
import Card from './Card.svelte';
import ActivityTile from './ActivityTile.svelte';
import Dialog from './Dialog.svelte';
import dialogSource from './Dialog.svelte?raw';
import buttonSource from './Button.svelte?raw';

test('Card without href is a section, with href a link', () => {
	// spec: app-shell / Shared cards / Same card on every screen
	render(Card, { children: text('x') });
	expect(document.querySelector('section.card')).not.toBeNull();
	expect(document.querySelector('a')).toBeNull();
	render(Card, { href: '/x', children: text('y') });
	expect(document.querySelector('a.card')!.getAttribute('href')).toBe('/x');
});

test('Card dashed, muted and compact classes', () => {
	// spec: app-shell / Shared cards / Same card on every screen
	render(Card, { dashed: true, muted: true, compact: true, children: text('x') });
	const c = document.querySelector('.card')!;
	for (const k of ['dashed', 'muted', 'compact']) expect(c.classList.contains(k)).toBe(true);
	expect(c.classList.contains('link')).toBe(false);
});

test('Same card on every screen: Activities tile and Dashboard card share the surface', () => {
	// spec: app-shell / Shared cards / Same card on every screen
	render(Card, { children: text('x') });
	render(ActivityTile, {
		activity: {
			id: 'a',
			name: 'Run',
			start_time: '2026-12-20T07:00:00Z',
			utc_offset_s: 0,
			profile: []
		},
		family: 'run'
	});
	const cards = document.querySelectorAll('.card');
	expect(cards).toHaveLength(2);
	expect(cards[1].classList.contains('link')).toBe(true);
});

test('Clickable card hover: only links get the hover class', () => {
	// spec: app-shell / Shared cards / Clickable card hover
	render(Card, { href: '/x', children: text('x') });
	render(Card, { children: text('y') });
	expect([...document.querySelectorAll('.card')].map((c) => c.classList.contains('link'))).toEqual([
		true,
		false
	]);
});

// Dialog
const stubOpener = () => {
	const b = document.createElement('button');
	document.body.append(b);
	b.focus();
	return b;
};

test('Dialog renders title, body and actions in order', () => {
	// spec: app-shell / Shared dialog / Dialog layout
	render(Dialog, {
		title: 'Add workout',
		children: text('body'),
		actions: createRawSnippet(() => ({
			render: () => '<span><button>Cancel</button><button>Save</button></span>'
		}))
	});
	expect(document.querySelector('h2')!.textContent).toBe('Add workout');
	expect(document.querySelector('.body')!.textContent).toBe('body');
	expect([...document.querySelectorAll('.actions button')].map((b) => b.textContent)).toEqual([
		'Cancel',
		'Save'
	]);
});

test('Dialog closes on Escape and returns focus to the opener', () => {
	// spec: app-shell / Shared dialog / Open and close by keyboard
	const opener = stubOpener();
	const onclose = vi.fn();
	render(Dialog, { title: 'T', children: text('b'), onclose });
	expect(document.querySelector('dialog')!.hasAttribute('open')).toBe(true);
	document
		.querySelector('dialog')!
		.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
	flushSync();
	expect(onclose).toHaveBeenCalledTimes(1);
	expect(document.querySelector('dialog')!.hasAttribute('open')).toBe(false);
	expect(document.activeElement).toBe(opener);
});

const actionsSnippet = createRawSnippet(() => ({
	render: () => '<span><button>Save</button></span>'
}));
const dlg = () => document.querySelector('dialog')!;

test('long dialog: header, body and footer are siblings, tall is opt-in', () => {
	// spec: app-shell / Dialogs on a phone / Long dialog (structure; scrolling is manual)
	render(Dialog, { title: 'T', children: text('b'), actions: actionsSnippet });
	expect([...dlg().children].map((c) => c.className.split(' ')[0])).toEqual([
		'head',
		'body',
		'actions'
	]);
	expect(dlg().classList.contains('tall')).toBe(false);
	expect(dialogSource).toMatch(/\.body {[^}]*overflow: auto;[^}]*overscroll-behavior: contain;/);
});

test('tall Dialog keeps its phone height', () => {
	// spec: app-shell / Dialogs on a phone / Long dialog (fixed height; measured manually)
	render(Dialog, { title: 'T', tall: true, children: text('b') });
	expect(dlg().classList.contains('tall')).toBe(true);
	expect(dialogSource).toContain('@media (max-width: 767px), (max-height: 480px)');
});

test('primary buttons are 44 px on a phone', () => {
	// spec: app-shell / Reference devices (primary touch targets; measured manually)
	expect(buttonSource).toMatch(
		/@media \(max-width: 767px\), \(max-height: 480px\) {\s*\.primary {\s*height: 44px;/
	);
});

test('page behind an open dialog is locked without a sideways shift', () => {
	// spec: app-shell / Page behind a window is locked / Scroll over the page
	// spec: app-shell / Page behind a window is locked / Close the window
	// spec: app-shell / Page behind a window is locked / No sideways shift
	const css = readFileSync('src/lib/tokens.css', 'utf8'); // vitest empties css ?raw imports
	expect(css).toMatch(/html:has\(dialog\[open\]\) {\s*overflow: hidden;/);
	expect(css).toMatch(/@media \(min-width: 768px\) {\s*html {\s*scrollbar-gutter: stable;/);
});

test('the dialog itself takes focus on opening, not a control', () => {
	// spec: app-shell / No field is focused on opening / Open a dialog on a phone
	// spec: app-shell / No field is focused on opening / Tab after opening (Tab itself is the browser's)
	render(Dialog, { title: 'T', children: text('<input />'), actions: actionsSnippet });
	expect(document.activeElement).toBe(dlg());
	expect(dlg().getAttribute('tabindex')).toBe('-1');
	expect(dlg().autofocus).toBe(true); // Svelte sets the property
});

test('a Dialog removed by its parent unlocks the page and returns focus', () => {
	// spec: app-shell / Page behind a window is locked / Close the window
	const opener = stubOpener();
	const app = mount(Dialog, { target: document.body, props: { title: 'T', children: text('b') } });
	flushSync();
	expect(document.querySelector('dialog[open]')).not.toBeNull();
	void unmount(app);
	flushSync();
	expect(document.querySelector('dialog[open]')).toBeNull();
	expect(document.activeElement).toBe(opener);
});

test('a closed Dialog neither locks the page nor takes focus', async () => {
	const opener = stubOpener();
	render(Dialog, { title: 'T', open: false, children: text('<input />') });
	await Promise.resolve(); // Svelte autofocus runs in a microtask
	expect(document.querySelector('dialog[open]')).toBeNull();
	expect(document.activeElement).toBe(opener);
});

test('WeekPicker lists weeks ahead and leaves the arrows open with after and limit', () => {
	// spec: planner / Loading weeks (weeks ahead without a limit)
	const p = {
		current: CUR,
		after: 8,
		limit: false,
		value: CUR
	};
	render(WeekPicker, p);
	expect(btn('Next week').disabled).toBe(false);
	trigger().click();
	flushSync();
	const labels = opts().map((o) => o.textContent?.trim());
	expect(labels).toHaveLength(13);
	expect(labels[7]).toBe('Next week');
	expect(labels[8]).toBe('This week');
	expect(labels.at(-1)).toBe('23–29 Nov');
});

test('Step types on a phone', () => {
	// spec: app-shell / Toggle fits its container / Step types on a phone
	const at = (top: number, left: number) => ({ top, left, height: 24, width: 100 });
	const boxes = [at(2, 2), at(28, 104)];
	const spy = (k: 'offsetTop' | 'offsetLeft' | 'offsetHeight' | 'offsetWidth' | 'clientHeight') =>
		vi.spyOn(HTMLElement.prototype, k, 'get').mockImplementation(function (this: HTMLElement) {
			if (k === 'clientHeight') return 54;
			const i = [...this.parentElement!.querySelectorAll('button')].indexOf(this as never);
			const key = k.slice(6).toLowerCase() as 'top' | 'left' | 'height' | 'width';
			return boxes[i]?.[key] ?? 0;
		});
	const spies = (['offsetTop', 'offsetLeft', 'offsetHeight', 'clientHeight'] as const).map(spy);
	// the label "1y" is the widest one
	vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
		this: HTMLElement
	) {
		return this.textContent?.trim() === '1y' ? 90 : 60;
	});
	render(Segmented, { options, value: '1y', label: 'Range' });
	const thumb = document.querySelector<HTMLElement>('[data-testid=thumb]')!;
	expect(thumb.style.getPropertyValue('--t')).toBe('28px');
	expect(thumb.style.getPropertyValue('--b')).toBe('2px');
	// every part gets the widest width and none grows, so wrapped rows stay equal
	expect(thumb.parentElement!.style.getPropertyValue('--w')).toBe('91px');
	expect(segmentedSource).toContain('flex: 0 0 var(--w, auto);');
	spies.forEach((s) => s.mockRestore());
});

test('a toggle measured before the web font arrived is measured again', async () => {
	// spec: app-shell / Toggle fits its container / Step types on a phone (no label cut or broken)
	let arrive!: () => void;
	const ready = new Promise<void>((r) => (arrive = r));
	Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } });
	const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
	render(Segmented, { options, value: '1y', label: 'Range' });
	const track = document.querySelector<HTMLElement>('.track')!;
	expect(track.style.getPropertyValue('--w')).toBe('61px');
	width.mockReturnValue(90); // the wider font
	arrive();
	await ready;
	expect(track.style.getPropertyValue('--w')).toBe('91px');
	delete (document as { fonts?: unknown }).fonts;
});
