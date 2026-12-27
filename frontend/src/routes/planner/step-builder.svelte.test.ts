import { afterEach, expect, test, vi } from 'vitest';
import { type Component, flushSync, mount, unmount } from 'svelte';
import type { Repeat, Step, Zones } from '#lib/api.js';
import StepBuilder from '#lib/StepBuilder.svelte';
import type { Entry } from '#lib/steps.js';

let m: object | null = null;
const box = $state<{ steps: Entry[] }>({ steps: [] });
afterEach(() => {
	if (m) void unmount(m);
	m = null;
	document.body.innerHTML = '';
	delete (Element.prototype as Partial<Element>).scrollIntoView;
});

const st = (type: Step['type'], value = 600, target: Step['target'] = null): Step => ({
	kind: 'step',
	type,
	length: { unit: 's', value },
	target
});
const rep = (count: number, ...s: Step[]): Repeat => ({ kind: 'repeat', count, steps: s });

// A `$state` list kept outside the component so the test can read what was bound back.
function render(init: Entry[], family = 'run', zones: Zones | null = null) {
	box.steps = init;
	m = mount(StepBuilder as Component<{ steps: Entry[]; family: string; zones: Zones | null }>, {
		target: document.body,
		props: {
			get steps() {
				return box.steps;
			},
			set steps(v) {
				box.steps = v;
			},
			family,
			zones
		}
	});
	flushSync();
}
const btn = (t: string) =>
	[...document.querySelectorAll<HTMLButtonElement>('button')].find(
		(b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === t
	)!;
const click = (b: HTMLElement) => {
	b.click();
	flushSync();
};
const rows = () => [...document.querySelectorAll('.summary')].map((r) => r.textContent.trim());
const change = (el: HTMLInputElement, v: string) => {
	el.value = v;
	el.dispatchEvent(new Event('change', { bubbles: true }));
	flushSync();
};

test('Collapsed summary', () => {
	// spec: workout-editor / Step rows / Collapsed summary
	const km = st('interval', 1000, { kind: 'pace', mode: 'absolute', low: 1000 / 210, high: null });
	km.length = { unit: 'm', value: 1000 };
	render([rep(10, km)]);
	expect(rows()).toEqual(['Interval · 1 km · 3:30 /km']);
	expect(document.querySelector<HTMLInputElement>('[aria-label="Repeat count"]')!.value).toBe('10');
});

test('Expand one row', () => {
	// spec: workout-editor / Step rows / Expand one row
	render([st('warmup'), st('interval')]);
	click(document.querySelectorAll<HTMLElement>('.summary')[0]);
	expect(document.querySelectorAll('.editor')).toHaveLength(1);
	click(document.querySelectorAll<HTMLElement>('.summary')[1]);
	expect(document.querySelectorAll('.editor')).toHaveLength(1);
	expect(document.querySelectorAll('.summary')[0].getAttribute('aria-expanded')).toBe('false');
	expect(document.querySelectorAll('.summary')[1].getAttribute('aria-expanded')).toBe('true');
});

test('Remove a step', () => {
	// spec: workout-editor / Step rows / Remove a step
	render([rep(5, st('interval', 180), st('rest', 120))]);
	// the buttons sit on every row, no editor needed
	click(document.querySelectorAll<HTMLElement>('[data-block] [data-variant=danger]')[2]);
	expect(rows()).toEqual(['Interval · 3 min']);
});

test('Pace entry', () => {
	// spec: workout-editor / Step targets in the builder / Pace entry
	const s = st('interval', 1000);
	s.length = { unit: 'm', value: 1000 };
	render([s]);
	click(document.querySelector('.summary')!);
	click(btn('Pace'));
	click(btn('Absolute'));
	change(document.querySelector('[aria-label="From"]')!, '3:30');
	expect(rows()).toEqual(['Interval · 1 km · 3:30 /km']);
});

test('Swim pace unit', () => {
	// spec: workout-editor / Step targets in the builder / Swim pace unit
	render([st('interval')], 'swim');
	click(document.querySelector('.summary')!);
	click(btn('Pace'));
	click(btn('Absolute'));
	change(document.querySelector('[aria-label="From"]')!, '1:40');
	expect(rows()[0]).toMatch(/1:40 \/100m$/);
});

test('Default target kind', () => {
	// spec: workout-editor / Step targets in the builder / Default target kind
	render([], 'ride');
	click(btn('+ Repeat'));
	click(document.querySelector('.summary')!);
	click(btn('Zone'));
	expect((box.steps[0] as Repeat).steps[0].target?.kind).toBe('power');
});

test('Default warm-up targets power for a ride', () => {
	// spec: workout-editor / Add and edit workouts with steps / Default warm-up for a ride
	render([], 'ride');
	click(btn('+ Step'));
	expect(box.steps).toEqual([
		st('warmup', 900, { kind: 'power', mode: 'zone', low: 1, high: null })
	]);
});

test('First step', () => {
	// spec: workout-editor / Adding steps and repeats / First step
	render([]);
	click(btn('+ Step'));
	expect(box.steps).toEqual([st('warmup', 900, { kind: 'hr', mode: 'zone', low: 1, high: null })]);
});

test('Copy the previous step', () => {
	// spec: workout-editor / Adding steps and repeats / Copy the previous step
	const z1 = st('warmup', 900, { kind: 'hr', mode: 'zone', low: 1, high: null });
	render([z1]);
	click(btn('+ Step'));
	expect(box.steps).toHaveLength(2);
	expect(box.steps[1]).toEqual(z1);
});

test('Add a repeat', () => {
	// spec: workout-editor / Adding steps and repeats / Add a repeat
	render([]);
	click(btn('+ Repeat'));
	const count = document.querySelector<HTMLInputElement>('[aria-label="Repeat count"]')!;
	count.value = '10';
	count.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
	const r = box.steps[0] as Repeat;
	expect([r.kind, r.count, r.steps.map((s) => s.type)]).toEqual([
		'repeat',
		10,
		['interval', 'rest']
	]);
});

test('Move up by button', () => {
	// spec: workout-editor / Reordering steps / Move up by button
	render([rep(5, st('interval', 180), st('rest', 120)), st('cooldown')]);
	click(document.querySelectorAll<HTMLElement>('[data-block] [aria-label="Move up"]')[3]);
	expect((box.steps[0] as Repeat).steps.map((s) => s.type)).toEqual([
		'interval',
		'rest',
		'cooldown'
	]);
});

const type = (el: HTMLInputElement, v: string) => {
	el.value = v;
	el.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
};

test('Retype a duration', () => {
	// spec: workout-editor / Step length in the builder / Retype a duration
	render([st('interval', 600)]);
	click(document.querySelector('.summary')!);
	const min = document.querySelector<HTMLInputElement>('[aria-label="Minutes"]')!;
	type(min, '');
	expect(min.value).toBe('');
	type(min, '30');
	min.dispatchEvent(new Event('blur'));
	expect((box.steps[0] as Step).length).toEqual({ unit: 's', value: 1800 });
	type(min, '0');
	min.dispatchEvent(new Event('blur'));
	flushSync();
	expect(min.value).toBe('30');
});

test('Lap length', () => {
	// spec: workout-editor / Step length in the builder / Lap length
	render([st('warmup')]);
	click(document.querySelector('.summary')!);
	click(btn('Lap'));
	const min = document.querySelector<HTMLInputElement>('[aria-label="Minutes"]')!;
	expect(min.value).toBe('10');
	expect(rows()).toEqual(['Warm up · 10 min until lap']);
	type(min, '12');
	expect((box.steps[0] as Step).length).toEqual({ unit: 'lap', value: 720 });
});

const BAND = (zone: number, low: number, high: number | null) => ({ zone, low, high });
const ZONES: Zones = {
	hr: [BAND(1, 0, 157), BAND(2, 158, 167), BAND(3, 168, 176)],
	power: [BAND(1, 0, 110), BAND(2, 111, 150), BAND(7, 301, null)],
	pace: [],
	lthr: 170,
	ftp: 200,
	threshold_pace: null
};
const openZones = (kind: string, z: Zones = ZONES, family = 'run') => {
	render([st('interval')], family, z);
	click(document.querySelector('.summary')!);
	click(btn(kind));
	click(btn('Zone'));
	click(document.querySelector('[aria-label="Zone"][aria-haspopup]')!);
};
const options = () =>
	[...document.querySelectorAll('[role=option]')].map((o) => o.textContent.trim());

test('Pick a heart-rate zone', () => {
	// spec: workout-editor / Zone picker / Pick a heart-rate zone
	openZones('Heart rate');
	expect(options()).toContain('Z2 · 158-167 bpm');
	expect(document.querySelector('select')).toBeNull();
	click(document.querySelectorAll<HTMLElement>('[role=option]')[1]);
	expect((box.steps[0] as Step).target).toMatchObject({ kind: 'hr', mode: 'zone', low: 2 });
	expect(document.querySelector('[role=listbox]')).toBeNull();
});

test('Pick a power zone', () => {
	// spec: workout-editor / Zone picker / Pick a power zone
	openZones('Power', ZONES, 'ride');
	expect(options()).toContain('Z2 · 111-150 W');
	expect(document.querySelector('select')).toBeNull();
});

test('Zone outside the known zones shows its number', () => {
	// spec: workout-editor / Zone picker (unknown zones)
	render([st('interval', 600, { kind: 'hr', mode: 'zone', low: 7, high: null })], 'run', ZONES);
	click(document.querySelector('.summary')!);
	expect(document.querySelector('[aria-haspopup]')!.textContent.trim()).toBe('Z7');
});

test('Open top zone', () => {
	// spec: workout-editor / Zone picker / Open top zone
	openZones('Power', ZONES, 'ride');
	expect(options()).toContain('Z7 · 301+ W');
});

test('Zone picker without known zones lists Z1 to Z7', () => {
	// spec: workout-editor / Zone picker (unknown zones)
	openZones('Heart rate', { ...ZONES, hr: [] });
	expect(options()).toEqual(['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7']);
});

test('Zone picker keyboard and Escape', () => {
	// spec: workout-editor / Zone picker (keyboard)
	openZones('Heart rate');
	const key = (el: Element, k: string) => {
		el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
		flushSync();
	};
	const opts = () => [...document.querySelectorAll('[role=option]')];
	key(opts()[0], 'ArrowDown');
	expect(document.activeElement).toBe(opts()[1]);
	key(opts()[1], 'Enter');
	expect((box.steps[0] as Step).target).toMatchObject({ low: 2 });
	click(document.querySelector('[aria-label="Zone"][aria-haspopup]')!);
	key(opts()[0], 'Escape');
	expect(document.querySelector('[role=listbox]')).toBeNull();
	expect((box.steps[0] as Step).target).toMatchObject({ low: 2 });
});

// jsdom has no layout: every block is 100 px high, stacked in current DOM order.
function layout() {
	// happy-dom rejects a cancelled animation, which a browser does not.
	Element.prototype.animate = () =>
		({ cancel() {}, finish() {}, finished: Promise.resolve() }) as never;
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const blocks = [...document.querySelectorAll('[data-block]')];
		const own = this.matches('[data-block]') ? [this] : [...this.querySelectorAll('[data-block]')];
		const top = own.length ? blocks.indexOf(own[0]) * 100 : 0;
		const height = Math.max(own.length, 1) * 100;
		return {
			top,
			left: 0,
			right: 500,
			bottom: top + height,
			width: 500,
			height,
			x: 0,
			y: top
		} as DOMRect;
	});
}
const pointer = (target: EventTarget, type: string, y: number, x = 10) =>
	target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }));
