import { ratingOf, VISIONS, type GuestType } from '../data/gameConfig';
import { describe, expect, it } from 'vitest';
import { countGuests, meetsVision, morningScore, noGuests, openSeats, previewDay, suggestSeating, tally } from './guests';
import { park } from './testUtils';
import type { Cell } from './types';

const col = (c: number, from: number, to: number): Cell[] => Array.from({ length: from - to + 1 }, (_, i) => [from - i, c]);

describe('preview day', () => {
	it("matches the rulebook's example", () => {
		// Teacups, Arcade and Ferris Wheel with 2 Family and 1 Thrill guest earn $6 + $2.
		const p = park(col(4, 9, 4), [['Teacups', 8, 2], ['Arcade', 6, 2], ['Ferris Wheel', 8, 5]]);
		p.line = { ...noGuests(), Family: 2, Thrill: 1 };
		expect(p.rides.map((r) => r.income)).toEqual([2, 2, 2]);
		expect(previewDay(p).total).toBe(8);
	});
	it('pays nothing for rides without a guest, but stalls need none', () => {
		const p = park(col(4, 9, 4), [['Arcade', 8, 5], ['Snack Stand', 7, 5]]);
		expect(previewDay(p)).toEqual({ total: 1, rides: [{ ride: 'Snack Stand', guests: [], paid: 1 }] });
	});
	it('gives up a match when opening another ride pays more', () => {
		// Two Family guests: both on the Miniature Railway pays 3 + 2, but one each pays 3 + 1 + 2.
		const p = park(col(5, 9, 5), [['Miniature Railway', 7, 2], ['Ferris Wheel', 5, 2]]);
		p.line = { ...noGuests(), Family: 2 };
		expect(previewDay(p).total).toBe(6);
	});
});

describe('opening morning', () => {
	const p = park(col(4, 9, 4), [['Log Flume', 5, 5], ['Arcade', 8, 5]]);
	const [flume, arcade] = p.rides;
	it("matches the rulebook's example", () => {
		expect(morningScore(p, flume, ['Water', 'Family'], 2)).toEqual({ rating: 4, cash: 1 });
		expect(morningScore(p, flume, ['Water', 'Family'], 3)).toEqual({ rating: 4, cash: 2 });
		expect(morningScore(p, flume, ['Water'], 2)).toEqual({ rating: 2, cash: 0 });
		expect(morningScore(p, arcade, ['Family'], 2)).toEqual({ rating: 2, cash: 0 });
	});
	it('staff score for everyone, and an extra seat must be filled for the usual bonus', () => {
		expect(morningScore({ ...p, crewed: flume.uid }, flume, ['Water', 'Family'], 2).rating).toBe(8);
		const extra = { ...p, extraSeat: flume.uid };
		expect(openSeats(extra)).toBe(4);
		expect(morningScore(extra, flume, ['Water', 'Water'], 2).rating).toBe(4);
		expect(morningScore(extra, flume, ['Water', 'Water', 'Water'], 2).rating).toBe(8);
	});
	it('suggests a seating that never beats the line, and goes for the vision', () => {
		const me = { ...p, line: { ...noGuests(), Family: 3, Water: 1 }, vision: 'Full House' };
		const s = suggestSeating(me, 2);
		expect(countGuests(tally(Object.values(s).flat()))).toBe(3);
		expect(s[flume.uid].filter((t) => t === 'Water')).toHaveLength(1);
		expect(meetsVision(me, 'Full House', s)).toBe(false); // Full, but too few seats.
	});
});

describe('visions', () => {
	const p = park(col(4, 9, 2), [['Drop Tower', 8, 5], ['Miniature Railway', 5, 5], ['Swing Ride', 2, 5], ['Bumper Cars', 7, 1], ['Mini Golf', 5, 0]]);
	const uid = Object.fromEntries(p.rides.map((r) => [r.ride, r.uid]));
	it('count matches, used rides and empty seats', () => {
		expect(meetsVision(p, 'Thrill Capital', { [uid['Drop Tower']]: ['Thrill'], [uid['Swing Ride']]: ['Thrill'], [uid['Miniature Railway']]: ['Thrill'] })).toBe(false);
		expect(meetsVision(p, 'Second Chances', { [uid['Swing Ride']]: ['Water'], [uid['Mini Golf']]: ['Charm'] })).toBe(false);
		expect(meetsVision(p, 'Full House', { [uid['Drop Tower']]: ['Thrill'] })).toBe(false);
		expect(meetsVision(park([], []), 'Full House', {})).toBe(false);
	});
	it('need the numbers in the rulebook', () => {
		const names = ['Steel Coaster', 'Wooden Coaster', 'Bumper Cars', 'Drop Tower', 'Swing Ride', 'Mini Golf', 'Pirate Ship'];
		const big = { ...p, rides: names.map((ride, i) => ({ uid: String(i), ride, cells: [], built: true, open: true, rating: 0, income: 0 })) };
		const fill = (n: number[], t: GuestType) => Object.fromEntries(n.map((k, i) => [String(i), Array<GuestType>(k).fill(t)]));
		expect([meetsVision(big, 'Thrill Capital', fill([3, 1], 'Thrill')), meetsVision(big, 'Thrill Capital', fill([3, 2], 'Thrill'))]).toEqual([false, true]);
		expect([meetsVision(big, 'Second Chances', fill([1, 1, 1, 1, 1], 'Charm')), meetsVision(big, 'Second Chances', fill([0, 1, 1, 0, 1, 1], 'Charm'))]).toEqual([false, true]);
		// The Helter Skelter is a used ride once it is restored.
		const withOld = (ride: string) => ({ ...big, rides: big.rides.map((r) => (r.uid === '0' ? { ...r, ride } : r)) });
		expect(['Old Helter Skelter', 'Helter Skelter'].map((r) => meetsVision(withOld(r), 'Second Chances', fill([1, 1, 1, 0, 1], 'Charm')))).toEqual([false, true]);
		expect([meetsVision(big, 'Full House', fill([3, 3, 2, 1, 1, 1, 0], 'Water')), meetsVision(big, 'Full House', fill([3, 3, 2, 1, 1, 1, 1], 'Water'))]).toEqual([false, true]);
		const small = { ...big, rides: big.rides.slice(0, 3) };
		expect([meetsVision(small, 'Full House', fill([3, 3, 2], 'Water')), meetsVision({ ...small, extraSeat: '0' }, 'Full House', fill([4, 3, 2], 'Water'))]).toEqual([false, true]);
	});
});

