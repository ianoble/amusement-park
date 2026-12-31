import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import { prepareGame } from '@engine/prepare';
import { actors, checkMove, gameDef, ranking, stripSecrets, winners } from './game';
import { countGuests, noGuests, previewDay } from './guests';
import { placedCells, refreshPark } from './park';
import { newGame, park } from './testUtils';
import { HIDDEN, type ParkState } from './types';

const at = (row: number, col: number, rotation = 0) => ({ row, col, rotation, flipped: false });
const mk = (uid: string, ride: string, row: number, col: number, rotation = 0) => ({ uid, ride, cells: placedCells(ride, at(row, col, rotation)), built: true, open: false, rating: 0, income: 0 });

describe('setup', () => {
	it('matches the rulebook for 2 players', () => {
		const G = newGame('s', 2, true).G();
		expect(Object.values(G.players).map((p) => [p.cash, countGuests(p.line), p.visionsDealt.length])).toEqual([[12, 3, 2], [12, 3, 2]]);
		expect([G.lots.length, G.usedDeck.length, G.shows.length, G.town.length, G.bag.length]).toEqual([4, 20, 3, 5, 40 - 5 - 6]);
		expect([G.supply['Steel Coaster'], G.supply.Arcade, G.dealer]).toEqual([2, 3, true]);
		expect(G.lots.filter((l) => l.hot)).toHaveLength(1);
	});
	it('matches the rulebook for 3 players', () => {
		const G = newGame('s', 3, true).G();
		expect([G.lots.length, G.usedDeck.length, G.bag.length, G.supply.Arcade, G.dealer]).toEqual([6, 18, 60 - 5 - 9, 4, false]);
		expect(G.lots.some((l) => l.hot)).toBe(false);
		// Clockwise stack with the first player on top.
		const f = Number(G.firstPlayer);
		expect([0, 1, 2].map((n) => G.players[(f + n) % 3].arrival)).toEqual([3, 2, 1]);
	});
	it('matches the rulebook for 4 and 5 players', () => {
		for (const [n, lots, bag] of [[4, 7, 70], [5, 8, 80]]) {
			const G = newGame('s', n, true).G();
			expect([G.lots.length, G.usedDeck.length, G.bag.length, G.supply.Arcade, G.dealer]).toEqual([lots, 24 - lots, bag - 5 - 3 * n, 5, false]);
			// Every vision is a single card, so nobody shares one.
			expect(new Set(Object.values(G.players).flatMap((p) => p.visionsDealt)).size).toBe(2 * n);
		}
	});
	it('starts once everyone keeps one of their visions', () => {
		const g = newGame('v', 2, true);
		expect(actors(g.G())).toEqual(['0', '1']);
		const [a, b] = ['0', '1'].map((s) => g.p(s).visionsDealt);
		expect(g.act('0', 'keepVision', b[0])).toBe(false);
		g.must('1', 'keepVision', b[1]);
		expect(g.act('1', 'keepVision', b[0])).toBe(false);
		g.must('0', 'keepVision', a[0]);
		expect([g.G().stage, g.p('0').vision, g.p('1').vision]).toEqual(['play', a[0], b[1]]);
		expect(g.cur()).toBe(g.G().firstPlayer);
		expect(g.state().ctx.currentPlayer).toBe(g.G().firstPlayer);
	});
});

describe('calendar', () => {
	it('the player furthest back acts, several times in a row', () => {
		const g = newGame();
		const a = g.cur();
		const b = g.other(a);
		expect(g.act(b, 'rest')).toBe(false);
		g.must(a, 'build', 'Teacups', at(7, 5));
		expect([g.p(a).week, g.p(a).cash]).toEqual([2, 8]);
		g.must(a, 'pass');
		g.must(b, 'layPaths', [[9, 4]]);
		expect(g.cur()).toBe(b);
		// Tied at week 2: b arrived most recently, so b goes again.
		g.must(b, 'layPaths', [[8, 4]]);
		expect(g.cur()).toBe(b);
		g.must(b, 'layPaths', [[7, 4]]);
		g.must(b, 'pass');
		expect(g.cur()).toBe(a);
	});
	it('has four seasons of 13 weeks', () => {
		const g = newGame();
		for (const week of [13, 26, 39]) {
			g.finishQuarter();
			expect([g.G().stage, g.p('0').week, g.p('1').week]).toEqual(['auction', week, week]);
			g.finishAuction();
		}
		g.finishQuarter();
		expect([g.p('0').week, g.G().stage]).toEqual([52, 'over']);
	});
	it('sells some rides and all scenery only from summer', () => {
		const g = newGame();
		const a = g.cur();
		expect(checkMove(g.G(), a, 'build', ['Zip Line', at(7, 0)])).toBe('Zip Line arrives in summer');
		expect(checkMove(g.G(), a, 'build', ['Statue', at(7, 0)])).toBe('Statue arrives in summer');
		g.tweak((G) => (G.quarter = 2));
		expect(checkMove(g.G(), a, 'build', ['Zip Line', at(7, 0)])).toBe(true);
		expect(checkMove(g.G(), a, 'build', ['Statue', at(7, 0)])).toBe(true);
	});
	it('limits supply, cash and path squares', () => {
		const g = newGame();
		const a = g.cur();
		expect(g.act(a, 'layPaths', [[9, 3], [9, 4], [9, 5]])).toBe(false);
		expect(g.act(a, 'layPaths', [[9, 3], [9, 3]])).toBe(false);
		expect(g.act(a, 'layPaths', [])).toBe(false);
		g.tweak((G) => (G.players[a].cash = 3));
		expect(g.act(a, 'build', 'Teacups', at(7, 5))).toBe(false);
		g.tweak((G) => (G.supply.Gardens = 0));
		expect(g.act(a, 'build', 'Gardens', at(7, 5))).toBe(false);
		expect(g.act(a, 'build', 'Monorail', at(7, 0))).toBe(false);
		expect(g.act(a, 'build', 'constructor', at(7, 0))).toBe(false);
	});
	it('the last player to the line starts the next season', () => {
		const g = newGame();
		g.finishQuarter();
		const last = Object.values(g.G().players).find((p) => p.lineOrder === 2)!.id;
		g.finishAuction();
		expect(g.cur()).toBe(last);
	});
});

