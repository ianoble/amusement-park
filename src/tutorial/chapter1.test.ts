import { expect, it } from 'vitest';
import { CONFIG } from '../data/gameConfig';
import { previewDay } from '../logic/guests';
import type { Cell } from '../logic/types';
import { CHAPTER_1, type Placing } from './chapter1';
import { createLocalGame, RIVAL, YOU } from './localGame';

const named = (title: string) => CHAPTER_1.findIndex((s) => s.title === title);

it('plays the whole tutorial, and what the guide says is true', () => {
	const game = createLocalGame();
	expect(game.play(RIVAL, 'keepVision', 'End to End')).toBe(true);
	const ui: Placing = { mode: null, rotation: 0, pinned: null };
	const me = () => game.state.value!.players[YOU];
	const rival = () => game.state.value!.players[RIVAL];
	const marks: number[] = [];

	CHAPTER_1.forEach((s, i) => {
		marks[i] = game.moves();
		const G = () => game.state.value!;
		const say = typeof s.text === 'string' ? s.text : s.text(G());
		expect(say).not.toMatch(/undefined|NaN/);
		if (s.play) {
			expect(s.done!(G(), ui), `${s.title} is done too early`).toBe(false);
			expect(game.play(...s.play), s.title).toBe(true);
			expect(s.done!(G(), ui), `${s.title} is never done`).toBe(true);
		}
		if (i === named("It's built, but closed")) expect(me().rides[0]).toMatchObject({ built: true, open: false });
		if (i === named('The Teacups are open!')) {
			expect(me().rides[0].open).toBe(true);
			expect(say).toContain('now 2: 1 for the ride, and 1 for');
		}
		if (s.rival) {
			expect(game.actor()).toBe(RIVAL);
			for (const m of s.rival) expect(game.play(...m), String(m[1])).toBe(true);
			expect(game.actor()).toBe(YOU);
			expect(rival().rides[0].open).toBe(true);
		}
		if (i === named('Your turn again')) expect(say).toContain("They're on week 5 now, and you're back on week 3");
		if (i === named('Bring in some guests')) expect(rival().week).toBeLessThan(me().week);
		if (i === named('Preview day')) {
			expect(say).toContain('earn $3: $2 from the Teacups, plus $1 because a Family guest');
			expect(previewDay(me()).rides).toMatchObject([{ ride: 'Teacups', guests: ['Family'], paid: 3 }]);
		}
	});
	expect(game.actor()).toBe(RIVAL);
	expect(me().week).toBeLessThan(CONFIG.quarterLength);

	// Going back replays the same game.
	const before = JSON.stringify(me());
	const moves = game.moves();
	game.rewind(marks[named('Lay a path')]);
	expect(me().paths).toHaveLength(0);
	for (const s of CHAPTER_1.slice(named('Lay a path'))) for (const m of [...(s.play ? [s.play] : []), ...(s.rival ?? [])]) expect(game.play(...m)).toBe(true);
	expect(game.moves()).toBe(moves);
	expect(JSON.stringify(me())).toBe(before);
});

it('lets the player choose any guest and either vision', () => {
	const game = createLocalGame();
	for (const v of game.state.value!.players[YOU].visionsDealt) {
		game.rewind(0);
		expect(game.play(YOU, 'keepVision', v)).toBe(true);
	}
	expect(new Set(game.state.value!.town).size).toBe(4);
});

it('marks the squares where each piece goes', () => {
	const placed = CHAPTER_1.filter((s) => s.cells).map((s) => s.cells as Cell[]);
	expect(placed).toHaveLength(2);
	expect(placed.every((cells) => cells.length === 4)).toBe(true);
});
