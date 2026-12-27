import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import { prepareGame } from '@engine/prepare';
import { actors, gameDef, ranking, stripSecrets } from './game';
import { placedCells } from './park';
import { newGame } from './testUtils';
import { HIDDEN, type ParkState } from './types';

const at = (row: number, col: number, rotation = 0) => ({ row, col, rotation, flipped: false });

describe('setup', () => {
	it('matches the 2-player brief', () => {
		const { G } = newGame();
		expect(Object.values(G().players).map((p) => p.cash)).toEqual([12, 12]);
		expect(G().lots).toHaveLength(4);
		expect(G().lots.filter((l) => l.hot)).toHaveLength(1);
		expect(G().usedDeck).toHaveLength(8);
		expect(G().shows).toHaveLength(3);
		expect(G().supply['Steel Coaster']).toBe(2);
		expect(G().supply['Arcade']).toBe(3);
	});
});

describe('calendar', () => {
	it('the player furthest back acts, several times in a row', () => {
		const g = newGame();
		const a = g.cur();
		const b = g.other(a);
		expect(g.act(b, 'runPark')).toBe(false);
		expect(g.act(a, 'build', 'Teacups', at(8, 5))).toBe(true);
		expect(g.p(a).week).toBe(2);
		expect(g.p(a).cash).toBe(8);
		expect(g.state().ctx.currentPlayer).toBe(b);
		expect(g.act(b, 'runPark')).toBe(true);
		expect(g.state().ctx.currentPlayer).toBe(b);
		// Tied at week 2: b arrived most recently, so b goes again.
		expect(g.act(b, 'runPark')).toBe(true);
		expect(g.cur()).toBe(b);
		expect(g.act(b, 'runPark')).toBe(true);
		expect(g.cur()).toBe(a);
	});
	it('limits supply, cash and path squares', () => {
		const g = newGame();
		const a = g.cur();
		expect(g.act(a, 'layPaths', [[9, 3], [9, 4], [9, 5], [9, 6], [8, 4]])).toBe(false);
		expect(g.act(a, 'layPaths', [[9, 3], [9, 3]])).toBe(false);
		expect(g.act(a, 'layPaths', [])).toBe(false);
		g.tweak((G) => (G.players[a].cash = 3));
		expect(g.act(a, 'build', 'Teacups', at(8, 5))).toBe(false);
		g.tweak((G) => (G.supply.Gardens = 0));
		expect(g.act(a, 'build', 'Gardens', at(8, 5))).toBe(false);
		expect(g.act(a, 'build', 'Monorail', at(8, 0))).toBe(false);
		expect(g.act(a, 'build', 'constructor', at(8, 0))).toBe(false);
	});
});

describe('new actions', () => {
	it('runs the park for several weeks, but not past the quarter line', () => {
		const g = newGame();
		const a = g.cur();
		for (const bad of [0, -1, 1.5, 13, '2']) expect(g.act(a, 'runPark', bad)).toBe(false);
		g.must(a, 'runPark', 5);
		expect([g.p(a).week, g.p(a).cash]).toEqual([5, 22]);
		g.must(g.cur(), 'runPark', 12);
		expect(g.act(a, 'runPark', 8)).toBe(false);
		g.must(a, 'runPark', 7);
		expect(g.G().stage).toBe('auction');
	});
	it('unlocks back rows one at a time, front one first', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => (G.players[a].cash = 13));
		g.must(a, 'unlockRow');
		expect([g.p(a).week, g.p(a).cash, g.p(a).lockedRows]).toEqual([1, 7, 1]);
		g.must(g.cur(), 'runPark', 3);
		expect(g.act(a, 'layPaths', [[0, 0]])).toBe(false);
		g.must(a, 'layPaths', [[1, 0]]);
		g.must(a, 'unlockRow');
		g.tweak((G) => (G.players[a].cash = 50));
		g.must(g.cur(), 'runPark', 1);
		if (g.cur() !== a) g.must(g.cur(), 'runPark', 1);
		expect(g.act(a, 'unlockRow')).toBe(false);
	});
	it('demolishing takes a week, refunds nothing and can close things', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => (G.players[g.other(a)].week = 11));
		expect(g.act(a, 'demolish', [[9, 4]])).toBe(false);
		g.must(a, 'layPaths', [[9, 4]]);
		g.must(a, 'build', 'Snack Stand', at(8, 4));
		expect(g.p(a).income).toBe(1);
		g.must(a, 'demolish', [[9, 4]]);
		expect([g.p(a).paths.length, g.p(a).income, g.p(a).week, g.p(a).cash]).toEqual([0, 0, 3, 10]);
		g.must(a, 'demolish', [[8, 4]]);
		expect([g.p(a).rides.length, g.p(a).week, g.p(a).cash]).toEqual([0, 4, 10]);
	});
	it('stalls never run out', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => (G.players[g.other(a)].week = 11));
		for (let i = 0; i < 5; i++) g.must(a, 'build', 'Snack Stand', at(2, i));
		expect(g.p(a).cash).toBe(2);
		expect(g.G().supply['Snack Stand']).toBeUndefined();
	});
	it('adds the full park bonus at the end', () => {
		const g = newGame();
		g.tweak((G) => {
			G.quarter = 4;
			const p = G.players['0'];
			p.lockedRows = 0;
			p.rides = Array.from({ length: 10 }, (_, r) => ({ uid: `x${r}`, ride: 'Snack Stand', cells: Array.from({ length: r ? 10 : 7 }, (_, c): [number, number] => [r, c]), built: true, open: false, rating: 0, income: 0 }));
			for (const o of Object.values(G.players)) o.week = 47;
		});
		g.finishQuarter();
		expect(g.G().stage).toBe('over');
		expect([g.p('0').fullPark, g.p('0').rating, g.p('1').rating]).toEqual([5, 5, 0]);
	});
});