const grab = (n: number, y: number) => {
	pointer(document.querySelectorAll('.handle')[n], 'pointerdown', y);
	flushSync();
};
const dragTo = (y: number, x = 10) => {
	pointer(window, 'pointermove', y, x);
	flushSync();
};
afterEach(() => vi.restoreAllMocks());

test('Drag a repeat', () => {
	// spec: workout-editor / Reordering steps / Drag a repeat
	layout();
	render([st('warmup'), rep(5, st('interval', 180), st('rest', 120))]);
	grab(1, 150);
	expect(document.querySelector('.float')!.textContent.trim()).toBe('5x');
	dragTo(10);
	pointer(window, 'pointerup', 10);
	flushSync();
	expect(box.steps.map((e) => e.kind)).toEqual(['repeat', 'step']);
	expect((box.steps[0] as Repeat).steps).toHaveLength(2);
	expect(document.querySelector('.float')).toBeNull();
});

test('Placeholder while dragging', () => {
	// spec: workout-editor / Reordering steps / Placeholder while dragging
	layout();
	render([st('warmup'), st('interval'), st('cooldown')]);
	grab(2, 250);
	dragTo(10);
	const first = document.querySelector('.builder > .item')!;
	expect(first.classList.contains('dragging')).toBe(true);
	expect(first.textContent).toContain('Cool down');
	expect(document.querySelectorAll('.builder > .item')[1].textContent).toContain('Warm up');
	expect(box.steps.map((e) => (e as Step).type)).toEqual(['warmup', 'interval', 'cooldown']);
	pointer(window, 'pointerup', 10);
	flushSync();
	expect(box.steps.map((e) => (e as Step).type)).toEqual(['cooldown', 'warmup', 'interval']);
});

