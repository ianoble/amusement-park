/** Park geometry: shapes, placement, gate connection, and what each ride is worth. */
import { CONFIG, RIDES, type RideDef, type RideType } from '../data/gameConfig';
import type { Cell, Placement, PlayerState } from './types';

export const cellKey = (r: number, c: number) => `${r},${c}`;

/** A ride's squares after flipping (left-right) and then turning clockwise, from [0, 0]. */
export function shapeCells(shape: string[], rotation: number, flipped: boolean): Cell[] {
	let cells: Cell[] = [];
	shape.forEach((line, r) => [...line].forEach((ch, c) => ch === 'X' && cells.push([r, c])));
	if (flipped) cells = cells.map(([r, c]) => [r, -c]);
	for (let i = 0; i < ((rotation % 4) + 4) % 4; i++) cells = cells.map(([r, c]) => [c, -r]);
	const minR = Math.min(...cells.map(([r]) => r));
	const minC = Math.min(...cells.map(([, c]) => c));
	return cells.map(([r, c]) => [r - minR, c - minC]);
}

export function placedCells(ride: string, p: Placement): Cell[] {
	return shapeCells(RIDES[ride].shape, p.rotation, p.flipped).map(([r, c]) => [r + p.row, c + p.col]);
}

type Park = Pick<PlayerState, 'rides' | 'paths' | 'lockedRows'>;

export const lockedRows = (park: Park) => park.lockedRows ?? CONFIG.lockedBackRows;

export function occupied(park: Park): Set<string> {
	return new Set([...park.paths, ...park.rides.flatMap((r) => r.cells)].map(([r, c]) => cellKey(r, c)));
}

/** true, or why these squares can't be built on. */
export function checkCells(park: Park, cells: Cell[]): true | string {
	const taken = occupied(park);
	for (const [r, c] of cells) {
		if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= CONFIG.gridRows || c >= CONFIG.gridCols) return "That doesn't fit in the park";
		if (r < lockedRows(park)) return 'That row is still locked';
		if (taken.has(cellKey(r, c))) return 'That overlaps something already there';
	}
	return true;
}

export const isGate = (r: number, c: number) => r === CONFIG.gridRows - 1 && CONFIG.gateCols.includes(c);

export const neighbours = ([r, c]: Cell): Cell[] => [
	[r - 1, c],
	[r + 1, c],
	[r, c - 1],
	[r, c + 1],
];

/** Path squares (and finished rides that count as path) joined edge to edge to the gate. */
export function connectedPaths(park: Park): Set<string> {
	const path = new Map<string, Cell>();
	for (const cell of park.paths) path.set(cellKey(...cell), cell);
	for (const r of park.rides) if (r.built && RIDES[r.ride].countsAsPath) for (const cell of r.cells) path.set(cellKey(...cell), cell);
	const seen = new Set<string>();
	const queue = [...path.values()].filter(([r, c]) => isGate(r, c));
	queue.forEach((c) => seen.add(cellKey(...c)));
	while (queue.length) {
		for (const n of neighbours(queue.pop()!)) {
			const k = cellKey(...n);
			if (path.has(k) && !seen.has(k)) {
				seen.add(k);
				queue.push(n);
			}
		}
	}
	return seen;
}

function meetsBeside(def: RideDef, other: RideDef): boolean {
	return !!def.beside && (def.beside.type ? other.type === def.beside.type : other.name === def.beside.ride);
}

/** Recompute which rides are open, and the player's income and rating. */
export function refreshPark(p: PlayerState): void {
	const connected = connectedPaths(p);
	const owner = new Map<string, string>();
	for (const r of p.rides) if (r.built) for (const cell of r.cells) owner.set(cellKey(...cell), r.uid);

	for (const r of p.rides) {
		const def = RIDES[r.ride];
		const edge = r.cells.flatMap(neighbours).map((c) => cellKey(...c));
		r.open =
			r.built && (!!def.noPath || edge.some((k) => connected.has(k)) || (!!def.countsAsPath && r.cells.some((c) => connected.has(cellKey(...c)))));
		// Quirks look at any finished neighbour, open or not, and apply once.
		const beside = p.rides.some((o) => o.uid !== r.uid && o.built && meetsBeside(def, RIDES[o.ride]) && edge.some((k) => owner.get(k) === o.uid));
		r.rating = r.open ? def.rating + (beside ? def.beside!.rating : 0) + (def.backRow && r.cells.some(([row]) => row === 0) ? def.backRow : 0) : 0;
		r.income = r.open ? def.income : 0;
	}
	p.income = p.rides.reduce((n, r) => n + r.income, 0);
	p.rating = p.rides.reduce((n, r) => n + r.rating, 0) + p.showsWon.length * CONFIG.showRating + (p.fullPark ?? 0);
}

/**
 * Squares that still count as empty: anything without a finished ride or stall (open or not),
 * locked rows, and paths that don't both reach the gate and touch an open ride or stall, so
 * paving gaps doesn't fill a park.
 */
export function emptySquares(p: PlayerState): number {
	const covered = new Set(p.rides.filter((r) => r.built).flatMap((r) => r.cells.map((c) => cellKey(...c))));
	const besideOpen = new Set(p.rides.filter((r) => r.open).flatMap((r) => r.cells.flatMap(neighbours).map((c) => cellKey(...c))));
	const connected = connectedPaths(p);
	for (const c of p.paths) if (besideOpen.has(cellKey(...c)) && connected.has(cellKey(...c))) covered.add(cellKey(...c));
	return CONFIG.gridRows * CONFIG.gridCols - covered.size;
}

