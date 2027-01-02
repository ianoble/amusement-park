import { describe, expect, it } from 'vitest';
import { qualifiedShows } from '../logic/game';
import { countGuests, openSeats, previewDay } from '../logic/guests';
import { checkCells } from '../logic/park';
import type { ParkState } from '../logic/types';
import { CHAPTER_1 } from './chapter1';
import { CHAPTER_2 } from './chapter2';
import { CHAPTER_3 } from './chapter3';
import { createLocalGame, RIVAL, YOU, type Play } from './localGame';
import type { Chapter, Placing, Step } from './step';

const ui: Placing = { mode: null, rotation: 0, pinned: null };
type Game = ReturnType<typeof createLocalGame>;
const me = (G: ParkState) => G.players[YOU];
const rival = (G: ParkState) => G.players[RIVAL];

function must(game: Game, p: Play) {
	expect(game.actor() === p[0] || game.state.value!.stage !== 'play', `${p[0]} ${p[1]} out of turn`).toBe(true);
	expect(game.play(...p), `${p[0]} ${p[1]}`).toBe(true);
}
function begin(chapter: Chapter): Game {
	const game = createLocalGame(chapter.scene);
	for (const p of chapter.before) must(game, p);
	return game;
}
/** Everything that happens in one step. */
function run(game: Game, s: Step) {
	const G = () => game.state.value!;
	const reply = () => {
		for (let p = s.reply?.(G()); p; p = s.reply?.(G())) must(game, p);
	};
	const moves = [...(s.play ? [s.play] : []), ...(s.free ?? [])];
	if (moves.length) expect(s.done!(G(), ui), `${s.title} is done too early`).toBe(false);
	for (const p of s.rival ?? []) must(game, p);
	reply();
	for (const p of moves) {
		if (s.accepts) expect(s.accepts(...p.slice(2))).toBe(true);
		must(game, p);
		reply();
	}
	if (moves.length) expect(s.done!(G(), ui), `${s.title} is never done`).toBe(true);
}