test('Escape cancels a drag', () => {
	// spec: workout-editor / Reordering steps (design D10: Escape restores the list)
	layout();
	render([st('warmup'), st('cooldown')]);
	grab(1, 150);
	dragTo(10);
	window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
	flushSync();
	expect(document.querySelector('.float')).toBeNull();
	expect(document.querySelector('.dragging')).toBeNull();
	expect(rows()[0]).toContain('Warm up');
	expect(box.steps.map((e) => (e as Step).type)).toEqual(['warmup', 'cooldown']);
});

test('a drag released far outside the list is cancelled', () => {
	// spec: workout-editor / Reordering steps (design D10)
	layout();
	render([st('warmup'), st('cooldown')]);
	grab(1, 150);
	dragTo(10);
	pointer(window, 'pointerup', 900);
	flushSync();
	expect(box.steps.map((e) => (e as Step).type)).toEqual(['warmup', 'cooldown']);
});

test('Drag a step below a repeat into it', () => {
	// spec: workout-editor / Reordering steps (past the edge of a repeat)
	layout();
	render([rep(2, st('interval'), st('rest')), st('cooldown')]);
	grab(3, 350);
	dragTo(260, 30);
	pointer(window, 'pointerup', 260, 30);
	flushSync();
	expect(box.steps).toHaveLength(1);
	expect((box.steps[0] as Repeat).steps.map((x) => x.type)).toEqual([
		'interval',
		'rest',
		'cooldown'
	]);
});

