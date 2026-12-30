import { describe, expect, it } from 'vitest';
import { CONFIG, SEASON_JOBS } from '../data/gameConfig';
import { checkMove, stripSecrets } from './game';
import { noGuests } from './guests';
import { placedCells, refreshPark } from './park';
import { newGame } from './testUtils';
import type { ParkState } from './types';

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
		g.must(a, 'seasonJob', 'trip', null);
		expect([g.p(a).cash, g.p(a).week, g.p(a).jobCards]).toEqual([5, 1, ['trip']]);
		expect(g.G().seasonJobs).toEqual(['clean', 'radio', 'paint']);
		// Clean and paint matched a card face up, so they stay in the deck.
		expect(g.G().jobDeck).toEqual(['late', 'clean', 'paint']);
	});
	it('do what they say', () => {
		const { g, a, offer, again } = withPark();
		offer('clean', 'late', 'paint');
		g.must(a, 'seasonJob', 'clean', null);
		expect(g.p(a).cash).toBe(2);
		again();
		g.must(a, 'seasonJob', 'late', 'x');
		expect([g.p(a).cash, g.p(a).week]).toEqual([5, 2]);
		again();
		const rating = g.p(a).rating;
		g.must(a, 'seasonJob', 'paint', 'x');
		expect([g.p(a).rating, g.p(a).cash]).toEqual([rating + 2, 6]);
		again();
		// Three each season.
		offer('trip', 'paint', 'radio');
		expect(checkMove(g.G(), a, 'seasonJob', ['trip', null])).toMatch(/3 jobs/);
		g.tweak((G) => (G.players[a].jobCards = []));
		expect(checkMove(g.G(), a, 'seasonJob', ['paint', 'x'])).toMatch(/already painted/);
		expect(checkMove(g.G(), a, 'seasonJob', ['late', 'x'])).toMatch(/not on offer/);
		g.must(a, 'seasonJob', 'radio', 'Thrill');
		expect([g.p(a).line.Thrill, g.G().town.length]).toEqual([1, CONFIG.townSize]);
		// Every job pays, whatever else it does.
		expect(g.p(a).cash).toBe(7);
	});
	it('balloons swap guests one for one', () => {
		const { g, a, offer } = withPark();
		offer('balloons');
		for (const bad of [null, {}, { give: ['Family'], take: [] }, { give: ['Water'], take: ['Thrill'] }, { give: ['Family', 'Family', 'Family'], take: ['Thrill', 'Water', 'Charm'] }]) expect(checkMove(g.G(), a, 'seasonJob', ['balloons', bad])).not.toBe(true);
		g.must(a, 'seasonJob', 'balloons', { give: ['Family', 'Family'], take: ['Thrill', 'Water'] });
		expect(g.p(a).line).toEqual({ Family: 3, Thrill: 1, Water: 1, Charm: 1 });
		expect(g.p(a).cash).toBe(1);
		expect([...g.G().town].sort()).toEqual(['Charm', 'Charm', 'Family', 'Family', 'Family']);
	});
	it('start again each season, and stop in winter', () => {
		const { g, a, offer } = withPark();
		offer('trip');
		g.must(a, 'seasonJob', 'trip', null);
		for (const left of [3, 3, 0]) {
			g.finishQuarter();
			g.finishAuction();
			expect([g.p(a).jobCards, g.G().seasonJobs.length]).toEqual([[], left]);
		}
		expect(SEASON_JOBS).toHaveLength(6);
	});
});
