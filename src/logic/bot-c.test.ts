import { describe, it } from 'vitest';
import { playBotGame } from './botGames';

// Split over several files so vitest plays the games in parallel.
describe('bots play full, legal games on their own view (c)', () => {
	for (let i = 0; i < 10; i++) it(`game ${i}`, () => void playBotGame(`c${i}`), 30_000);
});