describe('one or two actions', () => {
	const start = () => {
		const g = newGame('two');
		const a = g.cur();
		return { g, a, b: g.other(a) };
	};
	it('a second action has to be a different one', () => {
		const { g, a, b } = start();
		expect(g.act(a, 'pass')).toBe(false);
		g.must(a, 'layPaths', [[9, 4]]);
		expect(actors(g.G())).toEqual([a]);
		expect(g.act(b, 'rest')).toBe(false);
		expect(checkMove(g.G(), a, 'layPaths', [[[8, 4]]])).toMatch(/Already done/);
		expect(checkMove(g.G(), a, 'layPiece', [g.G().pathShop[0], at(5, 4)])).toMatch(/Already done/);
		g.must(a, 'build', 'Teacups', at(7, 5));
		expect([g.p(a).week, g.cur(), g.G().acted]).toEqual([3, b, null]);
	});
	it('placing a won ride counts as building', () => {
		const { g, a } = start();
		g.tweak((G) => (G.players[a].held = ['Swan Boats']));
		g.must(a, 'build', 'Arcade', at(8, 5));
		expect(checkMove(g.G(), a, 'install', ['Swan Boats', at(5, 0)])).toMatch(/Already done/);
		g.must(a, 'layPaths', [[9, 4]]);
	});
	it('someone still furthest back just starts a new turn', () => {
		const { g, a } = start();
		g.tweak((G) => (G.players[g.other(a)].week = 6));
		for (const r of [9, 8, 7]) g.must(a, 'layPaths', [[r, 4]]);
		expect([g.cur(), g.G().acted]).toEqual([a, null]);
		expect(g.act(a, 'pass')).toBe(false);
	});
	it('reaching the line ends the turn', () => {
		const { g, a, b } = start();
		g.tweak((G) => (G.players[a].week = 12));
		g.tweak((G) => (G.players[b].week = 12));
		const s = g.cur();
		g.must(s, 'layPaths', [[9, 4]]);
		expect([g.p(s).lineOrder, g.cur(), g.G().acted]).toEqual([1, g.other(s), null]);
	});
	it('the season can end on a second action', () => {
		const { g, a, b } = start();
		g.must(a, 'layPaths', [[9, 4]]);
		g.must(a, 'rest');
		g.must(b, 'rest');
		expect(g.G().stage).toBe('auction');
	});
});

