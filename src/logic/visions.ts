/** How a park's layout measures up to a vision. Visions about seated guests are checked in guests.ts. */
import { CONFIG, isRide, GUEST_TYPES, RIDES, VISIONS, type Vision } from '../data/gameConfig';
import { cellKey, neighbours } from './park';
import type { PlacedRide, PlayerState } from './types';

export const visionOf = (p: Pick<PlayerState, 'vision'>) => VISIONS.find((v) => v.name === p.vision);

const real = (r: PlacedRide) => isRide(RIDES[r.ride].type);

/** The rides, not stalls or scenery, that share an edge with each of these. */
function touching(rides: PlacedRide[]): Map<PlacedRide, Set<PlacedRide>> {
	const owner = new Map(rides.filter(real).flatMap((r) => r.cells.map((c) => [cellKey(...c), r] as const)));
	return new Map(rides.map((r) => [r, new Set(r.cells.flatMap(neighbours).flatMap((c) => owner.get(cellKey(...c)) ?? []).filter((o) => o !== r))]));
}

/** The most rides of one color joined edge to edge. */
export function biggestGroup(rides: PlacedRide[]): number {
	const beside = touching(rides);
	const seen = new Set<PlacedRide>();
	let best = 0;
	for (const first of rides) {
		if (!real(first) || seen.has(first)) continue;
		const group = [first];
		seen.add(first);
		for (const r of group)
			for (const o of beside.get(r)!) {
				if (seen.has(o) || RIDES[o.ride].type !== RIDES[first.ride].type) continue;
				seen.add(o);
				group.push(o);
			}
		best = Math.max(best, group.length);
	}
	return best;
}

/** How many of the park's four outside edges rides reach. */
export function edgesReached(rides: PlacedRide[]): number {
	const cells = rides.filter(real).flatMap((r) => r.cells);
	return [cells.some(([r]) => r === 0), cells.some(([r]) => r === CONFIG.gridRows - 1), cells.some(([, c]) => c === 0), cells.some(([, c]) => c === CONFIG.gridCols - 1)].filter(Boolean).length;
}

/** For each stall, how many rides it touches. */
const stallNeighbours = (rides: PlacedRide[]) => [...touching(rides)].filter(([r]) => RIDES[r.ride].type === 'Stall').map(([, beside]) => beside.size);
const oneSeaters = (rides: PlacedRide[]) => rides.filter((r) => RIDES[r.ride].seats === 1).length;
const covered = (rides: PlacedRide[]) => rides.reduce((n, r) => n + r.cells.length, 0);

/** Whether the layout achieves a vision, or null if the vision is about seated guests. Only open rides and stalls count, and finished scenery for the squares it covers. */
export function layoutMeets(p: PlayerState, v: Vision): boolean | null {
	const open = p.rides.filter((r) => r.open);
	if (v.sameColorGroup) return biggestGroup(open) >= v.sameColorGroup;
	if (v.edges) return edgesReached(open) >= v.edges;
	if (v.busyStalls) return stallNeighbours(open).filter((n) => n >= v.busyStalls!.rides).length >= v.busyStalls.stalls;
	if (v.oneSeaters) return oneSeaters(open) >= v.oneSeaters;
	if (v.covered) return covered(open) >= v.covered;
	return null;
}

/** For bots: how far along the player's vision is, from 0 to 1. Rides still being built count. */
export function visionProgress(p: PlayerState): number {
	const v = visionOf(p);
	if (!v) return 0;
	const rides = p.rides.filter((r) => r.open || !r.built);
	const share = (n: number, needed: number) => Math.min(1, Math.max(0, n) / needed);
	const seats = (type?: string) => rides.reduce((n, r) => n + (!type || RIDES[r.ride].type === type ? RIDES[r.ride].seats : 0), 0);
	if (v.matching) return share(seats(v.matching.type), v.matching.needed);
	if (v.usedRides) return share(rides.filter((r) => RIDES[r.ride].used).length, v.usedRides);
	if (v.everyColor) return share(GUEST_TYPES.filter((t) => seats(t)).length, GUEST_TYPES.length);
	if (v.fullSeats) return share(seats(), v.fullSeats);
	// A single ride is no start on a group.
	if (v.sameColorGroup) return share(biggestGroup(rides) - 1, v.sameColorGroup - 1);
	if (v.edges) return share(edgesReached(rides), v.edges);
	if (v.busyStalls) {
		const { stalls, rides: needed } = v.busyStalls;
		const best = stallNeighbours(rides).sort((a, b) => b - a).slice(0, stalls);
		return best.reduce((n, x) => n + (x >= needed ? 1 : x ? 0.3 : 0), 0) / stalls;
	}
	if (v.oneSeaters) return share(oneSeaters(rides), v.oneSeaters);
	return share(covered(rides), v.covered!);
}

/** For bots: the share of the player's vision that winning this ride could add. */
export function visionShare(p: PlayerState, ride: string): number {
	const v = visionOf(p);
	if (!v || visionProgress(p) >= 1) return 0;
	const def = RIDES[ride];
	const has = p.rides.some((r) => RIDES[r.ride].type === def.type);
	if (v.matching) return def.type === v.matching.type ? def.seats / v.matching.needed : 0;
	if (v.usedRides) return 1 / v.usedRides;
	if (v.everyColor) return has ? 0 : 1 / GUEST_TYPES.length;
	if (v.fullSeats) return def.seats / v.fullSeats;
	if (v.sameColorGroup) return has ? 1 / v.sameColorGroup : 0;
	if (v.oneSeaters) return def.seats === 1 ? 1 / v.oneSeaters : 0;
	if (v.covered) return def.shape.join('').replaceAll('.', '').length / v.covered;
	return 0;
}
