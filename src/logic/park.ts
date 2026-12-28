/** Park geometry: shapes, placement, gate connection, and what each ride is worth. */
import { CONFIG, LANDMARK_RATING, MAPS, OLD_RIDE, PATH_PIECES, RIDES, SEASON_JOB, STALL_CASH, type Circle, type MapId, type RideDef, type RideType } from '../data/gameConfig';
import type { Cell, PlacedRide, Placement, PlayerState } from './types';

export const cellKey = (r: number, c: number) => `${r},${c}`;

type OnMap = Pick<PlayerState, 'map'>;
export const mapOf = (park: OnMap) => MAPS[park.map ?? 'Standard'];

const keysOf = (cells: Cell[]) => new Set(cells.map((c) => cellKey(...c)));
const LAND = Object.fromEntries(
	Object.entries(MAPS).map(([id, m]) => [
		id,
		{
			names: new Map(m.landmarks.flatMap((l) => l.cells.map((c) => [cellKey(...c), l.name] as const))),
			gate: keysOf(m.gates.flat()),
			docks: keysOf(m.docks ?? []),
			lake: keysOf(m.docks ? m.landmarks.filter((l) => l.name === 'Lake').flatMap((l) => l.cells) : []),
		},
	]),
) as Record<MapId, { names: Map<string, string>; gate: Set<string>; docks: Set<string>; lake: Set<string> }>;
const land = (park: OnMap) => LAND[park.map ?? 'Standard'];

/** Landmark name by square. Nothing can ever be placed on these. */
export const landmarkAt = (park: OnMap) => land(park).names;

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

/** Water squares this ride could be built on, if it can float. */
export function openWater(park: Pick<PlayerState, 'rides' | 'map'>, ride: string): Set<string> {
	if (!RIDES[ride].onWater) return new Set();
	const water = keysOf(mapOf(park).landmarks.filter((l) => l.boosts === 'Water').flatMap((l) => l.cells));
	for (const r of park.rides) for (const c of r.cells) water.delete(cellKey(...c));
	return water;
}

export const pathPiece = (name: string) => PATH_PIECES.find((p) => p.name === name);
export function pieceCells(name: string, p: Placement): Cell[] {
	return shapeCells(pathPiece(name)!.shape, p.rotation, p.flipped).map(([r, c]) => [r + p.row, c + p.col]);
}

type Park = Pick<PlayerState, 'rides' | 'paths' | 'pathPieces' | 'lockedRows' | 'map'>;

export const lockedRows = (park: Park) => park.lockedRows;

/** Squares that can't be built on: landmarks and everything already placed. */
export function occupied(park: Park): Set<string> {
	return new Set([...landmarkAt(park).keys(), ...[...park.paths, ...park.rides.flatMap((r) => r.cells)].map(([r, c]) => cellKey(r, c))]);
}

/** Your rides that a used ride on these squares would have to replace. New rides and stalls can't replace anything. */
export function overlappedRides(park: Pick<PlayerState, 'rides' | 'renovating'>, ride: string, cells: Cell[]): PlacedRide[] {
	if (!RIDES[ride].used && (!park.renovating || RIDES[ride].type === 'Stall')) return [];
	const keys = new Set(cells.map((c) => cellKey(...c)));
	return park.rides.filter((r) => RIDES[r.ride].type !== 'Stall' && r.cells.some((c) => keys.has(cellKey(...c))));
}

/** true, or why this ride can't go on these squares. A used ride may replace one ride it overlaps. */
export function checkRide(p: PlayerState, ride: string, cells: Cell[]): true | string {
	const [old, another] = overlappedRides(p, ride, cells);
	if (another) return 'It can only replace 1 ride';
	if (old && [p.staffed, p.extraSeat].includes(old.uid)) return `The ${old.ride} has a winter job marker, so it can't be replaced`;
	const without = old ? { ...p, rides: p.rides.filter((r) => r !== old) } : p;
	return checkCells(without, cells, false, openWater(without, ride));
}

/** true, or why these squares can't be built on. `path` skips the rule that keeps the gate open; `water` lists landmark squares that are fine here. */
export function checkCells(park: Park, cells: Cell[], path = false, water = new Set<string>()): true | string {
	const taken = occupied(park);
	for (const [r, c] of cells) {
		if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= CONFIG.gridRows || c >= CONFIG.gridCols) return "That doesn't fit in the park";
		if (r < lockedRows(park)) return 'That row is still locked';
		if (water.has(cellKey(r, c))) continue;
		const landmark = landmarkAt(park).get(cellKey(r, c));
		if (landmark) return `The ${landmark.toLowerCase()} can't be built on`;
		if (taken.has(cellKey(r, c))) return 'That overlaps something already there';
	}
	if (!path) {
		const covered = keysOf([...park.rides.flatMap((r) => r.cells), ...cells]);
		if (mapOf(park).gates.some((gate) => gate.every((c) => covered.has(cellKey(...c))))) return 'That would cover the whole gate. Leave a square for a path';
	}
	return true;
}

