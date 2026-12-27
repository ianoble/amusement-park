import { expect, it } from 'vitest';
import { playBotGame } from './botGames';

// One file per setup so vitest plays them in parallel.
for (let i = 0; i < 4; i++)
	it(`bots finish 5-player game ${i}`, () => {
		const G = playBotGame(`n5${i}`, 5);
		expect(G.record.filter((r) => r.type === 'auctionResult')).toHaveLength(24);
	}, 30_000);
