// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { onReturn } from './on-return.js';

const state = (s: DocumentVisibilityState) =>
	vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(s);
const both = () => {
	document.dispatchEvent(new Event('visibilitychange'));
	window.dispatchEvent(new Event('focus'));
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

test('one return that fires both events makes one call', () => {
	// spec: athlete-notes / Notes refresh on return (design D12)
	const fn = vi.fn();
	const stop = onReturn(fn);
	for (const returns of [1, 2]) {
		both();
		vi.runAllTimers();
		expect(fn).toHaveBeenCalledTimes(returns);
	}
	stop();
});

test('either event alone is a return', () => {
	// spec: athlete-notes / Notes refresh on return (design D12: a terminal fires only focus)
	const fn = vi.fn();
	const stop = onReturn(fn);
	window.dispatchEvent(new Event('focus'));
	vi.runAllTimers();
	document.dispatchEvent(new Event('visibilitychange'));
	vi.runAllTimers();
	expect(fn).toHaveBeenCalledTimes(2);
	stop();
});

test('no call while the page is hidden', () => {
	// spec: athlete-notes / Notes refresh on return (design D12)
	const fn = vi.fn();
	const stop = onReturn(fn);
	state('hidden');
	both();
	vi.runAllTimers();
	expect(fn).not.toHaveBeenCalled();
	stop();
});

test('no call after unsubscribing', () => {
	// spec: athlete-notes / Notes refresh on return (design D12)
	const fn = vi.fn();
	const stop = onReturn(fn);
	both(); // still pending when unsubscribed
	stop();
	both();
	vi.runAllTimers();
	expect(fn).not.toHaveBeenCalled();
});

test('the two events of a return merge only within 50 ms', () => {
	// spec: athlete-notes / Notes refresh on return (design D12)
	const fn = vi.fn();
	const stop = onReturn(fn);
	document.dispatchEvent(new Event('visibilitychange'));
	vi.advanceTimersByTime(49);
	window.dispatchEvent(new Event('focus'));
	vi.advanceTimersByTime(49);
	expect(fn).not.toHaveBeenCalled(); // the window restarts with the second event
	vi.advanceTimersByTime(1);
	expect(fn).toHaveBeenCalledTimes(1);
	window.dispatchEvent(new Event('focus')); // a later return is its own call
	vi.advanceTimersByTime(50);
	expect(fn).toHaveBeenCalledTimes(2);
	stop();
});