describe('quarter line', () => {
	it('collects income, holds the auction, then reveals new lots', () => {
		const g = newGame();
		const a = g.cur();
		g.act(a, 'layPaths', [[9, 4]]);
		g.tweak((G) => (G.players[a].week = 0));
		g.act(a, 'build', 'Teacups', at(8, 5));
		expect([g.p(a).income, g.p(a).rating]).toEqual([2, 1]);
		const first = g.G().lots.map((l) => l.ride);
		while (g.G().stage === 'play') {
			const s = g.cur();
			const before = g.p(s).cash!;
			g.act(s, 'runPark');
			if (g.G().stage === 'play') expect(g.p(s).cash).toBe(before + 2);
		}
		expect(g.p(a).week).toBe(12);
		expect(g.G().stage).toBe('auction');
		expect(g.G().log.some((l) => l.seat === a && l.text === 'collected $2 income')).toBe(true);
		g.finishAuction();
		expect(g.G().stage).toBe('play');
		expect(g.G().quarter).toBe(2);
		expect(g.G().lots.some((l) => first.includes(l.ride))).toBe(false);
	});
	it('carries a build over the line, opening it early next quarter', () => {
		const g = newGame();
		const a = g.cur();
		g.act(a, 'layPaths', [[9, 4]]);
		g.tweak((G) => (G.players[a].week = 10));
		while (g.cur() !== a) g.must(g.cur(), 'runPark');
		expect(g.act(a, 'build', 'Steel Coaster', at(6, 5))).toBe(true);
		expect(g.p(a).carry?.weeks).toBe(4);
		expect([g.p(a).income, g.p(a).week]).toEqual([0, 12]);
		g.finishQuarter();
		expect(g.G().log.some((l) => l.seat === a && l.text === 'collected $0 income')).toBe(true);
		g.finishAuction();
		expect(g.p(a).week).toBe(16);
		expect(g.p(a).carry).toBeNull();
		expect(g.p(a).income).toBe(5);
		expect(g.cur()).toBe(g.other(a));
	});
	it('a build that ends exactly on the line pays out', () => {
		const g = newGame();
		const a = g.cur();
		g.act(a, 'layPaths', [[9, 4]]);
		g.tweak((G) => (G.players[a].week = 10));
		while (g.cur() !== a) g.must(g.cur(), 'runPark');
		g.act(a, 'build', 'Teacups', at(8, 5));
		expect([g.p(a).carry, g.p(a).income]).toEqual([null, 2]);
	});
	it('the last player to the line starts the next quarter', () => {
		const g = newGame();
		g.finishQuarter();
		const last = Object.values(g.G().players).find((p) => p.lineOrder === 2)!.id;
		g.finishAuction();
		expect(g.cur()).toBe(last);
	});
});

/** At the first auction, with chosen cash, lots and Dealer cards. `early` reached the line first. */
function auctionGame(opts: { dealer?: number[]; cash?: [number, number]; hot?: boolean } = {}) {
	const g = newGame();
	g.finishQuarter();
	const early = Object.values(g.G().players).find((p) => p.lineOrder === 1)!.id;
	const late = g.other(early);
	g.tweak((G) => {
		G.lots = ['Bumper Cars', 'Swing Ride', 'Wave Pool', 'Wooden Coaster'].map((ride, i) => ({ ride, hot: i === 0 && !!opts.hot, status: 'open' }));
		G.dealerDeck = [...(opts.dealer ?? [0, 0, 1, 2, 3, 5])];
		[G.players[early].cash, G.players[late].cash] = opts.cash ?? [20, 20];
	});
	return { ...g, early, late };
}

