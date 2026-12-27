import { expect, it } from 'vitest';
import { playBotGame } from './botGames';

// One file per setup so vitest plays them in parallel.
for (let i = 0; i < 4; i++)
	it(`bots finish 4-player game ${i}, with the Dealer`, () => {
		const G = playBotGame(`n4true${i}`, 4, { dealer: true });
		const results = G.record.filter((r) => r.type === 'auctionResult');
		expect(results.length).toBeGreaterThan(0);
		expect(results.every((r) => (r.data.dealerCards as number[]).length > 0)).toBe(true);
	}, 30_000);
