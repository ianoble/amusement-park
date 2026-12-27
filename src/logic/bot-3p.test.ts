import { expect, it } from 'vitest';
import { playBotGame } from './botGames';

// One file per setup so vitest plays them in parallel.
for (let i = 0; i < 4; i++)
	it(`bots finish 3-player game ${i}, without the Dealer`, () => {
		const G = playBotGame(`n3false${i}`, 3, { dealer: false });
		const results = G.record.filter((r) => r.type === 'auctionResult');
		expect(results.length).toBeGreaterThan(0);
		expect(results.every((r) => r.seat != null)).toBe(true);
	}, 30_000);