describe('auction', () => {
	it('tied ratings: whoever reached the line last nominates, then players alternate', () => {
		const g = auctionGame();
		expect(actors(g.G())).toEqual([g.late]);
		expect(g.act(g.late, 'nominate', 0)).toBe(true);
		expect(actors(g.G()).sort()).toEqual(['0', '1']);
		expect(g.act(g.late, 'bid', 0)).toBe(false);
		expect(g.act(g.late, 'bid', 1)).toBe(false);
		expect(g.act(g.late, 'bid', 21)).toBe(false);
		expect(g.act(g.late, 'bid', 2)).toBe(true);
		expect(g.act(g.late, 'bid', 3)).toBe(false);
		expect(g.act(g.early, 'bid', 0)).toBe(true);
		// Dealer bid 2 + 0: the player wins the tie.
		expect(g.p(g.late).held).toEqual(['Bumper Cars']);
		expect([g.p(g.late).cash, g.p(g.early).cash]).toEqual([18, 20]);
		expect(actors(g.G())).toEqual([g.early]);
		expect(g.act(g.early, 'nominate', 0)).toBe(false);
	});
	it('the lowest rating nominates first', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => (G.players[a].rating = 5));
		g.finishQuarter();
		expect(actors(g.G())).toEqual([g.other(a)]);
	});
	it('player ties go to whoever reached the line first; losers keep their cash', () => {
		const g = auctionGame();
		g.act(g.late, 'nominate', 0);
		g.act(g.early, 'bid', 6);
		g.act(g.late, 'bid', 6);
		expect(g.p(g.early).held).toEqual(['Bumper Cars']);
		expect([g.p(g.early).cash, g.p(g.late).cash]).toEqual([14, 20]);
	});
	it('the Dealer outbids, and flips two cards for the hot lot', () => {
		const g = auctionGame({ dealer: [1, 5, 0, 0, 2, 3], hot: true });
		g.act(g.late, 'nominate', 0);
		g.act(g.late, 'bid', 6);
		g.act(g.early, 'bid', 0);
		const r = g.G().auctionResults[0];
		expect(r.dealerCards).toEqual([1, 5]);
		expect([r.dealerBid, r.winner]).toEqual([7, null]);
		expect(g.G().lots[0].status).toBe('dealer');
		expect(g.p(g.late).cash).toBe(20);
		expect(g.G().dealerDeck).toEqual([0, 0, 2, 3]);
	});
	it('passes the nomination, or scraps the lots, when nobody can afford them', () => {
		const g = auctionGame({ cash: [2, 2] });
		g.act(g.late, 'nominate', 0);
		g.act(g.late, 'bid', 2);
		g.act(g.early, 'bid', 0);
		// late is broke, early can still afford Swing Ride and nominates; then early is broke too.
		g.act(g.early, 'nominate', 1);
		g.act(g.early, 'bid', 2);
		g.act(g.late, 'bid', 0);
		expect(g.G().stage).toBe('play');
		expect(g.G().record.find((r) => r.type === 'scrapped')!.data.rides).toEqual(['Wave Pool', 'Wooden Coaster']);
	});
	it('won rides are installed as an action that costs their install weeks', () => {
		const g = auctionGame();
		g.act(g.late, 'nominate', 2);
		g.act(g.late, 'bid', 4);
		g.act(g.early, 'bid', 0);
		g.finishAuction();
		expect(g.p(g.late).held).toContain('Wave Pool');
		expect(g.p(g.late).week).toBe(12);
		expect(g.cur()).toBe(g.late);
		g.act(g.late, 'install', 'Wooden Coaster!', at(4, 0));
		expect(g.act(g.late, 'install', 'Wave Pool', at(4, 0))).toBe(true);
		expect(g.p(g.late).week).toBe(15);
		expect(g.p(g.late).held).not.toContain('Wave Pool');
		expect(g.act(g.late, 'install', 'Wave Pool', at(4, 5))).toBe(false);
	});
});

function openingGame() {
	const g = newGame();
	for (let q = 0; q < 3; q++) {
		g.finishQuarter();
		g.finishAuction();
	}
	g.tweak((G) => {
		G.shows = ['Fireworks', 'Splash Party', 'Stunt Show'];
		const mk = (uid: string, ride: string, row: number, col: number) => ({ uid, ride, cells: placedCells(ride, at(row, col)), built: true, open: false, rating: 0, income: 0 });
		for (const p of Object.values(G.players)) {
			p.paths = [9, 8, 7, 6, 5, 4].map((r) => [r, 4]);
			p.rides = [mk('a', 'Gardens', 8, 5), mk('b', 'Ferris Wheel', 6, 5), mk('c', 'Log Flume', 4, 5)];
		}
	});
	return g;
}