test("Drag a repeat's last step out of it", () => {
	// spec: workout-editor / Reordering steps (past the edge of a repeat)
	layout();
	render([rep(2, st('interval'), st('rest')), st('warmup')]);
	grab(2, 250);
	dragTo(260);
	pointer(window, 'pointerup', 260);
	flushSync();
	expect(box.steps.map((e) => e.kind)).toEqual(['repeat', 'step', 'step']);
	expect((box.steps[0] as Repeat).steps).toHaveLength(1);
	expect((box.steps[1] as Step).type).toBe('rest');
});

test('Steady step type', () => {
	// spec: workout-editor / Step rows / Steady step type
	render([st('warmup')]);
	click(document.querySelector('.summary')!);
	const toggle = document.querySelector('[role=group][aria-label="Step type"]')!;
	expect([...toggle.querySelectorAll('button')].map((x) => x.textContent.trim())).toEqual([
		'Warm up',
		'Interval',
		'Rest',
		'Cool down',
		'Other'
	]);
	// one row where the labels fit, wrapping only where they do not: no fixed grid
	expect(toggle.classList.contains('grid')).toBe(false);
});

test('Other step type', () => {
	// spec: workout-editor / Step rows / Other step type
	render([st('warmup')]);
	click(document.querySelector('.summary')!);
	click(btn('Other'));
	expect((box.steps[0] as Step).type).toBe('other');
	expect(document.querySelector('.summary.other .type')!.textContent).toBe('Other');
});

test('Muted step detail', () => {
	// spec: workout-editor / Step rows / Type and detail
	render([st('interval', 180)]);
	expect(document.querySelector('.summary .type')!.textContent).toBe('Interval');
	expect(document.querySelector('.summary .detail')!.textContent).toContain('3 min');
});

test('One add row', () => {
	// spec: workout-editor / Adding steps and repeats / One add row
	render([rep(5, st('interval'), st('rest'))]);
	expect(
		[...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === '+ Step')
	).toHaveLength(1);
	expect(document.querySelector('.add')!.textContent).toMatch(/\+ Step\s*\+ Repeat/);
	const count = document.querySelector('[aria-label="Repeat count"]')!;
	expect(count.previousSibling!.textContent!.trim()).toBe('x');
});

