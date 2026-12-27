import { afterEach, expect, test } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import ActivityMeta from './ActivityMeta.svelte';

let m: object | undefined;
afterEach(() => {
	if (m) void unmount(m);
	document.body.innerHTML = '';
});

// spec: planner / Activity tiles in the week (the list and Last activity keep load on line one)
test.each([
	[
		'default',
		{ load: 64, rpe: 7 },
		[
			['62', '64'],
			['7', '10']
		]
	],
	['load below, no feedback', { load: 64, loadBelow: true }, [['62'], ['64']]],
	['load below, no load', { rpe: 7, loadBelow: true }, [['62'], ['7', '10']]],
	['load below, nothing for line two', { loadBelow: true }, [['62']]]
])('lines: %s', (_, props, expected) => {
	m = mount(ActivityMeta, {
		target: document.body,
		props: { time: 3720, minutes: true, ...props }
	});
	flushSync();
	const lines = [...document.querySelectorAll('.meta')].map((l) =>
		[...l.querySelectorAll('.num')].map((n) => n.textContent)
	);
	expect(lines).toEqual(expected);
});