/** What should be true when a step begins. */
const FACTS: Record<string, (G: ParkState, say: string, game: Game) => void> = {
	"It's built, but closed": (G) => expect(me(G).rides[0]).toMatchObject({ open: false }),
	'The Teacups are open!': (G, say) => {
		expect(me(G).rides[0].open).toBe(true);
		expect(say).toContain('now 2: 1 for the ride, and 1 for');
	},
	'Who goes next?': (_, __, game) => expect(game.actor()).toBe(RIVAL),
	'Your turn again': (G, say, game) => {
		expect(game.actor()).toBe(YOU);
		expect(rival(G).rides[0].open).toBe(true);
		expect(say).toContain("They're on week 5 now, and you're back on week 3");
	},
	'End your turn': (G) => expect(rival(G).week).toBeLessThan(me(G).week),
	'Preview day': (G, say) => {
		expect(say).toContain('earn $3: $2 from the Teacups, plus $1 because a Family guest');
		expect(previewDay(me(G)).rides).toMatchObject([{ ride: 'Teacups', guests: ['Family'], paid: 3 }]);
	},
	'Rest to the end': (G, say) => {
		expect([me(G).week, rival(G).week]).toEqual([12, 13]);
		expect(say).toContain('costs $2 Overtime for each week past the line');
	},
	"It's preview day!": (_, say) => expect(say).toContain('earned $4: $3 from the Teacups and $1 from the Gardens.'),
	'The auction': (G, _, game) => {
		expect(game.actor()).toBe(RIVAL);
		expect(rival(G).rating).toBeLessThan(me(G).rating);
	},
	'The Dealer got it': (G, say) => {
		expect(G.auctionResults[0]).toMatchObject({ ride: 'Miniature Railway', hot: true, winner: null });
		expect(say).toContain('bid $5, but the Scrap Dealer had $6');
	},
	'Now you choose': (G) => expect(G.lots[2].ride).toBe('Antique Carousel'),
	"It's yours!": (G, say) => {
		expect(me(G).held).toEqual(['Antique Carousel']);
		expect(say).toContain('You paid $6. Moonhop Park bid $5 and the Dealer bid $4.');
	},
	'The auction is over': (G) => expect(G.auctionResults).toHaveLength(4),
	'Summer begins': (G, _, game) => {
		expect(G.quarter).toBe(2);
		expect(game.actor()).toBe(YOU);
	},
	'Open right away!': (G, say) => {
		const ride = me(G).rides.find((r) => r.ride === 'Antique Carousel')!;
		expect(ride).toMatchObject({ open: true, income: 2 });
		expect(say).toContain('gives 7 rating: 5, plus 1 beside the Gardens and 1 beside the Fountain Plaza');
	},
	"It's almost time!": (G, _, game) => {
		expect(game.actor()).toBe(YOU);
		// Both parks could really have been built.
		for (const p of Object.values(G.players)) {
			expect(p.rides.every((r) => r.open)).toBe(true);
			const empty = { ...p, rides: [], paths: [] };
			expect(checkCells(empty, p.paths, true)).toBe(true);
			expect(checkCells(empty, p.rides.flatMap((r) => r.cells))).toBe(true);
			const all = [...p.paths, ...p.rides.flatMap((r) => r.cells)].map(String);
			expect(new Set(all).size).toBe(all.length);
		}
	},
	'Dress Rehearsal': (G, say) => {
		expect(me(G).week).toBe(50);
		expect(say).toContain('2 weeks left');
	},
	'Morning: your guests ride': (G) => expect([countGuests(me(G).line), openSeats(me(G)), me(G).rehearsal]).toEqual([9, 8, 2]),
	'No seat? They wait': (_, say) => expect(say).toContain('9 guests, 8 seats: 1 guest has to miss the morning'),
	'What a morning!': (_, say) => expect(say).toContain('scored 18 rating. You met your secret vision'),
	'Afternoon: walk-ins': (_, say) => expect(say).toContain('You got 3, worth 4 rating each'),
	'One got away': (G, say) => {
		expect(say).toContain("That's 2 rating for Moonhop Park");
		expect(me(G).score!.wanderers).toBe(0);
	},
	'Split your money': (G) => {
		expect(G.shows.filter((s) => qualifiedShows(G, YOU).includes(s) && !qualifiedShows(G, RIVAL).includes(s))).toEqual(['Fireworks']);
		expect([YOU, RIVAL].every((s) => qualifiedShows(G, s).includes('Character Parade'))).toBe(true);
		expect(me(G).cash).toBeGreaterThan(rival(G).cash!);
	},
	"You're ready to open your own park!": (_, say) => expect(say).toContain('You won, 84 to 71'),
};

describe.each([CHAPTER_1, CHAPTER_2, CHAPTER_3])('$name', (chapter) => {
	it('plays to the end, and what the guide says is true', () => {
		const game = begin(chapter);
		const marks: number[] = [];
		chapter.steps.forEach((s, i) => {
			marks[i] = game.moves();
			const G = game.state.value!;
			const say = typeof s.text === 'string' ? s.text : s.text(G);
			expect(say).not.toMatch(/undefined|NaN/);
			FACTS[s.title]?.(G, say, game);
			run(game, s);
		});

		// Going back to any step replays the same game.
		const end = JSON.stringify(game.state.value!.players);
		const moves = game.moves();
		for (let i = chapter.steps.length - 1; i >= 0; i--) {
			game.rewind(marks[i]);
			for (const s of chapter.steps.slice(i)) run(game, s);
			expect(game.moves()).toBe(moves);
			expect(JSON.stringify(game.state.value!.players)).toBe(end);
		}
	});
});