test('Drag a step into a repeat', () => {
	// spec: workout-editor / Reordering steps / Drag into a repeat
	layout();
	render([st('warmup'), rep(2, st('interval'), st('rest'))]);
	grab(0, 50);
	dragTo(260, 30);
	pointer(window, 'pointerup', 260, 30);
	flushSync();
	expect(box.steps).toHaveLength(1);
	expect((box.steps[0] as Repeat).steps.map((x) => x.type)).toEqual(['interval', 'warmup', 'rest']);
});

test('spec: workout-editor / Step rows / Row controls stay on the right', () => {
	render([st('interval', 600)]);
	expect(document.querySelectorAll('.row [aria-label="Move down"]')).toHaveLength(1);
	click(document.querySelector('.summary')!);
	expect(document.querySelectorAll('.editor [aria-label="Move up"]')).toHaveLength(0);
});

test('spec: workout-editor / Step rows / Absolute fields on one row', () => {
	render([st('interval', 600)]);
	click(document.querySelector('.summary')!);
	click(btn('Heart rate'));
	click(btn('Absolute'));
	const from = document.querySelector('[aria-label="From"]')!;
	const to = document.querySelector('[aria-label="To"]')!;
	expect(from.closest('.line')).toBe(to.closest('.line'));
	expect(from.parentElement!.querySelector('em')!.textContent).toBe('bpm');
	expect(document.body.textContent).not.toContain('optional');
});

test('spec: workout-editor / Step rows (absolute heart rate summary)', () => {
	render([st('interval', 600)]);
	click(document.querySelector('.summary')!);
	click(btn('Heart rate'));
	click(btn('Absolute'));
	change(document.querySelector('[aria-label="From"]')!, '140');
	expect(rows()).toEqual(['Interval · 10 min · 140 bpm']);
});

test('spec: workout-editor / Step targets in the builder (absolute values are bounded)', () => {
	render([st('interval', 600)]);
	click(document.querySelector('.summary')!);
	click(btn('Heart rate'));
	click(btn('Absolute'));
	const from = document.querySelector<HTMLInputElement>('[aria-label="From"]')!;
	expect([from.min, from.max]).toEqual(['30', '250']);
	change(from, '140');
	change(from, '140140');
	expect(rows()).toEqual(['Interval · 10 min · 140 bpm']);
});

test('spec: workout-editor / Step rows (repeat header is separate from its steps)', () => {
	render([rep(5, st('interval', 180))]);
	const rem = document.querySelectorAll('[data-block] [aria-label="Remove"]');
	expect(rem[0].textContent).toBe('×');
	expect(rem[0].closest('.head')).not.toBeNull();
	expect(rem[1].closest('.head')).toBeNull();
	expect(rem[1].closest('.body')).not.toBeNull();
});

// The blocks the builder scrolls to; `afterEach` removes the stub.
function watchScroll() {
	const seen: Element[] = [];
	Element.prototype.scrollIntoView = function (this: Element, o) {
		expect(o).toEqual({ block: 'nearest' });
		seen.push(this);
	};
	return seen;
}
const settled = async () => {
	await Promise.resolve();
	await Promise.resolve();
};

test('Move a step into a repeat', async () => {
	// spec: workout-editor / Workout dialog on a phone / Move a step into a repeat
	const seen = watchScroll();
	render([st('warmup'), rep(3, st('interval'))]);
	click(btn('Move down'));
	await settled();
	expect(seen.at(-1)!.closest('.repeat')).not.toBeNull();
	expect(seen.at(-1)!.textContent).toContain('Warm up');
	click(document.querySelectorAll<HTMLElement>('.summary')[1]);
	await settled();
	expect(seen.at(-1)!.querySelector('.editor')).not.toBeNull();
});

test('the block scrolled to is the moved one, and closing a step scrolls nothing', async () => {
	// spec: workout-editor / Workout dialog on a phone (edges: out of a repeat, a repeat itself)
	const seen = watchScroll();
	render([rep(3, st('interval'), st('rest')), st('cooldown')]);
	click(document.querySelectorAll<HTMLElement>('[aria-label="Move down"]')[2]); // Rest leaves
	await settled();
	expect(seen.at(-1)).toBe(document.querySelectorAll('.builder > .item')[1]);
	expect(seen.at(-1)!.textContent).toContain('Rest');
	click(btn('Move down')); // the repeat's own button
	await settled();
	expect(seen.at(-1)!.querySelector('.repeat')).not.toBeNull();
	click(document.querySelector<HTMLElement>('.summary')!);
	await settled();
	const n = seen.length;
	click(document.querySelector<HTMLElement>('.summary')!);
	await settled();
	expect(seen).toHaveLength(n);
});