/** true, or why path can't be laid on these squares. */
export function checkPath(park: Park, cells: Cell[]): true | string {
	const fits = checkCells(park, cells, true);
	if (fits !== true) return fits;
	const path = new Set([...park.paths, ...cells].map((c) => cellKey(...c)));
	const run = (r: number, c: number, dr: number, dc: number): number => (path.has(cellKey(r, c)) ? 1 + run(r + dr, c + dc, dr, dc) : 0);
	const long = cells.some(([r, c]) => run(r, c, 1, 0) + run(r - 1, c, -1, 0) > CONFIG.maxPathRun || run(r, c, 0, 1) + run(r, c - 1, 0, -1) > CONFIG.maxPathRun);
	return long ? `No more than ${CONFIG.maxPathRun} path squares in a row` : true;
}

export const isGate = (park: OnMap, r: number, c: number) => land(park).gate.has(cellKey(r, c));

export const neighbours = ([r, c]: Cell): Cell[] => [
	[r - 1, c],
	[r + 1, c],
	[r, c - 1],
	[r, c + 1],
];

/** Boats only leave from a dock, but they stop anywhere on the shore. */
const canStep = ({ docks, lake }: { docks: Set<string>; lake: Set<string> }, from: string, to: string) => !lake.has(to) || docks.has(from) || lake.has(from);

/** Path squares (and finished rides that count as path) joined edge to edge to a gate, with the lake too once the ferry runs. */
export function connectedPaths(park: Park, gate: Set<string> = land(park).gate): Set<string> {
	const here = land(park);
	const path = new Map<string, Cell>();
	for (const cell of park.paths) path.set(cellKey(...cell), cell);
	for (const r of park.rides) if (r.built && RIDES[r.ride].countsAsPath) for (const cell of r.cells) path.set(cellKey(...cell), cell);
	const seen = new Set<string>();
	const queue = [...path.values()].filter((c) => gate.has(cellKey(...c)));
	queue.forEach((c) => seen.add(cellKey(...c)));
	while (queue.length) {
		const at = queue.pop()!;
		for (const n of neighbours(at)) {
			const k = cellKey(...n);
			if ((path.has(k) || here.lake.has(k)) && canStep(here, cellKey(...at), k) && !seen.has(k)) {
				seen.add(k);
				queue.push(n);
			}
		}
	}
	return seen;
}

/** A path reaches a dock, so the whole lake counts as path. */
export const ferryRuns = (park: Park) => {
	const [water] = land(park).lake;
	return !!water && connectedPaths(park).has(water);
};

/** Whether one unbroken path joins every gate. */
function gatesJoined(park: Park): boolean {
	const [first, ...others] = mapOf(park).gates;
	const reached = connectedPaths(park, keysOf(first));
	return others.every((gate) => gate.some((c) => reached.has(cellKey(...c))));
}

function meetsBeside(def: RideDef, other: RideDef): boolean {
	if (def.beside?.used) return other.used;
	return !!def.beside && (def.beside.type ? other.type === def.beside.type : other.name === def.beside.ride);
}

/** Circles these squares would gain a player who places a ride or stall there. */
export function newCircles(p: Pick<PlayerState, 'circles' | 'map'>, cells: Cell[]): Circle[] {
	const keys = new Set(cells.map((c) => cellKey(...c)));
	return mapOf(p).circles.filter(({ cell }) => keys.has(cellKey(...cell)) && !p.circles.includes(cellKey(...cell)));
}

/** Something that isn't path stands in the hole in this ring of squares. */
function middleFilled(cells: Cell[], filled: (key: string) => boolean): boolean {
	const own = keysOf(cells);
	return cells.flatMap(neighbours).some((c) => !own.has(cellKey(...c)) && neighbours(c).every((n) => own.has(cellKey(...n))) && filled(cellKey(...c)));
}

const besideLandmark = (edge: Set<string>, cells: Cell[]) => cells.some((c) => edge.has(cellKey(...c)));

