import { describe, expect, it } from 'vitest';
import { USED_RIDES } from '../data/gameConfig';
import { checkCells, placedCells, blockWarnings, checkDemolish, newCircles, pathsNeeded, previewPark, refreshPark, shapeCells } from './park';
import { park } from './testUtils';
import type { Cell } from './types';

const col = (c: number, from: number, to: number): Cell[] => Array.from({ length: from - to + 1 }, (_, i) => [from - i, c]);
describe('shapes', () => {
	it('rotates and flips', () => {
		expect(shapeCells(['XX', 'X.'], 1, false).sort()).toEqual([[0, 0], [0, 1], [1, 1]]);
		expect(shapeCells(['XX', 'X.'], 0, true).sort()).toEqual([[0, 0], [0, 1], [1, 1]]);
		expect(shapeCells(['XXX'], 1, false).sort()).toEqual([[0, 0], [1, 0], [2, 0]]);
	});
	it('keeps every used ride the same size when turned', () => {
		for (const r of USED_RIDES) for (let i = 0; i < 4; i++) expect(shapeCells(r.shape, i, true)).toHaveLength(r.shape.join('').replaceAll('.', '').length);
	});
});

describe('placement', () => {
	const p = park([[9, 4]], [['Teacups', 8, 5]]);
	it('rejects overlaps, locked rows and the edges', () => {
		expect(checkCells(p, [[9, 4]])).toMatch(/overlaps/);
		expect(checkCells(p, [[8, 6]])).toMatch(/overlaps/);
		expect(checkCells(p, [[1, 0]])).toMatch(/locked/);
		expect(checkCells(p, [[2, 10]])).toMatch(/fit/);
		expect(checkCells(p, [[2, 9]])).toBe(true);
	});
});

describe('opening rides', () => {
	it('needs a path that reaches the gate', () => {
		expect(park([[9, 4]], [['Teacups', 8, 5]]).rides[0].open).toBe(true);
		expect(park([[9, 0]], [['Teacups', 8, 1]]).rides[0].open).toBe(false);
		expect(park(col(4, 9, 7), [['Teacups', 6, 5]]).rides[0].open).toBe(true);
	});
	it('does not connect diagonally', () => {
		expect(park([[9, 4], [8, 5]], [['Teacups', 6, 5]]).rides[0].open).toBe(false);
		expect(park([[9, 4]], [['Teacups', 7, 5]]).rides[0].open).toBe(false);
	});
	it('gives nothing while under construction', () => {
		const p = park([[9, 4]], [['Teacups', 8, 5, 0, false]]);
		expect([p.rides[0].open, p.rides[0].income, p.rating]).toEqual([false, 0, 0]);
	});
	it('Mini Golf needs no path', () => {
		expect(park([], [['Mini Golf', 2, 0]]).rating).toBe(1);
	});
	it('Monorail carries the connection to other rides', () => {
		const p = park([[9, 4]], [['Monorail', 8, 1], ['Teacups', 6, 1]]);
		expect(p.rides.map((r) => r.open)).toEqual([true, true]);
		expect(park([[9, 4]], [['Monorail', 8, 1, 0, false], ['Teacups', 6, 1]]).rides[1].open).toBe(false);
	});
});

describe('beside quirks', () => {
	const paths = col(4, 9, 2);
	it('Haunted House loses 1 once, however many Family rides touch it', () => {
		expect(park(paths, [['Haunted House', 7, 5]]).rating).toBe(2);
		expect(park(paths, [['Haunted House', 6, 5], ['Teacups', 6, 8], ['Arcade', 4, 5]]).rides[0].rating).toBe(1);
	});
	it('Pirate Ship gains 1 beside Water', () => {
		expect(park(paths, [['Pirate Ship', 8, 5], ['Lazy River', 5, 5]]).rides[0].rating).toBe(3);
	});
	it('Carousel gains 1 beside Gardens only', () => {
		expect(park(paths, [['Antique Carousel', 8, 5], ['Gardens', 6, 5]]).rides[0].rating).toBe(6);
		expect(park(paths, [['Antique Carousel', 8, 5], ['Ferris Wheel', 6, 5]]).rides[0].rating).toBe(5);
	});
	it('Observation Tower gains 1 in the back row', () => {
		expect(park(col(4, 9, 0), [['Observation Tower', 0, 5]]).rating).toBe(5);
		expect(park(col(4, 9, 0), [['Observation Tower', 1, 5]]).rating).toBe(4);
	});
});

