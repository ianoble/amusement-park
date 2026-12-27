import { Client } from 'boardgame.io/client';
import { expect } from 'vitest';
import { RIDES } from '../data/gameConfig';
import { actors, gameDef } from './game';
import type { ParkState, PlayerState } from './types';

/** A local game with a test-only `tweak` move for setting up positions. */
export function newGame(seed = 'test', numPlayers = 2, setupData?: Record<string, unknown>) {
	const game = {
		...gameDef.game,
		seed,
		setup: (c: never) => (gameDef.game.setup as unknown as (c: never, s?: Record<string, unknown>) => ParkState)(c, setupData),
		moves: { ...gameDef.game.moves, tweak: ({ G, events }: { G: ParkState; events: { endTurn: (a: { next: string }) => void } }, fn: (G: ParkState) => void) => {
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
	/** Both players run the park until the quarter ends. */
	const finishQuarter = () => {
		while (G().stage === 'play') must(cur(), 'runPark');
	};
	/** Get through an auction with minimum bids from the nominator. */
	const finishAuction = () => {
		while (G().stage === 'auction') {
			const a = G().auction!;
			if (a.lot == null) must(a.nominator, 'nominate', G().lots.findIndex((l) => l.status === 'open' && RIDES[l.ride].minBid <= p(a.nominator).cash!));
			else for (const s of actors(G())) must(s, 'bid', s === a.nominator ? RIDES[G().lots[a.lot].ride].minBid : 0);
		}
	};
	return { G, state, act, must, cur, other, p, tweak, finishQuarter, finishAuction };
}
