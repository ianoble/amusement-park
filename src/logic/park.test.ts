import { describe, expect, it } from 'vitest';
import { RIDES, USED_RIDES } from '../data/gameConfig';
import { checkCells, placedCells, refreshPark, shapeCells } from './park';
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
		expect(['Dark Ride', 'Looping Coaster', 'Observation Tower'].every((r) => RIDES[r].quirkInactive)).toBe(true);
	});
});