describe('actions', () => {
	it('rest goes to the line for $1 a week, and pays no money in winter', () => {
		const g = newGame();
		const a = g.cur();
		g.must(a, 'layPaths', [[9, 4]]);
		g.tweak((G) => (G.players[g.other(a)].week = 13));
		g.tweak((G) => (G.players[g.other(a)].lineOrder = 1));
		g.must(a, 'rest');
		expect([g.p(a).week, g.p(a).cash]).toEqual([13, 24]);
		g.tweak((G) => {
			G.stage = 'play';
			G.quarter = 4;
			for (const p of Object.values(G.players)) Object.assign(p, { week: 40, lineOrder: null });
		});
		const w = g.cur();
		const cash = g.p(w).cash;
		g.must(w, 'rest');
		expect([g.p(w).week, g.p(w).cash]).toEqual([52, cash]);
	});
	it('Overtime skips weeks for $2 each, but never the last one', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => (G.players[a].cash = 14));
		expect(g.act(a, 'build', 'Log Flume', at(5, 0, 0), 4)).toBe(false);
		expect(g.act(a, 'build', 'Log Flume', at(5, 0, 0), -1)).toBe(false);
		g.must(a, 'build', 'Log Flume', at(5, 0, 0), 3);
		expect([g.p(a).week, g.p(a).cash, g.p(a).rides[0].built]).toEqual([1, 1, true]);
	});
	it('circles pay once when a ride or stall covers them, even closed, and not for paths', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => {
			G.players[g.other(a)].week = 12;
			G.players[a].lockedRows = 0;
			G.players[a].cash = 20;
		});
		g.must(a, 'build', 'Snack Stand', at(0, 1));
		expect([g.p(a).cash, g.p(a).circles]).toEqual([23, ['0,1']]);
		g.must(a, 'demolish', [[0, 1]]);
		g.must(a, 'build', 'Snack Stand', at(0, 1));
		expect(g.p(a).cash).toBe(21);
		g.must(a, 'build', 'Snack Stand', at(0, 4));
		expect(g.p(a).rating).toBe(2);
		g.must(a, 'layPaths', [[2, 4]]);
		expect(g.p(a).cash).toBe(19);
		const before = countGuests(g.p(a).line);
		g.must(a, 'build', 'Snack Stand', at(0, 8));
		expect(countGuests(g.p(a).line)).toBe(before + 2);
		// A Kiddie Coaster over the skip circle takes 2 weeks instead of 3.
		const week = g.p(a).week;
		g.must(a, 'build', 'Kiddie Coaster', at(4, 5));
		expect(g.p(a).week).toBe(week + 2);
	});
	it('advertising adds a chosen and a blind guest, and extra guests go back', () => {
		const g = newGame();
		const a = g.cur();
		const b = g.other(a);
		g.tweak((G) => {
			G.town = ['Charm', 'Charm', 'Family', 'Family', 'Family'];
			G.players[a].line = { ...noGuests(), Family: 9 };
		});
		expect(g.act(a, 'advertise', 'Water')).toBe(false);
		const bag = g.G().bag.length;
		g.must(a, 'advertise', 'Charm');
		expect([g.p(a).week, countGuests(g.p(a).line), g.G().town.length, g.G().bag.length]).toEqual([2, 11, 5, bag - 2]);
		// Nobody else moves until the line is back to 10.
		expect(actors(g.G())).toEqual([a]);
		expect(g.act(a, 'rest')).toBe(false);
		expect(g.act(a, 'returnGuests', [])).toBe(false);
		expect(g.act(a, 'returnGuests', ['Family', 'Family'])).toBe(false);
		g.must(a, 'returnGuests', ['Family']);
		// Then there's still a second action, but not the same one.
		expect([countGuests(g.p(a).line), g.G().bag.length, g.cur()]).toEqual([10, bag - 1, a]);
		expect(g.act(a, 'advertise', 'Family')).toBe(false);
		g.must(a, 'pass');
		expect(g.cur()).toBe(b);
	});
	it("advertising can't pass the line or happen in winter", () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => Object.values(G.players).forEach((p) => (p.week = 12)));
		expect(g.act(g.cur(), 'advertise', g.G().town[0])).toBe(false);
		g.tweak((G) => {
			G.quarter = 4;
			Object.values(G.players).forEach((p) => (p.week = 40));
		});
		expect(checkMove(g.G(), g.cur(), 'advertise', [g.G().town[0]])).toMatch(/winter/);
		expect(a).toBeTruthy();
	});
	it('settles a long line even after the last move of the season', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => {
			Object.assign(G.players[g.other(a)], { week: 13, lineOrder: 1 });
			Object.assign(G.players[a], { week: 11, line: { ...noGuests(), Family: 10 } });
		});
		g.must(a, 'advertise', g.G().town[0]);
		expect([g.G().stage, g.p(a).week]).toEqual(['play', 13]);
		g.must(a, 'returnGuests', ['Family', 'Family']);
		expect(g.G().stage).toBe('auction');
	});
	it('clears back rows one at a time, front one first', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => {
			G.players[a].cash = 13;
			G.players[g.other(a)].week = 12;
		});
		g.must(a, 'unlockRow');
		expect([g.p(a).week, g.p(a).cash, g.p(a).lockedRows]).toEqual([1, 7, 1]);
		expect(g.act(a, 'layPaths', [[0, 0]])).toBe(false);
		g.must(a, 'layPaths', [[1, 0]]);
		g.must(a, 'unlockRow');
		g.tweak((G) => (G.players[a].cash = 50));
		expect(g.act(a, 'unlockRow')).toBe(false);
	});
	it('path pieces come from 3 face up and are replaced', () => {
		const g = newGame();
		const a = g.cur();
		expect([g.G().pathShop.length, g.G().pathPile.length]).toEqual([3, 21]);
		expect((stripSecrets(g.G(), a) as ParkState).pathPile).toEqual([]);
		g.tweak((G) => {
			G.pathShop = ['Bend', 'Tee', 'Bend'];
			G.pathPile = ['Step', 'Straight'];
		});
		const lay = (piece: string, row: number, col: number, rotation = 0) => checkMove(g.G(), a, 'layPiece', [piece, at(row, col, rotation)]);
		expect(lay('Step', 8, 3)).toMatch(/face up/);
		expect(checkMove(g.G(), a, 'layPiece', ['Bend'])).toMatch(/where/);
		expect(lay('Tee', 9, 8)).toMatch(/fit/);
		expect(lay('Tee', 7, 0)).toMatch(/security/);
		g.must(a, 'layPiece', 'Tee', at(8, 3));
		expect(g.p(a).paths.map(String).sort()).toEqual(['8,3', '8,4', '8,5', '9,4']);
		expect([g.G().pathShop, g.G().pathPile, g.p(a).week]).toEqual([['Bend', 'Straight', 'Bend'], ['Step'], 1]);
	});
	it('three matching path pieces go under the pile for three new ones', () => {
		const g = newGame();
		const a = g.cur();
		const after = (pile: string[]) => {
			g.tweak((G) => {
				Object.assign(G.players[a], { paths: [], pathPieces: [], week: 0 });
				G.players[g.other(a)].week = 12;
				G.pathShop = ['Bend', 'Tee', 'Bend'];
				G.pathPile = pile;
			});
			g.must(a, 'layPiece', 'Tee', at(8, 3));
			return [g.G().pathShop, g.G().pathPile];
		};
		expect(after(['Step', 'Straight', 'Tee', 'Step', 'Bend'])).toEqual([['Step', 'Tee', 'Straight'], ['Bend', 'Bend', 'Bend', 'Step']]);
		// Three more of the same come up, so it happens again.
		expect(after(['Tee', 'Bend', 'Bend', 'Bend', 'Bend'])).toEqual([['Tee', 'Bend', 'Bend'], ['Bend', 'Bend', 'Bend', 'Bend']]);
		// A different matching three doesn't count as a choice either.
		expect(after(['Tee', 'Step', 'Step', 'Step', 'Bend'])).toEqual([['Tee', 'Bend', 'Bend'], ['Step', 'Step', 'Step', 'Bend']]);
		// Only matching threes are left, so it stops after one pass.
		expect(new Set(after(['Step', 'Step', 'Step', 'Bend'])[0]).size).toBe(1);
		// Four left over always mix in the end.
		expect(new Set(after(['Bend', 'Step', 'Step', 'Step', 'Bend'])[0]).size).toBe(2);
		// Nothing else is left to turn up.
		expect(after(['Bend', 'Bend'])).toEqual([['Bend', 'Bend', 'Bend'], ['Bend']]);
	});
	it('a path can run as far as you like in a straight line', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => {
			G.players[a].paths = [[9, 4], [8, 4], [7, 4], [9, 5], [9, 7]];
			G.pathShop = ['Straight'];
			G.pathPile = [];
		});
		expect(checkMove(g.G(), a, 'layPaths', [[[9, 6], [9, 3]]])).toBe(true);
		g.must(a, 'layPiece', 'Straight', at(3, 4, 1));
		expect(g.p(a).paths).toHaveLength(9);
		expect(g.G().pathShop).toEqual([]);
	});
	it('demolishes a path piece whole', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => {
			G.players[g.other(a)].week = 12;
			G.pathShop[0] = 'Straight';
		});
		g.must(a, 'layPiece', 'Straight', at(9, 3));
		g.must(a, 'layPaths', [[8, 4]]);
		expect(g.act(a, 'demolish', [[9, 3]])).toBe(false);
		expect(g.act(a, 'demolish', [[9, 3], [9, 4], [9, 5], [8, 4]])).toBe(false);
		g.must(a, 'demolish', [[9, 3], [9, 4], [9, 5], [9, 6]]);
		expect([g.p(a).paths, g.p(a).pathPieces]).toEqual([[[8, 4]], []]);
	});
	it('demolishing takes a week, refunds nothing and can close things', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => (G.players[g.other(a)].week = 12));
		expect(g.act(a, 'demolish', [[9, 4]])).toBe(false);
		g.must(a, 'layPaths', [[9, 4]]);
		g.must(a, 'build', 'Snack Stand', at(8, 4));
		expect(g.p(a).rides[0].open).toBe(true);
		g.must(a, 'demolish', [[9, 4]]);
		expect([g.p(a).paths.length, g.p(a).rides[0].open, g.p(a).week, g.p(a).cash]).toEqual([0, false, 3, 10]);
		g.must(a, 'demolish', [[8, 4]]);
		expect([g.p(a).rides.length, g.p(a).week, g.p(a).cash]).toEqual([0, 4, 10]);
	});
});