it('checks every fact against a real step', () => {
	const titles = [...CHAPTER_1.steps, ...CHAPTER_2.steps, ...CHAPTER_3.steps].map((s) => s.title);
	expect(Object.keys(FACTS).filter((t) => !titles.includes(t))).toEqual([]);
});

it('works whatever the player bids at the auction', () => {
	const bid = CHAPTER_2.steps.findIndex((s) => s.title === 'Make your bid');
	for (const first of [6, 9, 'all'] as const)
		for (const rest of ['pass', 'all'] as const) {
			const game = begin(CHAPTER_2);
			const G = () => game.state.value!;
			for (const s of CHAPTER_2.steps.slice(0, bid)) run(game, s);
			const cash = () => me(G()).cash!;
			run(game, { ...CHAPTER_2.steps[bid], play: [YOU, 'bid', first === 'all' ? cash() : first] });
			const free = CHAPTER_2.steps[bid + 2];
			for (let n = 0; G().stage === 'auction' && n < 20; n++) {
				const p = free.reply!(G());
				if (p) must(game, p);
				else if (G().auction!.lot == null) must(game, [YOU, 'nominate', G().lots.findIndex((l) => l.status === 'open')]);
				else must(game, [YOU, 'bid', rest === 'all' && cash() >= 2 ? cash() : 0]);
			}
			for (const s of CHAPTER_2.steps.slice(bid + 3)) run(game, s);
			expect(me(G()).rides.some((r) => r.ride === 'Antique Carousel' && r.open)).toBe(true);
		}
});

it('tells the truth however the player seats their guests and bids', () => {
	const act = CHAPTER_3.steps.findIndex((s) => s.title === 'Fill every seat');
	const shows = CHAPTER_3.steps.findIndex((s) => s.title === 'Split your money');
	const last = CHAPTER_3.steps[CHAPTER_3.steps.length - 1];
	// Thrill on the Teacups, so Family is the only color without a match.
	const clumsy = { 's0-0': ['Thrill'], 's0-1': ['Charm'], 's0-2': ['Charm'], 's0-3': ['Thrill'], 's0-4': ['Water', 'Family'], 's0-5': ['Charm', 'Family'] };
	const awful = { ...clumsy, 's0-4': ['Family', 'Family'] };
	for (const seating of [clumsy, awful])
		for (const parade of [0, 11]) {
			const game = begin(CHAPTER_3);
			for (const s of CHAPTER_3.steps.slice(0, act)) run(game, s);
			run(game, { ...CHAPTER_3.steps[act], play: [YOU, 'seatGuests', seating] });
			const met = me(game.state.value!).visionMet;
			expect(met).toBe(seating === clumsy);
			expect((CHAPTER_3.steps[act + 1].text as (G: ParkState) => string)(game.state.value!)).toContain(met ? 'You met' : "didn't meet");
			expect(me(game.state.value!).line).toMatchObject({ Family: 0, Thrill: 0, Water: 0, Charm: 0 });
			expect(rival(game.state.value!).score!.wanderers).toBe(2);
			run(game, { ...CHAPTER_3.steps[shows], play: [YOU, 'commitShows', { Fireworks: 1, 'Character Parade': parade }] });
			const G = game.state.value!;
			expect((last.text as (G: ParkState) => string)(G)).toContain(me(G).rating > rival(G).rating ? 'You won' : 'Moonhop Park won');
		}
	expect(CHAPTER_3.steps[act].accepts!({ 's0-0': ['Family'] })).toBe(false);
	expect(CHAPTER_3.steps[shows].accepts!({ Fireworks: 0, 'Character Parade': 12 })).toBe(false);
});

it('lets the player choose any guest and either vision', () => {
	const game = createLocalGame();
	for (const v of game.state.value!.players[YOU].visionsDealt) {
		game.rewind(0);
		expect(game.play(YOU, 'keepVision', v)).toBe(true);
	}
	expect(new Set(game.state.value!.town).size).toBe(4);
});
