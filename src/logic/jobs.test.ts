import { describe, expect, it } from 'vitest';
import { CONFIG, SEASON_JOBS } from '../data/gameConfig';
import { checkMove, stripSecrets } from './game';
import { mascotScore, noGuests } from './guests';
import { bestWalk, mascotReach, newVisits, placedCells, refreshPark } from './park';
import { newGame, park } from './testUtils';
import type { Cell, ParkState } from './types';

/** An Arcade and Teacups on either side of a straight path, for whoever is up. */
function withPark() {
	const g = newGame('jobs', 2);
	const a = g.cur();
	g.tweak((G) => {
		const p = G.players[a];
		const mk = (uid: string, ride: string, row: number, col: number) => ({ uid, ride, cells: placedCells(ride, { row, col, rotation: 0, flipped: false }), built: true, open: false, rating: 0, income: 0 });
		p.paths = [[9, 4], [8, 4], [7, 4], [6, 4]];
		p.rides = [mk('x', 'Arcade', 8, 5), mk('y', 'Teacups', 6, 2)];
		p.line = { ...noGuests(), Family: 5, Charm: 1 };
		p.cash = 0;
		p.arrival = 99;
		p.mascot = undefined;
		refreshPark(p);
		G.town = ['Thrill', 'Water', 'Charm', 'Charm', 'Family'];
	});
	const offer = (...ids: ParkState['seasonJobs']) => g.tweak((G) => (G.seasonJobs = ids));
	/** Let the same player go again. */
	const again = () => g.tweak((G) => ((G.players[a].week = 0), (G.players[a].arrival = 99)));
	return { g, a, offer, again };
}

describe('season jobs', () => {
	it('shows 3 cards with enough in the deck for everyone to take 3', () => {
		for (const n of [2, 3, 4, 5]) {
			const G = newGame('deck', n, true).G();
			expect(new Set(G.seasonJobs).size).toBe(CONFIG.jobsShown);
			expect(G.jobDeck.length).toBeGreaterThanOrEqual(n * CONFIG.jobsPerSeason);
			expect((stripSecrets(G, '0') as ParkState).jobDeck).toEqual([]);
		}
	});
	it('pay out, and a new card comes up in the same place', () => {
		const { g, a, offer } = withPark();
		offer('clean', 'trip', 'paint');
		g.tweak((G) => (G.jobDeck = ['late', 'radio', 'clean', 'paint']));
		g.must(a, 'seasonJob', 'trip', null, null);
		expect([g.p(a).cash, g.p(a).week, g.p(a).jobCards]).toEqual([4, 1, ['trip']]);
		expect(g.G().seasonJobs).toEqual(['clean', 'radio', 'paint']);
		// Clean and paint matched a card face up, so they stay in the deck.
		expect(g.G().jobDeck).toEqual(['late', 'clean', 'paint']);
	});
	it('do what they say', () => {
		const { g, a, offer, again } = withPark();
		offer('clean', 'late', 'paint');
		g.must(a, 'seasonJob', 'clean', null, null);
		expect(g.p(a).cash).toBe(1);
		again();
		g.must(a, 'seasonJob', 'late', 'x', null);
		expect([g.p(a).cash, g.p(a).week]).toEqual([3, 2]);
		again();
		const rating = g.p(a).rating;
		g.must(a, 'seasonJob', 'paint', 'x', null);
		expect(g.p(a).rating).toBe(rating + 2);
		again();
		// Three each season.
		offer('trip', 'paint', 'radio');
		expect(checkMove(g.G(), a, 'seasonJob', ['trip', null, null])).toMatch(/3 jobs/);
		g.tweak((G) => (G.players[a].jobCards = []));
		expect(checkMove(g.G(), a, 'seasonJob', ['paint', 'x', null])).toMatch(/already painted/);
		expect(checkMove(g.G(), a, 'seasonJob', ['late', 'x', null])).toMatch(/not on offer/);
		g.must(a, 'seasonJob', 'radio', 'Thrill', null);
		expect([g.p(a).line.Thrill, g.G().town.length]).toEqual([1, CONFIG.townSize]);
	});
	it('balloons swap guests one for one', () => {
		const { g, a, offer } = withPark();
		offer('balloons');
		for (const bad of [null, {}, { give: ['Family'], take: [] }, { give: ['Water'], take: ['Thrill'] }, { give: ['Family', 'Family', 'Family'], take: ['Thrill', 'Water', 'Charm'] }]) expect(checkMove(g.G(), a, 'seasonJob', ['balloons', bad, null])).not.toBe(true);
		g.must(a, 'seasonJob', 'balloons', { give: ['Family', 'Family'], take: ['Thrill', 'Water'] }, null);
		expect(g.p(a).line).toEqual({ Family: 3, Thrill: 1, Water: 1, Charm: 1 });
		expect([...g.G().town].sort()).toEqual(['Charm', 'Charm', 'Family', 'Family', 'Family']);
	});
	it('start again each season, and stop in winter', () => {
		const { g, a, offer } = withPark();
		offer('trip');
		g.must(a, 'seasonJob', 'trip', null, [7, 4]);
		expect(g.p(a).visited).toEqual(['y']);
		for (const left of [3, 3, 0]) {
			g.finishQuarter();
			g.finishAuction();
			expect([g.p(a).jobCards, g.p(a).visited, g.G().seasonJobs.length]).toEqual([[], [], left]);
		}
		expect(SEASON_JOBS).toHaveLength(6);
	});
});

