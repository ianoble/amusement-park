import { expect, it } from 'vitest';
import { BOT_STYLES, botDecision, styleOf } from './bot';
import { stripSecrets } from './game';
import { newGame } from './testUtils';
import type { ParkState } from './types';

it('gives every seat its own style, the same for everyone and all game', () => {
	const seen = new Set<string>();
	for (let i = 0; i < 40; i++) {
		const g = newGame(`style${i}`, 5, true);
		const names = Object.keys(g.G().players).map((s) => styleOf(g.G(), s).name);
		expect(new Set(names).size).toBe(5);
		expect(['0', '1', '2', '3', '4'].map((s) => styleOf(stripSecrets(g.G(), '2') as ParkState, s).name)).toEqual(names);
		names.forEach((n) => seen.add(n));
	}
	expect(seen.size).toBe(BOT_STYLES.length);
});

it('styles open with different rides', () => {
	const firsts = new Set<unknown>();
	for (let i = 0; i < 5; i++)
		for (const style of BOT_STYLES) {
			const g = newGame(`first${i}`);
			let first: unknown;
			for (let n = 0; n < 60 && !first; n++) {
				const s = g.cur();
				const d = botDecision(stripSecrets(g.G(), s) as ParkState, s, () => 0.5, style)!;
				if (d.move === 'build') first = d.args[0];
				else expect(g.act(s, d.move, ...d.args)).toBe(true);
			}
			expect(first, style.name).toBeDefined();
			firsts.add(first);
		}
	expect(firsts.size).toBeGreaterThanOrEqual(4);
});