test.each([
	[false, 1], // the desktop indent is 26 px: 20 px leaves the repeat
	[true, 0] // the phone indent is narrower: 20 px stays inside
])('a drag 20 px in below a repeat, phone layout %s', (matches, outside) => {
	// spec: workout-editor / Reordering steps (past the edge of a repeat, on a phone)
	layout();
	vi.spyOn(window, 'matchMedia').mockReturnValue({ matches } as MediaQueryList);
	render([rep(2, st('interval'), st('rest')), st('cooldown')]);
	grab(3, 350);
	dragTo(260, 20);
	pointer(window, 'pointerup', 260, 20);
	flushSync();
	expect(box.steps).toHaveLength(1 + outside);
});

test('moving another block leaves the open editor on its step', () => {
	// spec: workout-editor / Reordering steps / Move up by button (edge: a different step is open)
	render([st('warmup'), st('interval'), st('cooldown')]);
	click(document.querySelectorAll<HTMLElement>('.summary')[0]);
	click(document.querySelectorAll<HTMLElement>('.row [aria-label="Move down"]')[1]); // interval
	const openRows = () =>
		[...document.querySelectorAll('.summary[aria-expanded="true"]')].map((e) =>
			e.querySelector('.type')!.textContent.trim()
		);
	expect(openRows()).toEqual(['Warm up']);
	// a neighbour moving over the open step takes its place, not its editor
	click(document.querySelectorAll<HTMLElement>('.row [aria-label="Move up"]')[1]); // cooldown
	expect(openRows()).toEqual(['Warm up']);
});

// warm-up 1 min, repeat(interval 2 min, rest 3 min), cool down 4 min
const mixed = () => [
	st('warmup', 60),
	rep(5, st('interval', 120), st('rest', 180)),
	st('cooldown', 240)
];
const openRow = () =>
	[...document.querySelectorAll('.summary[aria-expanded="true"]')].map((e) => e.textContent.trim());
// blocks in button order: 0 warm-up, 1 repeat header, 2 interval, 3 rest, 4 cool down
test.each([
	['the open step into a repeat from above', 0, 0, 'down'],
	['the open step into a repeat from below', 3, 4, 'up'],
	['the open step out of a repeat upwards', 1, 2, 'up'],
	['the open step out of a repeat downwards', 2, 3, 'down'],
	['another step into its repeat from above', 1, 0, 'down'],
	['another step into its repeat from below', 1, 4, 'up'],
	['another step out of its repeat', 2, 2, 'up'],
	['the repeat that holds it, up', 1, 1, 'up'],
	['the repeat that holds it, down', 2, 1, 'down'],
	['a repeat past it', 3, 1, 'down'],
	['the first block up, which does nothing', 0, 0, 'up']
])('the editor stays on its step when moving %s', (_, open, button, dir) => {
	// spec: workout-editor / Reordering steps / Move up by button (edge: open editor)
	render(mixed());
	click(document.querySelectorAll<HTMLElement>('.summary')[open]);
	const before = openRow();
	const label = dir === 'up' ? 'Move up' : 'Move down';
	click(document.querySelectorAll<HTMLElement>(`[data-block] [aria-label="${label}"]`)[button]);
	expect(openRow()).toEqual(before);
	expect(document.querySelectorAll('.editor')).toHaveLength(1);
});

test.each([
	['a step past the end', 3],
	['a step inside a repeat that is now a plain step', 1]
])('steps replaced by a template while %s was open can still be moved', (_, open) => {
	// spec: workout-editor / Reordering steps / Move up by button (edge: template loaded)
	render(mixed());
	click(document.querySelectorAll<HTMLElement>('.summary')[open]);
	box.steps = [st('warmup', 60), st('cooldown', 240)];
	flushSync();
	click(document.querySelectorAll<HTMLElement>('.row [aria-label="Move down"]')[0]);
	expect(box.steps.map((s) => (s as Step).type)).toEqual(['cooldown', 'warmup']);
});