/** Recompute which rides are open, what each one pays, and the player's rating. Not for use once the Grand Opening starts. */
export function refreshPark(p: PlayerState): void {
	// A mascot waits at the start of the path, and goes back there if its square is demolished.
	if (!p.mascot || !p.paths.some((c) => cellKey(...c) === cellKey(...p.mascot!))) p.mascot = p.paths[0] && [...p.paths[0]];
	const { landmarks: marks, street, highGround } = mapOf(p);
	const connected = connectedPaths(p);
	const owner = new Map<string, string>();
	for (const r of p.rides) if (r.built) for (const cell of r.cells) owner.set(cellKey(...cell), r.uid);

	const edges = new Map(p.rides.map((r) => [r.uid, new Set(r.cells.flatMap(neighbours).map((c) => cellKey(...c)))]));
	for (const r of p.rides) {
		const def = RIDES[r.ride];
		const edge = edges.get(r.uid)!;
		r.open = r.built && (!!def.noPath || [...edge].some((k) => connected.has(k)) || (!!def.countsAsPath && r.cells.some((c) => connected.has(cellKey(...c)))));
		// Quirks look at any finished neighbour, open or not, and apply once.
		const beside = p.rides.some((o) => o.uid !== r.uid && o.built && meetsBeside(def, RIDES[o.ride]) && [...edge].some((k) => owner.get(k) === o.uid));
		const landmarks = marks.filter((l) => l.boosts === def.type && besideLandmark(edge, l.cells)).length * LANDMARK_RATING;
		const high = highGround && def.type !== 'Stall' && r.cells.every(([row]) => row < highGround.ridge) ? highGround.rating : 0;
		const trees = def.besideTree && marks.some((l) => l.name === 'Tree' && besideLandmark(edge, l.cells)) ? def.besideTree : 0;
		const middle = def.middle && middleFilled(r.cells, (k) => owner.has(k) || landmarkAt(p).get(k) === 'Tree') ? def.middle : 0;
		const paint = (p.painted ?? []).includes(r.uid) ? SEASON_JOB.paint : 0;
		r.rating = r.open ? def.rating + paint + trees + middle + landmarks + high + (beside ? def.beside!.rating : 0) + (def.backRow && r.cells.some(([row]) => row === 0) ? def.backRow : 0) : 0;
	}
	for (const r of p.rides) {
		const def = RIDES[r.ride];
		const edge = edges.get(r.uid)!;
		if (def.type === 'Stall') r.income = r.open ? STALL_CASH * p.rides.filter((o) => o.open && RIDES[o.ride].type !== 'Stall' && o.cells.some((c) => edge.has(cellKey(...c)))).length : 0;
		else r.income = r.open ? def.income + marks.reduce((n, l) => n + (l.previewCash && besideLandmark(edge, l.cells) ? l.previewCash : 0), 0) : 0;
	}
	if (street && !p.linked && gatesJoined(p)) {
		p.linked = true;
		p.circleRating += street;
	}
	p.rating = p.rides.reduce((n, r) => n + r.rating, 0) + p.circleRating;
}

/** Put down whatever the player's map starts with. */
export function startPark(p: PlayerState): void {
	const { start } = mapOf(p);
	if (!start) return;
	p.paths = start.paths.map(([r, c]): Cell => [r, c]);
	p.rides = [{ uid: 'old', ride: OLD_RIDE.worn, cells: start.ride.map(([r, c]): Cell => [r, c]), built: true, open: false, rating: 0, income: 0 }];
	refreshPark(p);
}

/** The old ride, while there's still a choice to make about it. */
export const wornRide = (p: Pick<PlayerState, 'rides'>) => p.rides.find((r) => r.ride === OLD_RIDE.worn);

/** Open rides of a type, as shows count them. */
export function openRides(p: PlayerState, type: RideType): number {
	return p.rides.filter((r) => r.open && RIDES[r.ride].type === type).reduce((n, r) => n + (RIDES[r.ride].showCount ?? 1), 0);
}

/** true, or why these squares can't be demolished: one whole stall, one whole path piece, or a few loose squares. */
export function checkDemolish(park: Park, cells: Cell[]): true | string {
	const keys = new Set(cells.map((c) => cellKey(...c)));
	const ride = park.rides.find((r) => r.cells.some((c) => keys.has(cellKey(...c))));
	if (ride) {
		if (RIDES[ride.ride].type !== 'Stall') return "Rides can't be demolished, only stalls and paths";
		return ride.cells.length === keys.size && ride.cells.every((c) => keys.has(cellKey(...c))) ? true : 'Demolish one stall, or paths, at a time';
	}
	const paths = new Set(park.paths.map((c) => cellKey(...c)));
	if (![...keys].every((k) => paths.has(k))) return 'There is nothing to demolish there';
	const piece = park.pathPieces.find((p) => p.cells.some((c) => keys.has(cellKey(...c))));
	if (piece) return piece.cells.length === keys.size && piece.cells.every((c) => keys.has(cellKey(...c))) ? true : 'Demolish one whole path piece, or loose squares, at a time';
	return keys.size <= CONFIG.demolishLoose ? true : `At most ${CONFIG.demolishLoose} loose squares`;
}

