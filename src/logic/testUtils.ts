import { Client } from 'boardgame.io/client';
import { expect } from 'vitest';
import { actors, gameDef, mapPicker } from './game';
import { noGuests } from './guests';
import { placedCells, refreshPark } from './park';
import type { MapId } from '../data/gameConfig';
import type { Cell, ParkState, PlayerState } from './types';

/** A park with these paths and rides: [name, row, col, rotation, built]. */
export function park(paths: Cell[], rides: [string, number, number, number?, boolean?][], map?: MapId): PlayerState {
	const p: PlayerState = {
		id: '0', map, cash: 0, week: 0, arrival: 0, lineOrder: null, paths, pathPieces: [], lockedRows: 2, line: noGuests(), circles: [], circleRating: 0, rehearsal: 0, jobs: [], visionsDealt: [], vision: null, held: [], carry: null, rating: 0, showsWon: [],
		rides: rides.map(([ride, row, c, rotation = 0, built = true], i) => ({ uid: String(i), ride, cells: placedCells(ride, { row, col: c, rotation, flipped: false }), built, open: false, rating: 0, income: 0 })),
	};
	refreshPark(p);
	return p;
}

/** A local game with a test-only `tweak` move for setting up positions. */
export function newGame(seed = 'test', numPlayers = 2, keepSetup = false, maps = false) {
	const game = {
		...gameDef.game,
		seed,
		// The local client has no setup options of its own.
		setup: (ctx: Parameters<NonNullable<typeof gameDef.game.setup>>[0]) => gameDef.game.setup!(ctx, { maps }),
		moves: { ...gameDef.game.moves, tweak: ({ G, events }: { G: ParkState; events: { endTurn: (a: { next: string }) => void } }, fn: (G: ParkState) => void) => {
				// A new position starts with a new turn.
				G.acted = null;
				fn(G);
				// The change may alter who acts next.
				if (G.stage === 'play') events.endTurn({ next: actors(G)[0] });
			},
		},
	};
	const client = Client({ game, numPlayers } as unknown as Parameters<typeof Client>[0]);
	client.start();
	const state = () => client.getState()!;
	const G = () => state().G as unknown as ParkState;
	/** A move by a seat; returns whether it was accepted. */
	const act = (seat: string, name: string, ...args: unknown[]) => {
		client.updatePlayerID(seat);
		const before = state()._stateID;
		(client.moves[name] as (...a: unknown[]) => void)(...args);
		return state()._stateID !== before;
	};
	/** A move that has to be accepted, so loops fail instead of spinning. */
	const must = (seat: string, name: string, ...args: unknown[]) => expect(act(seat, name, ...args), `${seat} ${name}`).toBe(true);
	const cur = () => actors(G())[0];
	const other = (s: string) => (s === '0' ? '1' : '0');
	const p = (seat: string): PlayerState => G().players[seat];
	const tweak = (fn: (G: ParkState) => void) => act(cur(), 'tweak', fn);
	/** Everyone rests until the season ends. */
	const finishQuarter = () => {
		while (G().stage === 'play') must(cur(), G().players[cur()].carry ? 'finishBuild' : 'rest');
	};
	/** Get through an auction with nobody bidding. */
	const finishAuction = () => {
		while (G().stage === 'auction') {
			const a = G().auction!;
			if (a.lot == null) must(a.nominator, 'nominate', G().lots.findIndex((l) => l.status === 'open'));
			else for (const s of actors(G())) must(s, 'bid', 0);
		}
	};
	if (!keepSetup) while (mapPicker(G())) must(mapPicker(G())!, 'chooseMap', 'Standard');
	if (!keepSetup) for (const s of actors(G())) must(s, 'keepVision', p(s).visionsDealt[0]);
	return { G, state, act, must, cur, other, p, tweak, finishQuarter, finishAuction };
}