describe('the end of a season', () => {
	it('an unfinished build is the whole first turn of the next season', () => {
		const g = newGame();
		const a = g.cur();
		g.must(a, 'layPaths', [[9, 4]]);
		g.tweak((G) => Object.assign(G.players[a], { week: 11, line: { ...noGuests(), Thrill: 1 } }));
		while (g.cur() !== a) g.must(g.cur(), 'rest');
		g.must(a, 'build', 'Drop Tower', at(8, 5));
		expect(g.p(a).carry).toEqual({ uid: g.p(a).rides[0].uid, weeks: 1 });
		expect(g.G().previews[a].total).toBe(0);
		g.finishAuction();
		while (g.cur() !== a) g.must(g.cur(), 'layPaths', [[9, 3]]);
		expect(g.act(a, 'rest')).toBe(false);
		expect(g.act(a, 'finishBuild', 1)).toBe(false);
		g.must(a, 'finishBuild');
		expect([g.p(a).week, g.p(a).carry, g.p(a).rides[0].open]).toEqual([14, null, true]);
	});
	it('holds a preview day, then an auction, then reveals new rides', () => {
		const g = newGame();
		const a = g.cur();
		g.must(a, 'layPaths', [[9, 4]]);
		g.tweak((G) => Object.assign(G.players[a], { week: 0, line: { ...noGuests(), Family: 1 } }));
		g.must(a, 'build', 'Teacups', at(8, 5));
		const first = g.G().lots.map((l) => l.ride);
		g.finishQuarter();
		// 12 - 4 for the Teacups, 11 weeks of rest, then $2 and $1 for the match.
		expect([g.p(a).cash, g.G().previews[a].total, countGuests(g.p(a).line)]).toEqual([8 + 11 + 3, 3, 1]);
		g.finishAuction();
		expect([g.G().stage, g.G().quarter]).toEqual(['play', 2]);
		expect(g.G().lots.some((l) => first.includes(l.ride))).toBe(false);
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
	it('tied ratings: whoever reached the line last chooses, then players alternate', () => {
		const g = auctionGame();
		expect(actors(g.G())).toEqual([g.late]);
		g.must(g.late, 'nominate', 0);
		expect(actors(g.G()).sort()).toEqual(['0', '1']);
		for (const bad of [1, 21, -1, 2.5]) expect(g.act(g.late, 'bid', bad)).toBe(false);
		g.must(g.late, 'bid', 2);
		expect(g.act(g.late, 'bid', 3)).toBe(false);
		g.must(g.early, 'bid', 0);
		// Dealer bid 2 + 0: the player wins the tie.
		expect(g.p(g.late).held).toEqual(['Bumper Cars']);
		expect([g.p(g.late).cash, g.p(g.early).cash]).toEqual([18, 20]);
		expect(actors(g.G())).toEqual([g.early]);
		expect(g.act(g.early, 'nominate', 0)).toBe(false);
	});
	it('whoever chose the ride may pass, and an unwanted ride leaves without a Dealer card', () => {
		const g = auctionGame({ cash: [0, 0] });
		g.must(g.late, 'nominate', 3);
		g.must(g.late, 'bid', 0);
		g.must(g.early, 'bid', 0);
		expect(g.G().lots[3].status).toBe('unsold');
		expect(g.G().dealerDeck).toHaveLength(6);
		expect(g.G().auctionResults[0]).toMatchObject({ winner: null, dealerBid: null, dealerCards: [] });
	});
	it('the lowest rating chooses first', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => (G.players[a].rating = 5));
		g.finishQuarter();
		expect(actors(g.G())).toEqual([g.other(a)]);
	});
	it('player ties go to whoever reached the line first; losers keep their cash', () => {
		const g = auctionGame();
		g.must(g.late, 'nominate', 0);
		g.must(g.early, 'bid', 6);
		g.must(g.late, 'bid', 6);
		expect(g.p(g.early).held).toEqual(['Bumper Cars']);
		expect([g.p(g.early).cash, g.p(g.late).cash]).toEqual([14, 20]);
	});
	it('the Dealer outbids, and flips two cards for the hot lot', () => {
		const g = auctionGame({ dealer: [1, 5, 0, 0, 2, 3], hot: true });
		g.must(g.late, 'nominate', 0);
		g.must(g.late, 'bid', 6);
		g.must(g.early, 'bid', 0);
		expect(g.G().auctionResults[0]).toMatchObject({ dealerCards: [1, 5], dealerBid: 7, winner: null });
		expect(g.G().lots[0].status).toBe('dealer');
		expect(g.p(g.late).cash).toBe(20);
		expect(g.G().dealerDeck).toEqual([0, 0, 2, 3]);
	});
	it('won rides are placed later, for their weeks and no money', () => {
		const g = auctionGame({ dealer: [0, 0, 0, 0, 0, 0] });
		g.must(g.late, 'nominate', 2);
		g.must(g.late, 'bid', 4);
		g.must(g.early, 'bid', 0);
		g.finishAuction();
		expect([g.p(g.late).held, g.cur()]).toEqual([['Wave Pool'], g.late]);
		const cash = g.p(g.late).cash;
		expect(g.act(g.late, 'install', 'Wooden Coaster', at(5, 2))).toBe(false);
		g.must(g.late, 'install', 'Wave Pool', at(5, 2));
		expect([g.p(g.late).week, g.p(g.late).held, g.p(g.late).cash]).toEqual([16, [], cash]);
	});
	it('a won ride can replace one ride it overlaps', () => {
		const g = auctionGame({ dealer: [0, 0, 0, 0, 0, 0] });
		g.finishAuction();
		const a = g.cur();
		g.tweak((G) => {
			const p = G.players[a];
			p.paths = [[9, 4], [8, 4], [7, 4], [6, 4], [5, 4]];
			p.rides = [mk('a', 'Bumper Boats', 7, 5), mk('b', 'Arcade', 5, 5), mk('s', 'Snack Stand', 9, 3)];
			p.held = ['Antique Carousel', 'Looping Coaster', 'Swing Ride'];
			p.circles = ['9,9'];
			p.jobs = ['crew'];
			p.crewed = 'b';
		});
		const no = (ride: string, row: number, col: number) => checkMove(g.G(), a, 'install', [ride, at(row, col)]);
		expect(no('Antique Carousel', 6, 5)).toMatch(/only replace 1/);
		expect(no('Antique Carousel', 5, 5)).toMatch(/Headliner on it/);
		expect(no('Antique Carousel', 8, 2)).toMatch(/overlaps/);
		expect(checkMove(g.G(), a, 'build', ['Teacups', at(7, 5)])).toMatch(/overlaps/);
		const [week, cash] = [g.p(a).week, g.p(a).cash];
		g.must(a, 'install', 'Antique Carousel', at(7, 5));
		expect(g.p(a).rides.map((r) => r.ride).sort()).toEqual(['Antique Carousel', 'Arcade', 'Snack Stand']);
		expect([g.p(a).week, g.p(a).cash, g.p(a).rating, g.p(a).circles]).toEqual([week! + 1, cash, 5, ['9,9']]);
		expect(g.G().log.some((l) => /placed Antique Carousel, replacing Bumper Boats/.test(l.text))).toBe(true);
	});
	it('with 3 players nominations go around the table and the Dealer stays out', () => {
		const g = newGame('p3', 3);
		g.finishQuarter();
		const byLine = Object.values(g.G().players).sort((a, b) => a.lineOrder! - b.lineOrder!);
		const last = byLine[2].id;
		g.must(last, 'nominate', 0);
		for (const p of byLine) g.must(p.id, 'bid', 7);
		expect(g.G().auctionResults[0]).toMatchObject({ winner: byLine[0].id, dealerBid: null, dealerCards: [] });
		expect(actors(g.G())).toEqual([String((Number(last) + 1) % 3)]);
	});
});


