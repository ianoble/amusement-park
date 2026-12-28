import { expect } from 'vitest';
import { RIDES } from '../data/gameConfig';
import { botDecision } from './bot';
import { actionOf, ranking, stripSecrets } from './game';
import { landmarkAt } from './park';
import { newGame } from './testUtils';
import type { ParkState } from './types';

/** Test helper: play one full bot-vs-bot game, checking every step. Returns the final state. */
export function playBotGame(seed: string, numPlayers = 2, maps = false): ParkState {
	const g = newGame(seed, numPlayers, true, maps);
	for (let n = 0; n < 500 && g.G().stage !== 'over'; n++) {
		const s = g.cur();
		const acted = g.G().acted;
		const d = botDecision(stripSecrets(g.G(), s) as ParkState, s)!;
		expect(g.act(s, d.move, ...d.args), `${d.move} ${JSON.stringify(d.args)}`).toBe(true);
		if (acted) expect(acted.seat !== s || actionOf(d.move) !== acted.action || d.move === 'returnGuests').toBe(true);
		if (g.G().stage === 'play' && g.G().quarter < 4) {
			const { seasonJobs, jobDeck } = g.G();
			expect(seasonJobs).toHaveLength(3);
			// A repeat only when no other kind is left.
			if (new Set(seasonJobs).size < 3) expect(jobDeck.every((id) => seasonJobs.includes(id))).toBe(true);
		}
		for (const p of Object.values(g.G().players)) {
			expect(p.cash).toBeGreaterThanOrEqual(0);
			expect(Math.min(...Object.values(p.line))).toBeGreaterThanOrEqual(0);
			const cells = [...p.paths, ...p.rides.flatMap((r) => r.cells)].map(String);
			const dry = [...p.paths, ...p.rides.filter((r) => !RIDES[r.ride].onWater).flatMap((r) => r.cells)].map(String);
			expect(new Set(cells).size).toBe(cells.length);
			expect(dry.some((c) => landmarkAt(p).has(c))).toBe(false);
			for (const [r, c] of p.paths) for (const [dr, dc] of [[1, 0], [0, 1]]) expect([0, 1, 2, 3, 4].every((i) => p.paths.some(([y, x]) => y === r + i * dr && x === c + i * dc))).toBe(false);
			if (p.score) expect(p.rating).toBe(Object.values(p.score).reduce((a, b) => a + b));
		}
	}
	expect(g.G().stage).toBe('over');
	if (process.env.BOT_STATS) {
		for (const p of ranking(g.G()).map(g.p)) console.log(`STAT ${numPlayers} ${JSON.stringify({ rating: p.rating, ...p.score, rides: p.rides.filter((r) => r.open).length, vision: p.vision, met: p.visionMet, jobs: p.jobs, circles: p.circles.length, previews: g.G().record.filter((r) => r.type === 'previewDay').map((r) => (r.data[p.id] as { total: number }).total) })}`);
	}
	return g.G();
}
