import { describe, expect, it } from 'vitest';
import { actors } from './game';
import { newGame } from './testUtils';

describe('3 and 4 players', () => {
	it('scales rides and lots, and leaves the Dealer out unless asked', () => {
		const three = newGame('p3', 3).G();
		const four = newGame('p4', 4).G();
		expect([three.supply.Arcade, four.supply.Arcade]).toEqual([3, 4]);
		expect([three.lots.length, four.lots.length]).toEqual([6, 8]);
		expect([three.dealer, four.dealer, newGame('p2').G().dealer]).toEqual([false, false, true]);
		expect(newGame('p3', 3, { dealer: true }).G().dealer).toBe(true);
		expect(three.lots.some((l) => l.hot)).toBe(false);
		expect(new Set(four.lots.map((l) => l.ride)).size).toBe(8);
	});
	it('nominations go around the table, everyone bids at once, and someone always wins', () => {
		const g = newGame('p3', 3);
		g.finishQuarter();
		const byLine = Object.values(g.G().players).sort((a, b) => a.lineOrder! - b.lineOrder!);
		const last = byLine[2].id;
		expect(actors(g.G())).toEqual([last]);
		g.must(last, 'nominate', 0);
		expect(actors(g.G())).toHaveLength(3);
		for (const p of byLine) g.must(p.id, 'bid', 7);
		const r = g.G().auctionResults[0];
		// Three-way tie: first to the line.
		expect([r.winner, r.dealerBid, r.dealerCards]).toEqual([byLine[0].id, null, []]);
		expect(actors(g.G())).toEqual([String((Number(last) + 1) % 3)]);
	});
	it('skips around the table to someone who can afford a lot', () => {
		const g = newGame('p4', 4);
		g.finishQuarter();
		const nom = actors(g.G())[0];
		const seat = (n: number) => String((Number(nom) + n) % 4);
		g.tweak((G) => {
			for (const n of [1, 2]) G.players[seat(n)].cash = 0;
		});
		g.must(nom, 'nominate', 0);
		for (const s of actors(g.G())) g.must(s, 'bid', s === nom ? 5 : 0);
		expect(actors(g.G())).toEqual([seat(3)]);
		expect(g.G().auction!.scheduled).toBe(seat(1));
	});
});