/** Week 40 with the same three open rides each: Gardens, Ferris Wheel and Log Flume. */
function winterGame(players = 2) {
	const g = newGame('winter', players);
	for (let q = 0; q < 3; q++) {
		g.finishQuarter();
		g.finishAuction();
	}
	g.tweak((G) => {
		G.shows = ['Fireworks', 'Splash Party', 'Stunt Show'];
		for (const p of Object.values(G.players)) {
			p.paths = [9, 8, 7, 6].map((r) => [r, 4]);
			p.rides = [mk('a', 'Gardens', 8, 5), mk('b', 'Ferris Wheel', 5, 3, 1), mk('c', 'Log Flume', 4, 4, 2)];
			p.cash = 20;
			p.line = noGuests();
			p.vision = 'Family Favorite';
		}
	});
	// Laying a path refreshes the park.
	for (let i = 0; i < players; i++) {
		const s = g.cur();
		g.must(s, 'layPaths', [[4, 3]]);
		if (g.G().acted) g.must(s, 'pass');
	}
	return g;
}

describe('Dress Rehearsal', () => {
	it('gives 1 rating a week for resting in winter, up to 3, and keeps it for the Grand Opening', () => {
		for (const [week, gain] of [[51, 1], [50, 2], [49, 3], [44, 3]]) {
			const g = winterGame();
			const a = g.cur();
			g.tweak((G) => (G.players[a].week = week));
			for (const id of [g.other(a)]) g.tweak((G) => (G.players[id].week = 51));
			if (g.cur() !== a) g.must(g.cur(), 'rest');
			const { rating, cash } = g.p(a);
			g.must(a, 'rest');
			expect([g.p(a).rating - rating, g.p(a).cash]).toEqual([gain, cash]);
			while (g.G().stage === 'play') g.must(g.cur(), 'rest');
			expect(g.p(a).score!.start).toBe(rating + gain);
		}
	});
	it('needs a different open ride with seats for each week', () => {
		const g = winterGame();
		const a = g.cur();
		g.tweak((G) => (G.players[a].rides = [mk('b', 'Ferris Wheel', 5, 3, 1), mk('s', 'Snack Stand', 9, 3)]));
		g.tweak((G) => G.players[a].rides.forEach((r) => (r.open = true)));
		const rating = g.p(a).rating;
		g.must(a, 'rest');
		expect(g.p(a).rating - rating).toBe(1);
	});
});

describe('Headliners', () => {
	it('come up 3 at a time, one of each, and only in winter', () => {
		expect(checkMove(newGame().G(), newGame().cur(), 'headliner', ['parade'])).toMatch(/winter/);
		const g = winterGame();
		const a = g.cur();
		const all = [...g.G().headliners, ...g.G().headlinerDeck];
		expect([g.G().headliners.length, new Set(all).size, g.G().seasonJobs]).toEqual([3, 11, []]);
		expect((stripSecrets(g.G(), a) as ParkState).headlinerDeck).toEqual([]);
		g.tweak((G) => {
			G.headliners = ['tickets', 'parade', 'food'];
			G.headlinerDeck = ['photos', 'sponsor'];
		});
		expect(g.act(a, 'headliner', 'photos')).toBe(false);
		g.must(a, 'headliner', 'parade');
		expect([g.G().headliners, g.G().headlinerDeck, g.p(a).jobs, g.p(a).week, g.p(a).cash]).toEqual([['tickets', 'sponsor', 'food'], ['photos'], ['parade'], 43, 16]);
		expect(checkMove(g.G(), a, 'headliner', ['parade'])).not.toBe(true);
	});
	it('do what they say', () => {
		const g = winterGame();
		const a = g.cur();
		const offer = (...ids: ParkState['headliners']) =>
			g.tweak((G) => {
				G.headliners = ids;
				G.players[g.other(a)].week = 51;
			});
		g.tweak((G) => {
			G.players[a].line = { ...noGuests(), Charm: 5 };
			G.town = ['Water', 'Water', 'Family', 'Thrill', 'Charm'];
		});
		offer('posters', 'crew');
		expect(g.p(a).rides.every((r) => r.open)).toBe(true);
		expect(g.act(a, 'headliner', 'crew')).toBe(false);
		expect(g.act(a, 'headliner', 'crew', 'nope')).toBe(false);
		expect(checkMove(g.G(), a, 'headliner', ['posters', ['Thrill', 'Thrill', 'Water']])).toMatch(/town/);
		g.must(a, 'headliner', 'posters', ['Water', 'Water', 'Family']);
		expect([g.p(a).week, countGuests(g.p(a).line), g.G().town.length, g.p(a).cash]).toEqual([41, 8, 5, 20]);
		offer('tickets', 'sponsor', 'crew');
		g.must(a, 'headliner', 'tickets');
		expect([g.p(a).week, g.p(a).cash]).toEqual([43, 28]);
		// Charm and Water are open.
		g.must(a, 'headliner', 'sponsor');
		expect([g.p(a).week, g.p(a).cash]).toEqual([45, 32]);
		g.must(a, 'headliner', 'crew', 'c');
		offer('train', 'parade');
		g.must(a, 'headliner', 'train', 'c');
		expect([g.p(a).week, g.p(a).cash, g.p(a).crewed, g.p(a).extraSeat]).toEqual([50, 25, 'c', 'c']);
		expect(checkMove(g.G(), a, 'headliner', ['parade'])).toMatch(/weeks left/);
	});
	it('change the Grand Opening', () => {
		const g = winterGame();
		const a = g.cur();
		const b = g.other(a);
		g.tweak((G) => {
			G.players[a].jobs = ['photos', 'food', 'performers', 'celebrity', 'barge'];
			G.players[a].line = { ...noGuests(), Water: 2, Family: 4 };
			// Beside the path at the bottom: open, with 1 ride next to it.
			G.players[a].rides.push(mk('s', 'Snack Stand', 9, 3));
			G.players[a].rides = G.players[a].rides.filter((r) => r.uid !== 'a');
			refreshPark(G.players[a]);
		});
		g.finishQuarter();
		g.tweak((G) => (G.bag = ['Family', 'Water', 'Charm']));
		g.must(a, 'seatGuests', { c: ['Water', 'Water'] });
		const s = g.p(a).score!;
		// 2 matches, a full ride and its photos; a stall and 3 guests sent home.
		expect([s.morning, s.headliners]).toEqual([8, 4 + 6]);
		// The first 2 walk-ins (Charm, Water) go to a, though b has seats for both.
		expect([s.walkIns, g.p(b).score!.walkIns]).toEqual([8, 0]);
		expect(g.G().stage).toBe('opening');
		// Not enough Thrill rides for the Stunt Show, but the barge will do.
		g.must(a, 'commitShows', { 'Stunt Show': 1 });
	});
});