describe('mascot', () => {
	it('starts on the first path and walks up to 3 squares along it', () => {
		const p = park([[9, 4], [8, 4], [7, 4], [6, 4], [6, 5]], []);
		expect(p.mascot).toEqual([9, 4]);
		expect(mascotReach(p, 3)).toEqual([[9, 4], [8, 4], [7, 4], [6, 4]]);
	});
	it('gets a tip for each open ride once a season', () => {
		const { g, a, offer, again } = withPark();
		offer('radio', 'radio', 'trip');
		expect(checkMove(g.G(), a, 'seasonJob', ['radio', 'Charm', [5, 4]])).toMatch(/walk that far/);
		expect(checkMove(g.G(), a, 'seasonJob', ['radio', 'Charm', 7])).toMatch(/walk that far/);
		g.must(a, 'seasonJob', 'radio', 'Charm', [8, 4]);
		expect([g.p(a).cash, g.p(a).visited, g.p(a).mascot]).toEqual([1, ['x'], [8, 4]]);
		again();
		g.must(a, 'advertise', 'Charm', [9, 4]);
		expect(g.p(a).cash).toBe(1);
		again();
		// New path counts, and so does walking onto it.
		g.must(a, 'layPaths', [[6, 5]] as Cell[], [7, 4]);
		expect(g.p(a).cash).toBe(2);
	});
	it('is sent to the most tips, or else towards the next ones', () => {
		const p = park([[9, 4], [8, 4], [7, 4], [6, 4], [6, 5], [6, 6], [5, 6]], [['Arcade', 4, 7]]);
		const [r, c] = bestWalk(p)!;
		expect([r, c]).toEqual([6, 4]);
		expect(newVisits(p, [5, 6])).toHaveLength(1);
		p.mascot = [6, 4];
		expect(bestWalk(p)).toEqual([5, 6]);
		p.visited = [p.rides[0].uid];
		expect(bestWalk(p)).toEqual([6, 4]);
		expect(bestWalk(park([], []))).toBeUndefined();
	});
	it('goes back to the start if its square is demolished', () => {
		const p = park([[9, 4], [8, 4]], []);
		p.mascot = [8, 4];
		p.paths = [[9, 4]];
		refreshPark(p);
		expect(p.mascot).toEqual([9, 4]);
	});
	it('scores for rides with a guest from its best square', () => {
		const p = park([[9, 4], [8, 4], [7, 4]], [['Arcade', 7, 5], ['Teacups', 7, 2]]);
		const [x, y] = p.rides.map((r) => r.uid);
		expect(mascotScore(p, {})).toBe(0);
		expect(mascotScore(p, { [x]: ['Family'], [y]: [] })).toBe(1);
		expect(mascotScore(p, { [x]: ['Family'], [y]: ['Water'] })).toBe(2);
	});
});
