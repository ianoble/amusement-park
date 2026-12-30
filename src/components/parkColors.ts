import { PLAYER_COLORS, type PlayerColor } from '../logic/types';
import { PARKS } from './theme';

/**
 * A park for every seat, never the same mascot twice. Seats keep the color they picked. When two clash
 * (an old color name for the same park, or two people picking at once), the later seat gets a free one.
 * Goes by seat order, so everyone at the table sees the same parks.
 */
export function parkColors(seats: { id: number; data?: { color?: string } }[]): Record<string, PlayerColor> {
	const colors: Record<string, PlayerColor> = {};
	const used = new Set<string>();
	const give = (id: number, color: PlayerColor) => {
		colors[id] = color;
		used.add(PARKS[color].mascot);
	};
	const inOrder = [...seats].sort((a, b) => a.id - b.id);
	for (const { id, data } of inOrder) {
		const color = data?.color;
		if (color && Object.hasOwn(PARKS, color) && !used.has(PARKS[color as PlayerColor].mascot)) give(id, color as PlayerColor);
	}
	for (const { id } of inOrder) {
		if (!colors[id]) give(id, PLAYER_COLORS.find((c) => !used.has(PARKS[c].mascot)) ?? PLAYER_COLORS[0]);
	}
	return colors;
}

/** The parks nobody at the table has yet. */
export function freeColors(seats: { id: number; name?: string; data?: { color?: string } }[]): PlayerColor[] {
	const taken = new Set(Object.values(parkColors(seats.filter((s) => s.name))).map((c) => PARKS[c].mascot));
	return PLAYER_COLORS.filter((c) => !taken.has(PARKS[c].mascot));
}