describe('Big Debut', () => {
	it('doubles the rating of a ride finished in winter', () => {
		const g = winterGame();
		const a = g.cur();
		const before = g.p(a).rating;
		g.must(a, 'build', 'Drop Tower', at(6, 5));
		const ride = g.p(a).rides.find((r) => r.ride === 'Drop Tower')!;
		expect([ride.open, ride.debut, ride.rating]).toEqual([true, true, 2 * 2]);
		expect(g.p(a).rating).toBe(before + ride.rating);
		g.finishQuarter();
		// Nothing is halved when the day starts. Both rested for 3 weeks or more, for 3 rating.
		expect(g.p(a).score!.start).toBe(before + ride.rating + 3);
		expect(g.p(g.other(a)).score!.start).toBe(before + 3);
	});
	it('lets new rides replace old ones, but only in winter', () => {
		const g = winterGame();
		const a = g.cur();
		g.tweak((G) => (G.players[g.other(a)].week = 51));
		// Gardens stand at (8, 5).
		g.must(a, 'build', 'Teacups', at(8, 5));
		expect(g.p(a).rides.map((r) => r.ride).sort()).toEqual(['Ferris Wheel', 'Log Flume', 'Teacups']);
		// There's no limit, but each ride replaces only 1.
		expect(checkMove(g.G(), a, 'build', ['Arcade', at(6, 2)])).toBe(true);
		g.tweak((G) => (G.players[a].held = ['Antique Carousel']));
		expect(checkMove(g.G(), a, 'install', ['Antique Carousel', at(6, 2)])).toBe(true);
		const spring = newGame();
		const s = spring.cur();
		spring.tweak((G) => (G.players[s].rides = [mk('x', 'Arcade', 8, 5)]));
		expect(checkMove(spring.G(), s, 'build', ['Teacups', at(8, 5)])).not.toBe(true);
	});
});

describe('scenery', () => {
	it('goes where no path reaches, one of each, and can be demolished', () => {
		const g = newGame();
		const a = g.cur();
		g.tweak((G) => {
			G.quarter = 2;
			G.players[g.other(a)].week = 12;
		});
		g.must(a, 'build', 'Topiary', at(3, 4));
		expect([g.p(a).rating, g.p(a).cash, g.p(a).week]).toEqual([2, 10, 1]);
		expect(checkMove(g.G(), a, 'build', ['Topiary', at(7, 4)])).toMatch(/already/);
		g.must(a, 'demolish', [[3, 4], [3, 5], [4, 4]]);
		expect(g.p(a).rating).toBe(0);
		expect(checkMove(g.G(), a, 'build', ['Topiary', at(7, 4)])).toBe(true);
		// Back rows stay locked, and it can't replace a ride.
		expect(checkMove(g.G(), a, 'build', ['Statue', at(0, 0)])).toMatch(/locked/);
	});
	it('is not doubled in winter and does not count as a ride, and a Parking Lot pays on preview days', () => {
		const g = winterGame();
		const a = g.cur();
		const before = g.p(a).rating;
		g.must(a, 'build', 'Flower Bed', at(7, 0));
		expect(g.p(a).rating).toBe(before + 2);
		const lot = park([[9, 4]], [['Arcade', 8, 5], ['Parking Lot', 3, 4], ['Snack Stand', 8, 4]]);
		expect([lot.rides.map((r) => r.open), previewDay(lot).total]).toEqual([[true, true, true], 2 + 1]);
	});
});

