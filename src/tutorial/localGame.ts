import { ref, shallowRef, type Ref } from 'vue';
import { Client } from 'boardgame.io/client';
import type { GuestType, SeasonJobId } from '../data/gameConfig';
import { actors, checkMove, createInitialState, gameDef, stripSecrets } from '../logic/game';
import { tally } from '../logic/guests';
import type { ParkState, PlayerColor } from '../logic/types';

/** What GameView needs to show a game that isn't on the server. */
export interface LocalGame {
	state: Ref<ParkState | undefined>;
	isConnected: Ref<boolean>;
	reconnecting: Ref<boolean>;
	connect: () => void;
	disconnect: () => void;
	move: (name: string, ...args: unknown[]) => void;
	seats: Ref<Record<string, { name: string; color: PlayerColor }>>;
	nameOf: (seat: string | null | undefined) => string;
}
/** One move: who, what and the arguments. */
export type Play = [seat: string, name: string, ...args: unknown[]];

export const YOU = '0';
export const RIVAL = '1';

/** Take these out of the pile, in order. */
export function pull<T>(pile: T[], wanted: T[]): T[] {
	for (const x of wanted) {
		const i = pile.indexOf(x);
		if (i < 0) throw new Error(`The tutorial needs ${String(x)}, which isn't in the game`);
		pile.splice(i, 1);
	}
	return wanted;
}

/** The same cards and guests every time, all from the game's real supply. Piles are dealt from the end. */
function stack(G: ParkState) {
	const [me, rival] = [G.players[YOU], G.players[RIVAL]];
	G.firstPlayer = YOU;
	me.arrival = 2;
	rival.arrival = 1;
	me.visionsDealt = ['Something for Everyone', 'Storybook Park'];
	rival.visionsDealt = ['End to End', 'Full House'];

	const guestPile: GuestType[] = [...G.bag, ...G.town, ...Object.values(G.players).flatMap((p) => (Object.keys(p.line) as GuestType[]).flatMap((t) => Array<GuestType>(p.line[t]).fill(t)))];
	const line = (...guests: GuestType[]) => tally(pull(guestPile, guests));
	me.line = line('Family', 'Thrill', 'Charm');
	rival.line = line('Family', 'Family', 'Water');
	G.town = pull(guestPile, ['Family', 'Thrill', 'Water', 'Charm', 'Family']);
	const nextGuests = pull<GuestType>(guestPile, ['Water', 'Charm']);
	G.bag = [...guestPile, ...nextGuests];

	const pieces = [...G.pathPile, ...G.pathShop];
	G.pathShop = pull(pieces, ['Straight', 'Bend', 'Tee']);
	const nextPiece = pull(pieces, ['Step']);
	G.pathPile = [...pieces, ...nextPiece];

	const jobs = [...G.jobDeck, ...G.seasonJobs];
	G.seasonJobs = pull(jobs, ['trip', 'paint', 'radio'] as SeasonJobId[]);
	const nextJobs = pull(jobs, ['balloons', 'clean'] as SeasonJobId[]);
	G.jobDeck = [...jobs, ...nextJobs];

	const rides = [...G.usedDeck, ...G.lots.map((l) => l.ride)];
	G.lots = pull(rides, ['Pirate Ship', 'Swan Boats', 'Antique Carousel', 'Miniature Railway']).map((ride, i) => ({ ride, hot: i === 3, status: 'open' }));
	G.usedDeck = rides;
	G.shows = ['Stunt Show', 'Character Parade', 'Fireworks'];
	G.log = [{ seat: null, text: `Grand Opening shows: ${G.shows.join(', ')}.` }, { seat: null, text: `Next auction: ${G.lots.map((l) => l.ride).join(', ')}.` }];
	G.record = [];
}

/** A two-player game in this browser, against a rival whose moves are all scripted. */
export function createLocalGame(scene?: (G: ParkState) => void) {
	const state = shallowRef<ParkState>();
	let client: ReturnType<typeof Client>;
	let history: Play[] = [];

	const full = () => client.getState()!.G as unknown as ParkState;
	const sync = () => (state.value = stripSecrets(full(), YOU) as ParkState);

	/** Deal the Scrap Dealer's cards in a fixed order too, once there are any. They're used from the front. */
	function stackDealer(G: ParkState) {
		const cards = [...G.dealerDeck];
		const first = pull(cards, [0, 3, 1, 2, 0]);
		G.dealerDeck = [...first, ...cards];
	}

	/** The walk-ins come in a fixed order as well. The bag is dealt from the end. */
	function stackWalkIns(G: ParkState) {
		const order = pull<GuestType>(G.bag, ['Family', 'Thrill', 'Charm', 'Water', 'Thrill', 'Family', 'Charm', 'Family']);
		G.bag = [...G.bag, ...order.reverse()];
	}
	const ARRANGE: Partial<Record<ParkState['stage'], (G: ParkState) => void>> = { auction: stackDealer, morning: stackWalkIns };

	/** Make a move. Returns true, or why it isn't allowed. */
	function play(...[seat, name, ...args]: Play): true | string {
		const ok = checkMove(full(), seat, name, args);
		if (ok !== true) return ok;
		client.updatePlayerID(seat);
		const before = full().stage;
		(client.moves[name] as (...a: unknown[]) => void)(...args);
		const arrange = full().stage !== before && ARRANGE[full().stage];
		if (arrange) {
			client.updatePlayerID(actors(full())[0]);
			(client.moves.arrange as (fn: (G: ParkState) => void) => void)(arrange);
		}
		history.push([seat, name, ...args]);
		sync();
		return true;
	}
	/** Start from the top of a chapter. */
	function begin(chapter: { scene?: (G: ParkState) => void; before: Play[] }) {
		scene = chapter.scene;
		rewind(0);
		for (const p of chapter.before) play(...p);
	}
	/** Start again, and replay the moves up to this point. */
	function rewind(moves: number) {
		const replay = history.slice(0, moves);
		client?.stop();
		history = [];
		client = Client({
			game: {
				...gameDef.game,
				seed: 'tutorial',
				setup: ({ random }: { random: Parameters<typeof createInitialState>[0] }) => {
					const G = createInitialState(random, 2);
					stack(G);
					scene?.(G);
					return G;
				},
				moves: { ...gameDef.game.moves, arrange: ({ G }: { G: ParkState }, fn: (G: ParkState) => void) => fn(G) },
				// Secrets are stripped here instead, so the script can see the whole game.
				playerView: undefined,
			},
			numPlayers: 2,
			debug: false,
		} as unknown as Parameters<typeof Client>[0]);
		client.start();
		sync();
		for (const p of replay) play(...p);
	}
	rewind(0);

	const seats = ref<Record<string, { name: string; color: PlayerColor }>>({ [YOU]: { name: 'You', color: 'brown' }, [RIVAL]: { name: 'Moonhop Park', color: 'purple' } });
	return {
		state,
		seats,
		nameOf: (seat: string | null | undefined) => (seat == null ? '' : seats.value[seat].name),
		play,
		begin,
		rewind,
		moves: () => history.length,
		actor: () => actors(full())[0],
		stop: () => client.stop(),
	};
}