/** Take away the stall or paths on these squares. */
export function demolish(p: PlayerState, cells: Cell[]): void {
	const keys = new Set(cells.map((c) => cellKey(...c)));
	p.paths = p.paths.filter((c) => !keys.has(cellKey(...c)));
	p.pathPieces = p.pathPieces.filter((x) => !x.cells.some((c) => keys.has(cellKey(...c))));
	p.rides = p.rides.filter((r) => !r.cells.some((c) => keys.has(cellKey(...c))));
	refreshPark(p);
}

/**
 * Fewest new path squares it takes to bring each square onto a path from the gate.
 * Squares missing from the map can't be reached at all. Locked rows can still be cleared, so they count as open ground.
 */
export function pathsNeeded(park: Park): Map<string, number> {
	const free = new Set(park.paths.map((c) => cellKey(...c)));
	const here = land(park);
	const blocked = new Set<string>(here.names.keys());
	for (const k of here.lake) {
		blocked.delete(k);
		free.add(k);
	}
	for (const r of park.rides) for (const c of r.cells) if (!here.lake.has(cellKey(...c))) (RIDES[r.ride].countsAsPath ? free : blocked).add(cellKey(...c));
	const cost = new Map<string, number>();
	let layer: Cell[] = mapOf(park).gates.flat();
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
			layer.push(...neighbours(cell).filter((n) => canStep(here, k, cellKey(...n))));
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
	for (const r of p.rides) if (!r.open && !RIDES[r.ride].noPath && after.rides.find((o) => o.uid === r.uid)?.open === false) say(`the ${r.ride}`, r.cells.flatMap(neighbours));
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

/** Path squares a mascot can walk to, its own included. */
export function mascotReach(p: PlayerState, steps = Infinity): Cell[] {
	if (!p.mascot) return [];
	const path = new Map(p.paths.map((c) => [cellKey(...c), c]));
	const seen = new Set([cellKey(...p.mascot)]);
	let edge: Cell[] = [p.mascot];
	const out = [...edge];
	for (let i = 0; i < steps && edge.length; i++) {
		edge = edge.flatMap(neighbours).filter((c) => path.has(cellKey(...c)) && !seen.has(cellKey(...c)) && seen.add(cellKey(...c)));
		out.push(...edge);
	}
	return out;
}
/** Open rides beside a path square. Stalls don't count. */
export function ridesBeside(p: PlayerState, at: Cell | undefined): PlacedRide[] {
	const edge = new Set((at ? neighbours(at) : []).map((c) => cellKey(...c)));
	return p.rides.filter((r) => r.open && RIDES[r.ride].type !== 'Stall' && r.cells.some((c) => edge.has(cellKey(...c))));
}

/** Open rides beside this square that the mascot hasn't visited this season. */
export const newVisits = (p: PlayerState, at: Cell | undefined) => ridesBeside(p, at).filter((r) => !p.visited?.includes(r.uid));

/** Where a mascot does best to walk: the most tips, or else closer to the next ones. Stays put if there's nothing left to visit. */
export function bestWalk(p: PlayerState): Cell | undefined {
	const reach = mascotReach(p, CONFIG.mascotSteps);
	const [best] = reach.map((c) => ({ c, n: newVisits(p, c).length })).sort((a, b) => b.n - a.n);
	if (!best || best.n) return best?.c;
	const inReach = new Set(reach.map((c) => cellKey(...c)));
	const goal = mascotReach(p).find((c) => newVisits(p, c).length);
	return (goal && mascotReach({ ...p, mascot: goal }).find((c) => inReach.has(cellKey(...c)))) ?? p.mascot;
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
	if (add.ride) copy.circleRating += newCircles(p, add.cells).reduce((n, c) => n + (c.rating ?? 0), 0);
	if (add.ride) copy.rides = copy.rides.filter((r) => !overlappedRides(copy, add.ride!, add.cells).includes(r));
	if (add.ride) copy.rides.push({ uid: 'preview', ride: add.ride, cells: add.cells, built: true, open: false, rating: 0, income: 0 });
	refreshPark(copy);
	return copy;
}