describe('Grand Opening', () => {
	it('scores a whole day', () => {
		const g = winterGame();
		const a = g.cur();
		const b = g.other(a);
		g.tweak((G) => {
			G.players[a].jobs = ['parade'];
			G.players[a].line = { ...noGuests(), Charm: 2, Water: 1, Family: 2 };
			G.players[b].line = { ...noGuests(), Family: 1 };
			G.players[a].vision = 'Full House';
			G.players[a].cash = G.players[b].cash = 10;
		});
		g.finishQuarter();
		expect(g.G().stage).toBe('morning');
		// Gardens 4 + Ferris Wheel 3 + Log Flume 3 beside no pond = 10, plus 3 for the Dress Rehearsal and 6 for the Light parade.
		expect([g.p(a).rating, g.p(b).rating]).toEqual([19, 13]);
		expect(actors(g.G()).sort()).toEqual(['0', '1']);
		expect(g.act(a, 'seatGuests', { a: ['Charm', 'Charm'] })).toBe(false);
		expect(g.act(a, 'seatGuests', { a: ['Thrill'] })).toBe(false);
		// Control the walk-ins: 8 Thrill guests with no Thrill ride, so all go home.
		g.tweak((G) => (G.bag = Array(8).fill('Thrill')));
		g.must(a, 'seatGuests', { a: ['Charm'], b: ['Charm'], c: ['Water', 'Family'] });
		expect(g.act(a, 'seatGuests', {})).toBe(false);
		// 3 matches and a full Log Flume.
		expect([g.p(a).score!.morning, g.p(a).cash, g.p(a).visionMet]).toEqual([8, 11, false]);
		g.must(b, 'seatGuests', { a: ['Family'] });
		// a's one waiting guest has to go to b. Seats are empty again after the morning.
		expect([g.p(a).score!.walkIns, g.p(b).score!.wanderers, countGuests(g.p(a).line)]).toEqual([0, 2, 0]);
		expect(g.G().stage).toBe('opening');
		expect(g.act(a, 'commitShows', { 'Stunt Show': 1 })).toBe(false);
		expect(g.act(a, 'commitShows', { Fireworks: 6, 'Splash Party': 6 })).toBe(false);
		g.must(a, 'commitShows', { Fireworks: 5, 'Splash Party': 2 });
		g.must(b, 'commitShows', { Fireworks: 5, 'Splash Party': 1 });
		// The tie goes to the lower rating.
		expect([g.p(a).showsWon, g.p(b).showsWon]).toEqual([['Splash Party'], ['Fireworks']]);
		expect(g.p(a).score).toEqual({ start: 13, headliners: 6, morning: 8, walkIns: 0, wanderers: 0, shows: 6, vision: 0 });
		expect([g.p(a).rating, g.p(b).rating]).toEqual([33, 13 + 2 + 6]);
		expect(g.state().ctx.gameover).toEqual({ winner: a, winners: [a], ranking: [a, b] });
	});
	it('walk-ins take a seat of their color in the lowest rated park that has one', () => {
		const g = winterGame();
		const a = g.cur();
		const b = g.other(a);
		g.tweak((G) => (G.players[a].jobs = ['parade']));
		g.tweak((G) => (G.players[a].line.Charm = 1));
		g.finishQuarter();
		g.tweak((G) => (G.bag = ['Family', 'Family', 'Family', 'Charm', 'Charm', 'Charm', 'Charm', 'Charm']));
		g.must(a, 'seatGuests', { a: ['Charm'] });
		// 21 v 13: b takes two for 21, then a takes two; the fifth Charm guest goes home.
		expect([g.p(b).score!.walkIns, g.p(a).score!.walkIns]).toEqual([8, 8]);
	});
	it('a wandering guest chooses between parks only when there are two to choose from', () => {
		const g = winterGame(3);
		const a = g.cur();
		const others = ['0', '1', '2'].filter((s) => s !== a);
		g.tweak((G) => (G.players[a].line = { ...noGuests(), Family: 2 }));
		g.finishQuarter();
		g.tweak((G) => (G.bag = []));
		g.must(a, 'seatGuests', {});
		expect([g.G().stage, actors(g.G())]).toEqual(['wander', [a]]);
		expect(g.act(a, 'sendGuest', a)).toBe(false);
		g.must(a, 'sendGuest', others[1]);
		g.must(a, 'sendGuest', others[1]);
		expect([g.p(others[1]).score!.wanderers, g.p(others[0]).score!.wanderers, g.G().stage]).toEqual([4, 0, 'opening']);
	});
	it('an empty park still gets through the day, and an unfinished build stays shut', () => {
		const g = newGame();
		for (let q = 0; q < 3; q++) {
			g.finishQuarter();
			g.finishAuction();
		}
		const a = g.cur();
		g.must(a, 'layPaths', [[9, 4]]);
		g.tweak((G) => (G.players[a].week = 50));
		while (g.cur() !== a) g.must(g.cur(), 'rest');
		g.must(a, 'build', 'Steel Coaster', at(5, 2));
		expect([g.G().stage, g.p(a).rating, g.p(a).rides[0].built]).toEqual(['over', 0, false]);
		expect(g.state().ctx.gameover).toMatchObject({ winners: ['0', '1'] });
	});
	it('breaks rating ties by shows won, then shares the victory', () => {
		const g = newGame();
		g.tweak((G) => {
			G.players['0'].rating = G.players['1'].rating = 9;
			G.players['1'].showsWon = ['Fireworks'];
		});
		expect([ranking(g.G()), winners(g.G())]).toEqual([['1', '0'], ['1']]);
		g.tweak((G) => (G.players['0'].showsWon = ['Splash Party']));
		expect(winners(g.G())).toEqual(['0', '1']);
	});
});

describe('secrets over the network path', () => {
	it('never sends hidden cash, visions, decks or bids, and accepts simultaneous moves', () => {
		const multiplayer = Local();
		const game = { ...prepareGame(gameDef), seed: 'net' };
		const clients = ['0', '1'].map((playerID) => Client({ game, numPlayers: 2, multiplayer, playerID } as unknown as Parameters<typeof Client>[0]));
		clients.forEach((c) => c.start());
		const G = (s: string) => clients[Number(s)].getState()!.G as unknown as ParkState;
		const send = (s: string, m: string, ...a: unknown[]) => (clients[Number(s)].moves[m] as (...x: unknown[]) => void)(...a);
		expect(G('1').players['0'].visionsDealt).toEqual([]);
		const kept = G('0').players['0'].visionsDealt[0];
		send('0', 'keepVision', kept);
		expect(G('0').players['0'].vision).toBe(kept);
		expect(G('1').players['0'].vision).toBeNull();
		expect(JSON.stringify([clients[1].getState(), clients[1].log])).not.toContain(kept);
		send('1', 'keepVision', G('1').players['1'].visionsDealt[0]);
		const view = G('0');
		expect(view.stage).toBe('play');
		expect([view.players['0'].cash, view.players['1'].cash, view.usedDeck, view.bag, view.bagLeft, view.record]).toEqual([12, null, [], [], 29, []]);

		while (G('0').stage === 'play') send(actors(G('0'))[0], 'rest');
		expect(G('0').dealerDeck).toEqual([]);
		const nom = actors(G('0'))[0];
		const opp = nom === '0' ? '1' : '0';
		send(nom, 'nominate', 0);
		send(nom, 'bid', 23);
		expect(G(opp).auction!.bids[nom]).toBe(HIDDEN);
		expect(G(nom).auction!.bids[nom]).toBe(23);
		expect(clients[Number(opp)].getState()!.ctx.activePlayers).toEqual({ [opp]: 'auction' });
		const seen = JSON.stringify([clients[Number(opp)].getState(), clients[Number(opp)].log]);
		expect(seen).not.toMatch(/\[23\]|:23\b/);
		send(opp, 'bid', 0);
		expect(G(opp).auctionResults[0].bids[nom]).toBe(23);
		clients.forEach((c) => c.stop());
	});
	it('shows spectators no cash or visions', () => {
		const { G } = newGame('v', 2, true);
		expect((stripSecrets(G(), null) as ParkState).players['0']).toMatchObject({ cash: null, vision: null, visionsDealt: [] });
	});
	it('hides Grand Opening splits', () => {
		const { G } = newGame();
		const s = { ...G(), stage: 'opening', showBids: { '1': { Fireworks: 7 } } } as ParkState;
		expect((stripSecrets(s, '0') as ParkState).showBids).toEqual({ '1': {} });
	});
	it('turns down matches from earlier rules', () => {
		const old = { ...newGame().G(), rules: undefined } as unknown as ParkState;
		expect(actors(old)).toEqual([]);
		expect(checkMove(old, '0', 'rest', [])).toMatch(/earlier rules/);
	});
});

