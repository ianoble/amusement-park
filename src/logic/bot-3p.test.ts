import { expect, it } from 'vitest';
import { playBotGame } from './botGames';

// One file per setup so vitest plays them in parallel.
for (let i = 0; i < 6; i++)
	it(`bots finish 3-player game ${i}, without the Dealer`, () => {
		const G = playBotGame(`n3${i}`, 3);
		const results = G.record.filter((r) => r.type === 'auctionResult');
		expect(results).toHaveLength(18);
		expect(results.every((r) => (r.data.dealerCards as number[]).length === 0)).toBe(true);
	}, 30_000);
