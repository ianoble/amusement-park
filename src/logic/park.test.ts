import { describe, expect, it } from 'vitest';
import { RIDES, USED_RIDES } from '../data/gameConfig';
import { checkCells, placedCells, blockWarnings, checkDemolish, emptySquares, fullParkRating, pathsNeeded, refreshPark, shapeCells } from './park';
import type { Cell, PlayerState } from './types';

const col = (c: number, from: number, to: number): Cell[] => Array.from({ length: from - to + 1 }, (_, i) => [from - i, c]);
function park(paths: Cell[], rides: [string, number, number, number?, boolean?][]): PlayerState {
	const p: PlayerState = {
		id: '0', cash: 0, week: 0, arrival: 0, lineOrder: null, paths, held: [], carry: null, rating: 0, income: 0, showsWon: [],
		rides: rides.map(([ride, row, c, rotation = 0, built = true], i) => ({ uid: String(i), ride, cells: placedCells(ride, { row, col: c, rotation, flipped: false }), built, open: false, rating: 0, income: 0 })),
	};
	refreshPark(p);
	return p;
}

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
		expect([p.rides[0].open, p.income, p.rating]).toEqual([false, 0, 0]);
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
	it('left-out quirks do nothing', () => {
		expect(['Dark Ride', 'Looping Coaster'].every((r) => RIDES[r].quirkInactive)).toBe(true);
	});
});

describe('filling the park', () => {
	it('stalls are never Family neighbours, and closed ones still cover squares', () => {
		const p = park(col(4, 9, 2), [['Haunted House', 7, 5], ['Snack Stand', 6, 5], ['Gift Shop', 9, 8]]);
		expect(p.rides[0].rating).toBe(2);
		expect(p.rides[2].open).toBe(false);
		// 100 squares - 6 ride - 3 stall - the 3 path squares touching open pieces.
		expect(emptySquares(p)).toBe(100 - 6 - 3 - 3);
	});
	it('counts paths only beside an open ride, and nothing unfinished', () => {
		expect(emptySquares(park([[9, 4], [9, 3], [9, 2]], []))).toBe(100);
		expect(emptySquares(park([[9, 4], [9, 3], [9, 2]], [['Teacups', 8, 5]]))).toBe(95);
		expect(emptySquares(park([[9, 4]], [['Teacups', 8, 5, 0, false]]))).toBe(100);
	});
	it('scores the best tier reached', () => {
		expect([0, 1, 5, 6, 10, 11].map(fullParkRating)).toEqual([8, 5, 5, 3, 3, 0]);
	});
	it('Observation Tower gains 1 in the back row', () => {
		expect(park(col(4, 9, 0), [['Observation Tower', 0, 5]]).rating).toBe(5);
		expect(park(col(4, 9, 0), [['Observation Tower', 1, 5]]).rating).toBe(4);
	});
});

describe('blocking and demolishing', () => {
	it('paths cut off from the gate count as empty, even beside an open ride', () => {
		const rides: Parameters<typeof park>[1] = [['Teacups', 8, 5]];
		const before = emptySquares(park([[9, 4]], rides));
		// Touches the open Teacups but joins nothing.
		expect(emptySquares(park([[9, 4], [7, 6]], rides))).toBe(before);
		expect(emptySquares(park([[9, 4], [8, 4]], rides))).toBe(before - 1);
	});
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
		expect(blockWarnings(p, { ride: 'Snack Stand', cells: [[3, 9]] })).toEqual(['It seals off 30 empty squares from the gate.']);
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
