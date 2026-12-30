import { onUnmounted, ref, watch, type Ref } from 'vue';
import { SERVER_URL } from '../config';
import { parkColors } from '../components/parkColors';
import { gameDef, type PlayerColor } from '../logic/index';

export interface MatchSeat {
	id: string;
	name: string | null;
	/** Its park: the one picked in the lobby, unless an earlier seat already has it. */
	color: PlayerColor;
}

/**
 * Seat names and lobby colours come from the match metadata (not game state),
 * so fetch them from the server. Polls until every seat has a name.
 */
export function useMatchPlayers(matchID: Ref<string>) {
	const seats = ref<Record<string, MatchSeat>>({});
	let timer: ReturnType<typeof setTimeout> | null = null;

	async function load() {
		try {
			const res = await fetch(`${SERVER_URL}/games/${gameDef.id}/${matchID.value}`);
			if (!res.ok) throw new Error();
			const data = (await res.json()) as { players?: { id: number; name?: string; data?: { color?: string } }[] };
			const next: Record<string, MatchSeat> = {};
			const colors = parkColors(data.players ?? []);
			for (const p of data.players ?? []) next[String(p.id)] = { id: String(p.id), name: p.name ?? null, color: colors[p.id] };
			seats.value = next;
			if (Object.values(next).some((s) => !s.name)) schedule(4000);
		} catch {
			schedule(5000);
		}
	}

	function schedule(ms: number) {
		if (timer) clearTimeout(timer);
		timer = setTimeout(load, ms);
	}

	watch(matchID, load, { immediate: true });
	onUnmounted(() => timer && clearTimeout(timer));

	const nameOf = (seat: string | null | undefined) => (seat == null ? '' : seats.value[seat]?.name ?? `Player ${Number(seat) + 1}`);

	return { seats, nameOf };
}
