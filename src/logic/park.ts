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

type Park = Pick<PlayerState, 'rides' | 'paths'>;

export function occupied(park: Park): Set<string> {
	return new Set([...park.paths, ...park.rides.flatMap((r) => r.cells)].map(([r, c]) => cellKey(r, c)));
}

/** true, or why these squares can't be built on. */
export function checkCells(park: Park, cells: Cell[]): true | string {
	const taken = occupied(park);
	for (const [r, c] of cells) {
		if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= CONFIG.gridRows || c >= CONFIG.gridCols) return "That doesn't fit in the park";
		if (r < CONFIG.lockedBackRows) return 'The back rows are locked';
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
		r.rating = r.open ? def.rating + (beside ? def.beside!.rating : 0) : 0;
		r.income = r.open ? def.income : 0;
	}
	p.income = p.rides.reduce((n, r) => n + r.income, 0);
	p.rating = p.rides.reduce((n, r) => n + r.rating, 0) + p.showsWon.length * CONFIG.showRating;
}

export function openRides(p: PlayerState, type: RideType): number {
	return p.rides.filter((r) => r.open && RIDES[r.ride].type === type).length;
}

/** What the park would look like with extra pieces finished (for previews and the bot). */
export function previewPark(p: PlayerState, add: { ride?: string; cells: Cell[] }): PlayerState {
	const copy: PlayerState = {
		...p,
		paths: [...p.paths, ...(add.ride ? [] : add.cells)],
		rides: p.rides.map((r) => ({ ...r })),
	};
	if (add.ride) copy.rides.push({ uid: 'preview', ride: add.ride, cells: add.cells, built: true, open: false, rating: 0, income: 0 });
	refreshPark(copy);
	return copy;
}