describe('Grand Opening', () => {
	it('splits cash, awards 3 rating a show, and spends everything bid', () => {
		const g = openingGame();
		// Open the tweaked rides.
		const s = g.cur();
		g.must(s, 'layPaths', [[3, 4]]);
		while (g.G().stage === 'play') g.p(g.cur()).paths.length < 7 ? g.must(g.cur(), 'layPaths', [[3, 4]]) : g.must(g.cur(), 'runPark');
		expect(g.G().stage).toBe('opening');
		expect(g.G().auction).toBeNull();
		const early = Object.values(g.G().players).find((p) => p.lineOrder === 1)!.id;
		const late = g.other(early);
		g.tweak((G) => (G.players[early].cash = G.players[late].cash = 10));
		const rating = g.p(early).rating;
		expect(g.act(early, 'commitShows', { 'Stunt Show': 1 })).toBe(false);
		expect(g.act(early, 'commitShows', { Fireworks: 6, 'Splash Party': 5 })).toBe(false);
		expect(g.act(early, 'commitShows', { Fireworks: 5, 'Splash Party': 1 })).toBe(true);
		expect(g.act(late, 'commitShows', { Fireworks: 5, 'Splash Party': 2 })).toBe(true);
		expect(g.p(early).showsWon).toEqual(['Fireworks']);
		expect(g.p(late).showsWon).toEqual(['Splash Party']);
		expect([g.p(early).rating, g.p(late).rating]).toEqual([rating + 3, rating + 3]);
		expect([g.p(early).cash, g.p(late).cash]).toEqual([4, 3]);
		expect(g.G().showResults[2].winner).toBeNull();
		// Same rating and shows: first to the line wins.
		expect(g.state().ctx.gameover).toEqual({ winner: early, ranking: [early, late] });
	});
	it('ends at once when nobody qualifies, and an unfinished build scores nothing', () => {
		const g = newGame();
		for (let q = 0; q < 3; q++) {
			g.finishQuarter();
			g.finishAuction();
		}
		const a = g.cur();
		g.act(a, 'layPaths', [[9, 4]]);
		while (g.p(a).week < 45 || g.cur() !== a) g.must(g.cur(), 'runPark');
		expect(g.act(a, 'build', 'Steel Coaster', at(6, 5))).toBe(true);
		g.finishQuarter();
		expect(g.G().stage).toBe('over');
		expect(g.p(a).rating).toBe(0);
		expect(g.p(a).rides[0].built).toBe(false);
		expect(g.state().ctx.gameover).toBeTruthy();
	});
	it('breaks rating ties by shows won', () => {
		const g = newGame();
		g.tweak((G) => {
			G.players['0'].rating = G.players['1'].rating = 9;
			G.players['1'].showsWon = ['Fireworks'];
		});
		expect(ranking(g.G())).toEqual(['1', '0']);
	});
});

describe('secrets over the network path', () => {
	it('never sends hidden cash, decks or bids, and accepts simultaneous bids', () => {
		const multiplayer = Local();
		const game = { ...prepareGame(gameDef), seed: 'net' };
		const clients = ['0', '1'].map((playerID) => Client({ game, numPlayers: 2, multiplayer, playerID } as unknown as Parameters<typeof Client>[0]));
		clients.forEach((c) => c.start());
		const G = (s: string) => clients[Number(s)].getState()!.G as unknown as ParkState;
		const send = (s: string, m: string, ...a: unknown[]) => (clients[Number(s)].moves[m] as (...x: unknown[]) => void)(...a);
		const view = G('0');
		expect(view.players['0'].cash).toBe(12);
		expect(view.players['1'].cash).toBeNull();
		expect(view.usedDeck).toEqual([]);
		expect(view.record).toEqual([]);

		while (G('0').stage === 'play') send(actors(G('0'))[0], 'runPark');
		expect(G('0').dealerDeck).toEqual([]);
		const nom = actors(G('0'))[0];
		const opp = nom === '0' ? '1' : '0';
		send(nom, 'nominate', 0);
		send(nom, 'bid', 35);
		expect(G(opp).auction!.bids[nom]).toBe(HIDDEN);
		expect(G(nom).auction!.bids[nom]).toBe(35);
		expect(clients[Number(opp)].getState()!.ctx.activePlayers).toEqual({ [opp]: 'auction' });
		const seen = JSON.stringify([clients[Number(opp)].getState(), clients[Number(opp)].log]);
		expect(seen).not.toMatch(/\[35\]|:35\b/);
		send(opp, 'bid', 0);
		expect(G(opp).auctionResults[0].bids[nom]).toBe(35);
		clients.forEach((c) => c.stop());
	});
	it('hides Grand Opening splits', () => {
		const { G } = newGame();
		const s = { ...G(), stage: 'opening', showBids: { '1': { Fireworks: 7 } } } as ParkState;
		expect((stripSecrets(s, '0') as ParkState).showBids).toEqual({ '1': {} });
		expect((stripSecrets(s, null) as ParkState).players['0'].cash).toBeNull();
	});
});
