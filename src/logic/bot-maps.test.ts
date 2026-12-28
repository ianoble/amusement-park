import { expect, it } from 'vitest';
import { playBotGame } from './botGames';

for (const [n, games] of [[2, 6], [4, 3], [5, 1]])
	for (let i = 0; i < games; i++)
		it(`bots finish ${n}-player game ${i} on mixed maps`, () => {
			const G = playBotGame(`maps${n}${i}`, n, true);
			const maps = Object.values(G.players).map((p) => p.map);
			if (process.env.BOT_STATS) console.log('MAPS', JSON.stringify(Object.values(G.players).map((p) => [p.map, p.rating, p.linked ?? G.log.some((l) => l.seat === p.id && l.text.includes('ferry'))])));
			expect(maps.every(Boolean)).toBe(true);
			const special = maps.filter((m) => m !== 'Standard');
			expect(new Set(special).size).toBe(special.length);
		}, 30_000);