describe('opening the gates', () => {
	it('shows everyone\'s money from the start of the Grand Opening, but never visions or bids', () => {
		const g = newGame('gates', 3);
		const view = (change: Partial<ParkState>) => stripSecrets({ ...g.G(), ...change }, '0') as ParkState;
		expect([view({}).players['0'].cash, view({}).players['1'].cash]).toEqual([12, null]);
		expect(view({ stage: 'auction' }).players['1'].cash).toBeNull();
		for (const stage of ['morning', 'wander', 'opening'] as const) {
			const seen = view({ stage, showBids: { 1: { Fireworks: 5 } } });
			expect(seen.players['1']).toMatchObject({ cash: 12, vision: null, visionsDealt: [] });
			expect(seen.showBids['1']).toEqual({});
		}
	});
});

describe('choosing maps', () => {
	it('is off unless the host turns it on', () => {
		const g = newGame('m', 2, true);
		expect(checkMove(g.G(), '0', 'chooseMap', ['Lakeside'])).toMatch(/before the game/);
		g.must('0', 'keepVision', g.p('0').visionsDealt[0]);
		expect([g.p('0').map, g.p('0').cash]).toEqual(['Standard', 12]);
	});
	it('goes from the last player in turn order to the first, in the open, before visions are kept', () => {
		const g = newGame('m', 3, true, true);
		const first = Number(g.G().firstPlayer);
		const order = [2, 1, 0].map((n) => String((first + n) % 3));
		const picks = ['Lakeside', 'Standard', 'Standard'];
		expect(checkMove(g.G(), order[0], 'chooseMap', ['Moon'])).toMatch(/map/);
		order.forEach((s, i) => {
			expect(actors(g.G())).toEqual([s]);
			expect(g.act(s, 'keepVision', g.p(s).visionsDealt[0])).toBe(false);
			if (i) expect(checkMove(g.G(), s, 'chooseMap', ['Lakeside'])).toMatch(/Someone else/);
			g.must(s, 'chooseMap', picks[i]);
		});
		expect((stripSecrets(g.G(), order[1]) as ParkState).players[order[0]].map).toBe('Lakeside');
		expect(order.map((s) => g.p(s).cash)).toEqual([9, 12, 12]);
		expect(actors(g.G())).toEqual(['0', '1', '2']);
		for (const s of actors(g.G())) g.must(s, 'keepVision', g.p(s).visionsDealt[0]);
		expect([g.G().stage, g.cur()]).toEqual(['play', g.G().firstPlayer]);
	});
	/** Both on the Old Fairground, at the start of spring. The rules allow only one, so the second is put there by hand. */
	const fairground = () => {
		const g = newGame('fair', 2, true, true);
		const [a, b] = [g.cur(), g.other(g.cur())];
		g.must(a, 'chooseMap', 'Old Fairground');
		g.must(b, 'chooseMap', 'Standard');
		for (const s of actors(g.G())) g.must(s, 'keepVision', g.p(s).visionsDealt[0]);
		g.tweak((G) => void (G.players[b] = { ...G.players[b], ...JSON.parse(JSON.stringify({ map: G.players[a].map, cash: G.players[a].cash, rides: G.players[a].rides, paths: G.players[a].paths })) }));
		return g;
	};
	it('puts down the old fairground when it is chosen', () => {
		const g = newGame('fair', 2, true, true);
		const [a, b] = [g.cur(), g.other(g.cur())];
		g.must(a, 'chooseMap', 'Old Fairground');
		g.must(b, 'chooseMap', 'Hillside');
		expect([g.p(a).cash, g.p(a).rides[0].open, g.p(a).paths.length]).toEqual([6, true, 4]);
		expect([g.p(b).cash, g.p(b).rides.length, g.p(b).paths.length]).toEqual([9, 0, 0]);
	});
	it('restores the old ride once, for $5 and 2 weeks', () => {
		const g = fairground();
		const s = g.cur();
		g.must(s, 'restoreOldRide');
		expect(g.p(s)).toMatchObject({ cash: 1, week: 2, rating: 3 });
		g.must(s, 'pass');
		expect(checkMove(g.G(), g.other(s), 'restoreOldRide', [])).toBe(true);
		g.must(g.other(s), 'rest');
		expect(g.act(s, 'restoreOldRide')).toBe(false);
		expect(g.act(s, 'tearDownOldRide')).toBe(false);
	});
	it("won't restore past the end of the season, or without the money", () => {
		const g = fairground();
		const s = g.cur();
		g.tweak((G) => void (G.players[s].cash = 4));
		expect(checkMove(g.G(), s, 'restoreOldRide', [])).toMatch(/costs/);
		g.tweak((G) => {
			G.players[s].cash = 9;
			for (const p of Object.values(G.players)) p.week = 12;
		});
		expect(checkMove(g.G(), g.cur(), 'restoreOldRide', [])).toMatch(/end of the season/);
	});
	it('tears the old ride down for the land and the circle under it', () => {
		const g = fairground();
		const s = g.cur();
		g.must(s, 'tearDownOldRide');
		expect(g.p(s)).toMatchObject({ cash: 6, week: 1, rides: [] });
		g.must(s, 'pass');
		g.must(g.other(s), 'rest');
		g.must(s, 'build', 'Teacups', { row: 5, col: 4, rotation: 0, flipped: false });
		expect(g.p(s).cash).toBe(7);
	});
	it("isn't there on any other map", () => {
		const g = newGame('plain');
		for (const m of ['restoreOldRide', 'tearDownOldRide']) expect(g.act(g.cur(), m)).toBe(false);
	});
});