describe('the land', () => {
	it('keeps landmarks and the last gate square clear', () => {
		const p = park([], []);
		expect(checkCells(p, [[3, 1]])).toMatch(/pond/);
		expect(checkCells(p, [[8, 8]], true)).toMatch(/tree/);
		expect(checkCells(p, [[9, 3], [9, 4], [9, 5], [9, 6]])).toMatch(/gate/);
		expect(checkCells(p, [[9, 3], [9, 4], [9, 5], [9, 6]], true)).toBe(true);
		expect(checkCells(park([], [['Snack Stand', 9, 3]]), [[9, 4], [9, 5], [9, 6]])).toMatch(/gate/);
		expect(checkCells(p, [[9, 3], [9, 4], [9, 5]])).toBe(true);
	});
	it('boosts the right rides once, only while open', () => {
		// Log Flume along the bottom of the pond, reached by a path.
		const path: Cell[] = [...col(5, 9, 5)];
		expect(park(path, [['Log Flume', 5, 0]]).rating).toBe(3 + 1);
		expect(park([], [['Log Flume', 5, 0]]).rating).toBe(0);
		expect(park(path, [['Kiddie Coaster', 5, 1]]).rating).toBe(2);
		expect(park([[9, 3], [9, 2]], [['Teacups', 9, 0]]).rides).toHaveLength(1);
		expect(park(col(3, 9, 7), [['Teacups', 6, 1]]).rating).toBe(1 + 1);
		expect(park(col(6, 9, 3), [['Swing Ride', 3, 7]]).rides[0].rating).toBe(2 + 1);
	});
	it('restrooms add $1 to preview income', () => {
		const p = park(col(6, 9, 4), [['Arcade', 4, 7], ['Arcade', 8, 4]]);
		expect(p.rides.map((r) => r.income)).toEqual([3, 2]);
	});
	it('stalls pay $1 for each open ride beside them, not for stalls or closed rides', () => {
		const p = park(col(4, 9, 6), [['Snack Stand', 8, 5], ['Arcade', 6, 5], ['Teacups', 8, 6], ['Snack Stand', 9, 5]]);
		expect(p.rides.map((r) => r.open)).toEqual([true, true, false, true]);
		expect([p.rides[0].income, p.rides[3].income]).toEqual([1, 0]);
	});
	it('each circle pays once, and its rating counts in previews', () => {
		const p = park(col(5, 9, 0), []);
		expect(newCircles(p, [[0, 4], [0, 3]])).toEqual([{ cell: [0, 4], rating: 2 }]);
		expect(previewPark(p, { ride: 'Snack Stand', cells: [[0, 4]] }).rating).toBe(2);
		expect(previewPark(p, { cells: [[0, 4]] }).rating).toBe(0);
		expect(newCircles({ circles: ['0,4'] }, [[0, 4]])).toEqual([]);
	});
});

describe('blocking and demolishing', () => {
	it('counts the new squares a path needs, around pieces', () => {
		const cost = pathsNeeded(park([[9, 4]], [['Snack Stand', 8, 4]]));
		expect([cost.get('9,4'), cost.get('9,5'), cost.get('8,3'), cost.get('7,4'), cost.get('8,4')]).toEqual([0, 1, 2, 4, undefined]);
	});
	it('warns when a stall makes a closed ride harder to reach', () => {
		// The playtest park: a stray path beside the coaster, a stall about to go on its way out.
		const p = park([[8, 2], [8, 3], [9, 4], [9, 5]], [['Gift Shop', 9, 2]]);
		p.rides.push({ uid: 'k', ride: 'Kiddie Coaster', cells: [6, 7, 8, 9].flatMap((r): [number, number][] => [[r, 0], [r, 1]]), built: true, open: false, rating: 0, income: 0 });
		expect(blockWarnings(p, { ride: 'Snack Stand', cells: [[8, 4]] })).toEqual(['The Kiddie Coaster would then need 4 path squares to reach the gate.']);
		expect(blockWarnings(p, { ride: 'Snack Stand', cells: [[2, 2]] })).toEqual([]);
	});
	it('warns about sealed ground and unreachable pieces, but not stall-sized gaps', () => {
		const wall = (n: number) => Array.from({ length: n }, (_, i): [number, number] => [3, i]);
		const p = park([], []);
		p.rides.push({ uid: 'w', ride: 'Snack Stand', cells: wall(9), built: true, open: false, rating: 0, income: 0 });
		expect(blockWarnings(p, { ride: 'Snack Stand', cells: [[3, 9]] })).toEqual(['It seals off 27 empty squares from the gate.']);
		const corner = park([], [['Snack Stand', 0, 1]]);
		expect(blockWarnings(corner, { ride: 'Snack Stand', cells: [[1, 0]] })).toEqual([]);
	});
	it('demolishes one whole stall or a few paths, never a ride', () => {
		const p = park([[9, 4], [9, 5]], [['Gift Shop', 8, 4], ['Teacups', 7, 7]]);
		expect(checkDemolish(p, [[8, 4], [8, 5]])).toBe(true);
		expect(checkDemolish(p, [[9, 4], [9, 5]])).toBe(true);
		for (const bad of [[[8, 4]], [[8, 4], [9, 4]], [[7, 7]], [[0, 0]]] as [number, number][][]) expect(checkDemolish(p, bad)).not.toBe(true);
	});
});
