import { describe, expect, it } from 'vitest';
import { RIDES, USED_RIDES } from '../data/gameConfig';
import { MAPS, type MapId } from '../data/gameConfig';
import { checkCells, checkPath, checkRide, ferryRuns, startPark, placedCells, blockWarnings, checkDemolish, newCircles, openRides, pathsNeeded, previewPark, refreshPark, shapeCells } from './park';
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
	it('Mini Golf needs no path', () => {
		expect(park([], [['Mini Golf', 5, 6]]).rating).toBe(1 + 1);
	});
	it('Monorail carries the connection to other rides', () => {
		const p = park([[9, 4]], [['Monorail', 8, 1], ['Teacups', 6, 1]]);
		expect(p.rides.map((r) => r.open)).toEqual([true, true]);
	});
});

describe('beside quirks', () => {
	const paths = col(4, 9, 2);
	it('Haunted House loses 1 once, however many Family rides touch it', () => {
		expect(park(paths, [['Haunted House', 7, 5]]).rating).toBe(2);
		expect(park(paths, [['Haunted House', 6, 5], ['Teacups', 6, 8], ['Arcade', 4, 5]]).rides[0].rating).toBe(1);
	});
	it('Pirate Ship gains 1 beside Water', () => {
		expect(park(paths, [['Pirate Ship', 8, 5], ['Wave Pool', 5, 5]]).rides[0].rating).toBe(3);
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

describe('the newer used rides', () => {
	const paths = col(4, 9, 2);
	it('are all different, with one of each in the game', () => {
		expect(new Set(USED_RIDES.map((r) => r.name)).size).toBe(24);
	});
	it('Bumper Boats can cover the pond, and nothing else can', () => {
		const p = park([], []);
		const at = { row: 3, col: 1, rotation: 0, flipped: false };
		expect(checkRide(p, 'Bumper Boats', placedCells('Bumper Boats', at))).toBe(true);
		expect(checkRide(p, 'Gardens', placedCells('Gardens', at))).toMatch(/pond/);
		expect(checkRide(p, 'Bumper Boats', placedCells('Bumper Boats', { ...at, row: 2, col: 6 }))).toMatch(/rocks/);
		// Beside the water it covers, and the pond still helps its neighbours.
		expect(park([[9, 3], [8, 3], [7, 3], [6, 3], [5, 3]], [['Bumper Boats', 3, 1]]).rating).toBe(1 + 1); // And beside the plaza.
	});
	it('boats on the lake leave the ferry running', () => {
		const west: Cell[] = [[9, 3], [8, 3], [7, 3], [7, 2], [6, 2], [6, 1], [5, 1]];
		const p = park(west, [['Bumper Boats', 4, 2], ['Teacups', 2, 1]], 'Lakeside');
		expect([ferryRuns(p), ...p.rides.map((r) => r.open)]).toEqual([true, true, true]);
		expect(pathsNeeded(p).get('4,3')).toBe(0);
	});
	it('Swan Boats like Charm, and the Ghost Train another used ride', () => {
		expect(park(paths, [['Swan Boats', 8, 5], ['Gardens', 6, 5]]).rides[0].rating).toBe(2);
		expect(park(paths, [['Swan Boats', 8, 5], ['Teacups', 6, 5]]).rides[0].rating).toBe(1);
		expect(park(paths, [['Ghost Train', 7, 5], ['Swing Ride', 5, 6]]).rides[0].rating).toBe(2);
		expect(park(paths, [['Ghost Train', 7, 5], ['Teacups', 6, 5]]).rides[0].rating).toBe(1);
		expect(['Old Helter Skelter', 'Helter Skelter'].map((r) => park(paths, [['Ghost Train', 8, 5], [r, 6, 5]]).rides[0].rating)).toEqual([1, 2]);
	});
	it('the Treehouse likes trees', () => {
		expect(park([[9, 4], [9, 5], [9, 6]], [['Treehouse', 8, 7, 3]]).rides[0].rating).toBe(5);
		expect(park(paths, [['Treehouse', 7, 5]]).rides[0].rating).toBe(4);
	});
	it('the Miniature Railway wants something in its middle', () => {
		const ring = (extra: [string, number, number][]) => park(paths, [['Miniature Railway', 7, 5], ...extra]).rides[0].rating;
		expect([ring([]), ring([['Snack Stand', 8, 6]]), ring([['Snack Stand', 6, 5]])]).toEqual([1, 3, 1]);
		// Around the tree at the front right, reached along the front row.
		expect(checkRide(park([], []), 'Miniature Railway', placedCells('Miniature Railway', { row: 7, col: 7, rotation: 0, flipped: false }))).toBe(true);
		const tree = park([[9, 4], [9, 5], [9, 6]], [['Miniature Railway', 7, 7]]).rides[0];
		expect([tree.open, tree.rating]).toEqual([true, 3]);
	});
	it('Sky Buckets carry the path on', () => {
		expect(park([[9, 6]], [['Sky Buckets', 6, 4], ['Teacups', 5, 5]]).rides.map((r) => r.open)).toEqual([true, true]);
		expect(park([[9, 6]], [['Ghost Train', 7, 4], ['Teacups', 5, 5]]).rides.map((r) => r.open)).toEqual([true, false]);
	});
	it('the Stunt Arena counts twice for shows', () => {
		expect(openRides(park(paths, [['Stunt Arena', 6, 5]]), 'Thrill')).toBe(2);
		expect(openRides(park([], [['Stunt Arena', 6, 5]]), 'Thrill')).toBe(0);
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
		// Swan Boats along the bottom of the pond, reached by a path.
		const path: Cell[] = [[9, 3], ...col(2, 9, 6)];
		expect(park(path, [['Swan Boats', 5, 0]]).rating).toBe(1 + 1);
		expect(park([], [['Swan Boats', 5, 0]]).rating).toBe(0);
		expect(park(path, [['Drop Tower', 5, 0]]).rating).toBe(2);
		expect(park([[9, 3], [9, 2]], [['Teacups', 9, 0]]).rides).toHaveLength(1);
		expect(park(col(3, 9, 7), [['Teacups', 6, 1]]).rating).toBe(1 + 1);
		expect(park(col(6, 9, 3), [['Swing Ride', 3, 7]]).rides[0].rating).toBe(2 + 1);
	});
	it('the plaza helps any open ride beside it, but not stalls or scenery', () => {
		const beside = (ride: string, row = 6, c = 5) => park(col(4, 9, 6), [[ride, row, c]]).rides[0].rating - RIDES[ride].rating;
		expect(['Arcade', 'Drop Tower', 'Swan Boats', 'Antique Carousel'].map((r) => beside(r))).toEqual([1, 1, 1, 1]);
		expect(['Snack Stand', 'Statue'].map((r) => beside(r))).toEqual([0, 0]);
		// Meeting at a corner, a row away, or closed.
		expect([beside('Arcade', 7)]).toEqual([0]);
		expect(park([], [['Arcade', 6, 5]]).rating).toBe(0);
		// It isn't water.
		const p = park([], []);
		expect(checkRide(p, 'Bumper Boats', placedCells('Bumper Boats', { row: 4, col: 4, rotation: 0, flipped: false }))).toMatch(/fountain plaza/);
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
		p.rides.push({ uid: 'k', ride: 'Kiddie Coaster', cells: [6, 7, 8, 9].flatMap((r): [number, number][] => [[r, 0], [r, 1]]), open: false, rating: 0, income: 0 });
		expect(blockWarnings(p, { ride: 'Snack Stand', cells: [[8, 4]] })).toEqual(['The Kiddie Coaster would then need 4 path squares to reach the gate.']);
		expect(blockWarnings(p, { ride: 'Snack Stand', cells: [[2, 2]] })).toEqual([]);
	});
	it('warns about sealed ground and unreachable pieces, but not stall-sized gaps', () => {
		const wall = (n: number) => Array.from({ length: n }, (_, i): [number, number] => [3, i]);
		const p = park([], []);
		p.rides.push({ uid: 'w', ride: 'Snack Stand', cells: wall(9), open: false, rating: 0, income: 0 });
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

describe('optional maps', () => {
	const west: [number, number][] = [[9, 3], [8, 3], [7, 3], [7, 2], [6, 2], [6, 1], [5, 1]];
	it('every map has 100 squares of its own: nothing overlaps', () => {
		for (const [id, m] of Object.entries(MAPS)) {
			const cells = [...m.landmarks.flatMap((l) => l.cells), ...m.circles.map((c) => c.cell), ...(m.docks ?? []), ...m.gates.flat()].map(String);
			expect(new Set(cells).size, id).toBe(cells.length);
			expect(pathsNeeded(park([], [], id as MapId)).size, id).toBe(100 - m.landmarks.flatMap((l) => (l.name === 'Lake' ? [] : l.cells)).length);
		}
	});
	it('a dock opens the whole shore, and only a dock does', () => {
		const rides: [string, number, number][] = [['Arcade', 2, 1], ['Wave Pool', 4, 5]];
		const dry = park(west.slice(0, -1), rides, 'Lakeside');
		expect([ferryRuns(dry), ...dry.rides.map((r) => r.open)]).toEqual([false, false, false]);
		const wet = park(west, rides, 'Lakeside');
		expect([ferryRuns(wet), ...wet.rides.map((r) => r.open)]).toEqual([true, true, true]);
		// Wave Pool: 3, and 1 for the lake.
		expect(wet.rides[1].rating).toBe(4);
		// A path on the far shore is joined up too, so a ride beside it opens.
		expect(park([...west, [2, 4], [2, 5]], [['Arcade', 2, 6]], 'Lakeside').rides[0].open).toBe(true);
	});
	it('covering a dock with a ride closes it', () => {
		expect(pathsNeeded(park([], [['Teacups', 4, 0]], 'Lakeside')).get('4,5')).toBe(6);
		expect(ferryRuns(park(west.slice(0, -1), [['Teacups', 4, 0]], 'Lakeside'))).toBe(false);
	});
	it('either gate works, and joining them gains 3 rating once', () => {
		expect(park([[5, 9]], [['Teacups', 5, 7]], 'Two Gates').rides[0].open).toBe(true);
		const street: [number, number][] = [[9, 3], [8, 3], [7, 3], [6, 3], [6, 4], [6, 5], [6, 6], [5, 6], [5, 7], [5, 8]];
		const p = park(street, [], 'Two Gates');
		expect([p.linked, p.rating]).toEqual([undefined, 0]);
		expect(previewPark(p, { cells: [[5, 9]] }).rating).toBe(3);
		// Two separate paths, one at each gate, aren't joined.
		expect(park([[9, 3], [5, 9]], [], 'Two Gates').rating).toBe(0);
		p.paths.push([5, 9]);
		refreshPark(p);
		refreshPark(p);
		expect(p.rating).toBe(3);
		p.paths.pop();
		refreshPark(p);
		p.paths.push([5, 9]);
		refreshPark(p);
		expect(p.rating).toBe(3);
	});
	it('the high ground gains 1 rating for rides completely behind the ridge', () => {
		const path: [number, number][] = [[9, 3], [8, 3], [7, 3], [7, 2], [6, 2], [5, 2], [4, 2]];
		const p = park(path, [['Gardens', 2, 0], ['Snack Stand', 3, 3], ['Drop Tower', 5, 3]], 'Hillside');
		// The Drop Tower only gets the rocks, and a stall gets nothing.
		expect(p.rides.map((r) => [r.open, r.rating])).toEqual([[true, 5], [false, 0], [true, 3]]);
		// In the gap itself isn't behind it.
		expect(park([[5, 2], ...path.slice(0, 5)], [['Observation Tower', 4, 2]], 'Hillside').rides[0].rating).toBe(4);
		// The ridge is one landmark, even across a gap.
		expect(park(path.slice(0, 4), [['Pirate Ship', 5, 1]], 'Hillside').rides[0].rating).toBe(3);
		// Only partly behind it doesn't count: a Monorail through the gap.
		expect(park([[9, 3]], [['Monorail', 2, 2, 1]], 'Hillside').rides[0].rating).toBe(5);
	});
	it('city crowds pay for each building touched, and the fountain is water', () => {
		const p = park([[9, 3], [8, 3], [7, 3], [7, 2], [6, 2], [5, 2]], [['Wave Pool', 2, 2]], 'City Block');
		expect([p.rides[0].open, p.rides[0].income, p.rides[0].rating]).toEqual([true, 4, 4]);
	});
	it('the city fountain helps any open ride beside it, and still takes Bumper Boats', () => {
		const beside = (ride: string) => park(col(4, 9, 6), [[ride, 6, 5]], 'City Block').rides[0].rating - RIDES[ride].rating;
		expect(['Arcade', 'Drop Tower', 'Swan Boats', 'Snack Stand', 'Statue'].map(beside)).toEqual([1, 1, 1, 0, 0]);
		expect(park([], [['Arcade', 6, 5]], 'City Block').rating).toBe(0);
		const boats = placedCells('Bumper Boats', { row: 4, col: 4, rotation: 0, flipped: false });
		expect(checkRide(park([], [], 'City Block'), 'Bumper Boats', boats)).toBe(true);
		expect(park(col(4, 9, 6), [['Bumper Boats', 4, 4]], 'City Block').rides[0].rating).toBe(1);
	});
	it('the old fairground starts with an open ride over a hidden circle', () => {
		const p = park([], [], 'Old Fairground');
		startPark(p);
		expect(p.rides.map((r) => [r.ride, r.open, r.income, r.rating])).toEqual([['Old Helter Skelter', true, 2, 0]]);
		expect(checkPath(p, [[6, 3]])).toBe(true);
		expect(checkCells(p, [[5, 5]])).not.toBe(true);
		// A used ride can replace it, and gains the circle underneath.
		expect(checkRide(p, 'Antique Carousel', [[5, 4], [5, 5], [6, 4], [6, 5]])).toBe(true);
		expect(newCircles(p, [[5, 5]])).toEqual([{ cell: [5, 5], cash: 5 }]);
	});
	it('never covers a whole gate', () => {
		expect(checkCells(park([], [['Snack Stand', 5, 9]], 'Two Gates'), [[6, 9]])).toMatch(/whole gate/);
		expect(checkCells(park([], [['Snack Stand', 5, 9]], 'Two Gates'), [[9, 3]])).toBe(true);
	});
});
