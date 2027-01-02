import { ref } from 'vue';
import { Client } from 'boardgame.io/client';
import { SocketIO } from 'boardgame.io/multiplayer';
import { SERVER_URL } from '../config';
import { gameDef } from '../logic/index';
import type { ParkState } from '../logic/types';

/** Final rating by seat. */
export type Scores = Record<string, number>;

const KEY = `bgf:scores:${gameDef.id}`;
const TIMEOUT = 15_000;

function stored(): Record<string, Scores> {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
	} catch {
		return {};
	}
}

/** The match list only has the finishing order, so look at the finished game itself, as a spectator. */
function lookUp(matchID: string): Promise<Scores | null> {
	return new Promise((resolve) => {
		const client = Client({ game: gameDef.game, debug: false, multiplayer: SocketIO({ server: SERVER_URL }), matchID });
		let finished = false;
		const done = (scores: Scores | null) => {
			// Updates can keep coming, even while it stops.
			if (finished) return;
			finished = true;
			clearTimeout(timer);
			client.stop();
			resolve(scores);
		};
		const timer = setTimeout(() => done(null), TIMEOUT);
		client.subscribe((state) => {
			const G = state?.G as ParkState | undefined;
			if (!state?.ctx.gameover || !G?.players) return;
			// Let the client finish this update before stopping it.
			const scores = Object.fromEntries(Object.values(G.players).map((p) => [p.id, p.rating]));
			setTimeout(() => done(scores));
		});
		client.start();
	});
}

/** Final scores of finished games. They never change, so each is looked up once and then remembered. */
export function useFinalScores() {
	const scores = ref(stored());
	const tried = new Set<string>();
	let queue = Promise.resolve();

	/** Looks them up one at a time, in this order. */
	function load(matchIDs: string[]) {
		for (const id of matchIDs) {
			if (scores.value[id] || tried.has(id)) continue;
			tried.add(id);
			queue = queue.then(async () => {
				const found = await lookUp(id);
				if (!found) return;
				scores.value = { ...scores.value, [id]: found };
				localStorage.setItem(KEY, JSON.stringify(scores.value));
			});
		}
	}
	return { scores, load };
}
