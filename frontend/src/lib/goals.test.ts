import { expect, test } from 'vitest';
import { autoName, deadlineText, parseTarget, timeLeft, valueText } from './goals.js';

test('a pace goal reads in min:s per km or per 100 m', () => {
	// spec: goals / Goals card / Pace goal
	expect(valueText('threshold_pace', 'run', null, 4.35)).toBe('– / 3:50 /km');
	expect(valueText('threshold_pace', 'swim', 1.2, 1.25)).toBe('1:23 / 1:20 /100m');
});

test('the other types show current and target with their unit', () => {
	// spec: goals / Goals card / Goal with progress
	expect(valueText('ftp', null, 264.6, 280)).toBe('265 / 280 W');
	expect(valueText('fitness', null, 48.6, 60)).toBe('49 / 60 CTL');
	expect(valueText('weekly_time', null, 18000, 27000)).toBe('5 / 7.5 h');
	expect(valueText('other', null, null, null)).toBe('');
});

test('a pace is entered as m:ss and weekly time in hours', () => {
	// spec: goals / Goal dialog / Enter a pace
	expect(parseTarget('threshold_pace', 'run', '3:50')).toBeCloseTo(1000 / 230, 6);
	expect(parseTarget('threshold_pace', 'swim', '1:40')).toBe(1);
	expect(parseTarget('weekly_time', null, '7.5')).toBe(27000);
	expect(parseTarget('ftp', null, '280')).toBe(280);
});

test('an invalid pace or number is refused', () => {
	// spec: goals / Goal dialog / Invalid pace
	for (const bad of ['abc', '3:75', '0:00', ''])
		expect(parseTarget('threshold_pace', 'run', bad)).toBeNull();
	for (const bad of ['', '0', '-3', 'abc']) expect(parseTarget('ftp', null, bad)).toBeNull();
});

test('time left is in weeks, under two weeks in days, then today or overdue', () => {
	// spec: goals / Goals card / Goal with progress, Deadline passed
	const today = '2026-12-29';
	expect(timeLeft('2027-03-23', today)).toBe('12 weeks left');
	expect(timeLeft('2027-01-12', today)).toBe('2 weeks left');
	expect(timeLeft('2027-01-11', today)).toBe('13 days left');
	expect(timeLeft('2026-12-30', today)).toBe('1 day left');
	expect(timeLeft('2026-12-29', today)).toBe('today');
	expect(timeLeft('2026-12-28', today)).toBe('Overdue');
});

test('the deadline names its year only when it is not this one', () => {
	// spec: goals / Goals card (deadline, design D9)
	expect(deadlineText('2027-06-01', '2026-12-29')).toBe('1 Jun 2027');
	expect(deadlineText('2027-05-15', '2027-01-02')).toBe('15 May');
});

test('the name is built from type and target', () => {
	// spec: goals / Goal dialog / Add an FTP goal (design D10: prefilled name)
	expect(autoName('ftp', null, '280')).toBe('FTP 280');
	expect(autoName('threshold_pace', 'run', '3:50')).toBe('Run pace 3:50');
	expect(autoName('weekly_time', null, '8')).toBe('8 h a week');
	expect(autoName('fitness', null, '')).toBe('');
	expect(autoName('other', null, '')).toBe('');
});

test('a shown pace reads back as the same pace, run and swim', () => {
	// spec: goals / Goal dialog / Enter a pace (no drift from rounding)
	for (const family of ['run', 'swim'] as const)
		for (let secs = 1; secs <= 900; secs++) {
			const pace = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
			const speed = parseTarget('threshold_pace', family, ` ${pace} `)!;
			expect(valueText('threshold_pace', family, null, speed)).toContain(`/ ${pace} /`);
		}
});

test('a finish time is entered and shown as h:mm:ss', () => {
	// spec: goals / Goal dialog / Enter a finish time
	expect(parseTarget('race', null, '1:45:00')).toBe(6300);
	expect(parseTarget('race', null, ' 12:05:09 ')).toBe(43509);
	expect(valueText('race', null, null, 6300)).toBe('1:45:00');
	expect(valueText('race', null, null, null)).toBe('');
	expect(autoName('race', null, '1:45:00')).toBe('Race 1:45:00');
	// under an hour keeps the hours part, so what is shown can be entered again
	expect(valueText('race', null, null, parseTarget('race', null, '0:19:59'))).toBe('0:19:59');
});

test('a time that is not h:mm:ss is refused', () => {
	// spec: goals / Goal dialog / Invalid finish time
	for (const bad of ['1:45', '105', '1:75:00', '1:45:60', '0:00:00', '100:00:00', ''])
		expect(parseTarget('race', null, bad)).toBeNull();
});