export function fullParkRating(empty: number): number {
	return Math.max(0, ...CONFIG.fullPark.filter((t) => empty <= t.maxEmpty).map((t) => t.rating));
}

export function openRides(p: PlayerState, type: RideType): number {
	return p.rides.filter((r) => r.open && RIDES[r.ride].type === type).length;
}

/** true, or why these squares can't be demolished: one whole stall, or a few path squares. */
export function checkDemolish(park: Park, cells: Cell[]): true | string {
	const keys = new Set(cells.map((c) => cellKey(...c)));
	const ride = park.rides.find((r) => r.cells.some((c) => keys.has(cellKey(...c))));
	if (ride) {
		if (RIDES[ride.ride].type !== 'Stall') return "Rides can't be demolished, only stalls and paths";
		return ride.cells.length === keys.size && ride.cells.every((c) => keys.has(cellKey(...c))) ? true : 'Demolish one stall, or paths, at a time';
	}
	const paths = new Set(park.paths.map((c) => cellKey(...c)));
	if (![...keys].every((k) => paths.has(k))) return 'There is nothing to demolish there';
	return keys.size <= CONFIG.pathsPerAction ? true : `At most ${CONFIG.pathsPerAction} path squares`;
}

/** Take away the stall or paths on these squares. */
export function demolish(p: PlayerState, cells: Cell[]): void {
	const keys = new Set(cells.map((c) => cellKey(...c)));
	p.paths = p.paths.filter((c) => !keys.has(cellKey(...c)));
	p.rides = p.rides.filter((r) => !r.cells.some((c) => keys.has(cellKey(...c))));
	refreshPark(p);
}

/**
 * Fewest new path squares it takes to bring each square onto a path from the gate.
 * Squares missing from the map can't be reached at all. Locked rows can still be bought, so they count as open ground.
 */
export function pathsNeeded(park: Park): Map<string, number> {
	const free = new Set(park.paths.map((c) => cellKey(...c)));
	const blocked = new Set<string>();
	for (const r of park.rides) for (const c of r.cells) (RIDES[r.ride].countsAsPath ? free : blocked).add(cellKey(...c));
	const cost = new Map<string, number>();
	let layer: Cell[] = CONFIG.gateCols.map((c): Cell => [CONFIG.gridRows - 1, c]);
	// Each pass settles every square that takes `n` new squares, then queues those that take one more.
	const dear: Cell[][] = [[]];
	for (let n = 0; n < dear.length; n++) {
		layer = [...layer, ...dear[n]];
		while (layer.length) {
			const cell = layer.pop()!;
			const k = cellKey(...cell);
			const [r, c] = cell;
			if (cost.has(k) || blocked.has(k) || r < 0 || c < 0 || r >= CONFIG.gridRows || c >= CONFIG.gridCols) continue;
			// Arriving on bare ground costs a square; `dear[n]` entries have already paid.
			if (!free.has(k) && !dear[n].includes(cell)) {
				(dear[n + 1] ??= []).push(cell);
				continue;
			}
			cost.set(k, n);
			layer.push(...neighbours(cell));
		}
	}
	return cost;
}

/** Gaps up to this size are only good for a stall, which fills them without a path. */
const STALL_GAP = 2;

/** Why finishing this piece would hurt: it blocks a closed ride or stray path, or walls off ground. */
export function blockWarnings(p: PlayerState, add: { ride: string; cells: Cell[] }): string[] {
	const after = previewPark(p, add);
	const [was, now] = [pathsNeeded(p), pathsNeeded(after)];
	const reach = (cost: Map<string, number>, cells: Cell[]) => Math.min(...cells.map((c) => cost.get(cellKey(...c)) ?? Infinity));
	const out: string[] = [];
	const say = (name: string, cells: Cell[]) => {
		const n = reach(now, cells);
		if (n <= reach(was, cells)) return;
		out.push(n === Infinity ? `No path could ever reach ${name}.` : `${name[0].toUpperCase()}${name.slice(1)} would then need ${n} path square${n === 1 ? '' : 's'} to reach the gate.`);
	};
	for (const r of p.rides) if (!r.open && !RIDES[r.ride].noPath && !after.rides.find((o) => o.uid === r.uid)!.open) say(`the ${r.ride}`, r.cells.flatMap(neighbours));
	const placed = after.rides[after.rides.length - 1];
	if (!placed.open && reach(now, placed.cells.flatMap(neighbours)) === Infinity) out.push(`No path could ever reach this ${add.ride}.`);
	const stray = p.paths.filter((c) => reach(was, [c]) > 0 && reach(now, [c]) > reach(was, [c]));
	if (!out.length && stray.length) say('your unconnected path', [stray[0]]);
	const taken = occupied(after);
	let sealed = 0;
	for (const k of was.keys()) if (!now.has(k) && !taken.has(k)) sealed++;
	if (sealed > STALL_GAP) out.push(`It seals off ${sealed} empty squares from the gate.`);
	return out;
}

/** What the park would look like with extra pieces finished (for previews and the bot). */
export function previewPark(p: PlayerState, add: { ride?: string; cells: Cell[]; demolish?: boolean }): PlayerState {
	const copy: PlayerState = {
		...p,
		paths: [...p.paths, ...(add.ride || add.demolish ? [] : add.cells)],
		rides: p.rides.map((r) => ({ ...r })),
	};
	if (add.demolish) {
		demolish(copy, add.cells);
		return copy;
	}
	if (add.ride) copy.rides.push({ uid: 'preview', ride: add.ride, cells: add.cells, built: true, open: false, rating: 0, income: 0 });
	refreshPark(copy);
	return copy;
}