describe('visions about the layout', () => {
	const met = (p: ReturnType<typeof park>, name: string) => meetsVision(p, name, {});
	const path = col(4, 9, 2);
	it('Themed Land needs 3 open rides of one color joined up', () => {
		const three = park(path, [['Teacups', 8, 5], ['Teacups', 6, 5], ['Arcade', 4, 5]]);
		expect(met(three, 'Themed Land')).toBe(true);
		expect(met(park(path, [['Teacups', 8, 5], ['Teacups', 6, 5], ['Arcade', 3, 5]]), 'Themed Land')).toBe(false);
		expect(met(park(path, [['Teacups', 8, 5], ['Drop Tower', 6, 5], ['Arcade', 4, 5]]), 'Themed Land')).toBe(false);
		expect(met({ ...three, rides: three.rides.map((r, i) => (i === 1 ? { ...r, open: false } : r)) }, 'Themed Land')).toBe(false);
	});
	it('End to End needs open rides against all four edges', () => {
		const at = (cells: [number, number][]) => ({ ...park([], []), rides: cells.map((c, i) => ({ uid: String(i), ride: 'Arcade', cells: [c], built: true, open: true, rating: 0, income: 0 })) });
		expect([met(at([[0, 0], [9, 9]]), 'End to End'), met(at([[0, 3], [5, 0], [9, 5]]), 'End to End')]).toEqual([true, false]);
	});
	it('Snack Break needs 2 stalls that each touch 2 open rides', () => {
		const rides: [string, number, number][] = [['Arcade', 8, 5], ['Drop Tower', 5, 5], ['Snack Stand', 7, 5], ['Arcade', 2, 5], ['Snack Stand', 4, 5]];
		expect(met(park(path, rides), 'Snack Break')).toBe(true);
		expect(met(park(path, rides.slice(0, 4)), 'Snack Break')).toBe(false);
		expect(met(park(path, [...rides.slice(0, 3), ['Snack Stand', 4, 5]]), 'Snack Break')).toBe(false);
	});
	it('Small Wonders counts printed seats, and Not an Inch counts squares under rides and stalls', () => {
		const many = (n: number, ride: string, size: number) => ({ ...park(path, []), rides: Array.from({ length: n }, (_, i) => ({ uid: String(i), ride, cells: Array(size).fill([0, 0]), built: true, open: true, rating: 0, income: 0 })) });
		expect([met(many(6, 'Arcade', 4), 'Small Wonders'), met(many(7, 'Arcade', 4), 'Small Wonders'), met(many(7, 'Miniature Railway', 4), 'Small Wonders')]).toEqual([false, true, false]);
		expect(met({ ...many(7, 'Arcade', 4), extraSeat: '0' }, 'Small Wonders')).toBe(true);
		expect([met(many(4, 'Arcade', 11), 'Not an Inch to Spare'), met(many(5, 'Snack Stand', 14), 'Not an Inch to Spare')]).toEqual([false, true]);
	});
	it('has 12 different cards that pay 6, 8 or 10', () => {
		expect(new Set(VISIONS.map((v) => v.name)).size).toBe(12);
		expect([1, 2, 3].map((n) => VISIONS.filter((v) => v.difficulty === n).map(ratingOf))).toEqual([[6, 6, 6, 6, 6], [8, 8, 8, 8], [10, 10, 10]]);
	});
});

describe('the Fun House', () => {
	it('scores any color in the morning, but visions still look at colors', () => {
		const p = park(col(4, 9, 2), [['Fun House', 6, 5]]);
		expect(morningScore(p, p.rides[0], ['Water', 'Charm'], 3)).toEqual({ rating: 6, cash: 0 });
		expect(meetsVision(p, 'Something for Everyone', { [p.rides[0].uid]: ['Water', 'Charm'] })).toBe(false);
	});
});
