import { expect, it } from 'vitest';
import type { SeasonJobId } from '../data/gameConfig';
import { BOT_STYLES, botDecision } from './bot';
import { newGame, park } from './testUtils';
import type { Cell } from './types';

const cells = (list: string): Cell[] => list.split(' ').map((c) => [Number(c[0]), Number(c[1])]);

it('finds a way round its own rides when nothing fits beside its path', () => {
	// From a playtest: a Steel Coaster and two Gardens closed off the path, and the bot rested for the rest of the year.
	const g = newGame('stuck');
	const s = g.cur();
	const built = park(cells('73 83 93 74 96 97'), [['Steel Coaster', 2, 3, 1], ['Gardens', 7, 5], ['Gardens', 5, 1, 1], ['Snack Stand', 8, 2]]);
	g.tweak((G) => {
		G.quarter = 3;
		G.seasonJobs = [] as SeasonJobId[];
		G.players[g.other(s)].week = 39;
		G.players[g.other(s)].lineOrder = 1;
		Object.assign(G.players[s], { week: 26, cash: 22, lockedRows: 0, rides: built.rides, paths: built.paths, rating: built.rating });
	});
	const style = BOT_STYLES.find((b) => b.name === 'Big Dreamer')!;
	const moves: string[] = [];
	while (g.G().stage === 'play') {
		const m = botDecision(g.G(), g.cur(), () => 0.5, style)!;
		moves.push(m.move);
		g.must(g.cur(), m.move, ...m.args);
	}
	expect(moves).toContain('build');
	expect(g.p(s).rides.filter((r) => r.open).length).toBeGreaterThan(4);
});
