import { expect } from 'vitest';
import { botDecision } from './bot';
import { ranking, stripSecrets } from './game';
import { newGame } from './testUtils';
import type { ParkState } from './types';

/** Test helper: play one full bot-vs-bot game, checking every step. Returns the final state. */
export function playBotGame(seed: string, numPlayers = 2, setupData?: Record<string, unknown>): ParkState {
	const g = newGame(seed, numPlayers, setupData);
	for (let n = 0; n < 500 && g.G().stage !== 'over'; n++) {
		const s = g.cur();
		const d = botDecision(stripSecrets(g.G(), s) as ParkState, s)!;
		expect(g.act(s, d.move, ...d.args), `${d.move} ${JSON.stringify(d.args)}`).toBe(true);
		for (const p of Object.values(g.G().players)) {
			expect(p.cash).toBeGreaterThanOrEqual(0);
			const cells = [...p.paths, ...p.rides.flatMap((r) => r.cells)].map(String);
			expect(new Set(cells).size).toBe(cells.length);
		}
	}
	expect(g.G().stage).toBe('over');
	if (process.env.BOT_STATS) {
		const all = ranking(g.G()).map(g.p);
		const [w, l] = [all[0], all[all.length - 1]];
		console.log(`${seed}: ${w.rating}-${l.rating}, rides ${w.rides.filter((r) => r.open).length}-${l.rides.filter((r) => r.open).length}, moves ${g.state()._stateID}`);
	}
	return g.G();
}
