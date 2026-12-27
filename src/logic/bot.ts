/** A simple opponent for solo testing. Sees only what a real player in its seat would. */
import { CONFIG, NEW_RIDES, RIDES, STALLS } from '../data/gameConfig';
import { actors, checkMove, qualifiedShows, quarterLine } from './game';
import { cellKey, checkCells, connectedPaths, emptySquares, lockedRows, neighbours, occupied, previewPark, shapeCells } from './park';
import type { Cell, ParkState, Placement, PlayerState } from './types';

export interface BotMove {
	move: string;
	args: unknown[];
}

/** The bot builds its path straight back from the gate and hangs rides off it. */
const SPINE: Cell[] = Array.from({ length: CONFIG.gridRows }, (_, i) => [CONFIG.gridRows - 1 - i, 4]);

/** Rough worth in rating points, counting the income still to come. */
function rideValue(G: ParkState, ride: string): number {
	const paydays = 5 - G.quarter;
	return RIDES[ride].rating + RIDES[ride].income * paydays * 0.35;
}

/** The distinct ways a ride can be turned and flipped. */
function orientations(ride: string): { rotation: number; flipped: boolean; cells: Cell[] }[] {
	const seen = new Set<string>();
	const all = [false, true].flatMap((flipped) => [0, 1, 2, 3].map((rotation) => ({ rotation, flipped, cells: shapeCells(RIDES[ride].shape, rotation, flipped) })));
	return all.filter((o) => {
		const key = o.cells.map((c) => cellKey(...c)).sort().join(' ');
		return !seen.has(key) && seen.add(key);
	});
}

/** Best place where the ride would be open (or anywhere, with allowClosed): most rating, then least path frontage, then tightest against walls and other pieces. */
function bestSpot(p: PlayerState, ride: string, allowClosed = false): { placement: Placement; gain: number } | null {
	const spine = new Set(SPINE.map((c) => cellKey(...c)));
	const taken = occupied(p);
	const connected = connectedPaths(p);
	const blocked = (r: number, c: number) => r < lockedRows(p) || r >= CONFIG.gridRows || c < 0 || c >= CONFIG.gridCols || taken.has(cellKey(r, c));
	let best: { placement: Placement; gain: number; snug: number } | null = null;
	for (const { rotation, flipped, cells: shape } of orientations(ride))
		for (let row = lockedRows(p); row < CONFIG.gridRows; row++)
			for (let col = 0; col < CONFIG.gridCols; col++) {
				const cells = shape.map(([r, c]): Cell => [r + row, c + col]);
				if (cells.some(([r, c]) => blocked(r, c) || spine.has(cellKey(r, c)))) continue;
				const edge = cells.flatMap(neighbours);
				if (!allowClosed && !RIDES[ride].noPath && !edge.some((c) => connected.has(cellKey(...c)))) continue;
				const gain = previewPark(p, { ride, cells }).rating - p.rating;
				// Path frontage is what runs out first, so use as little as possible.
				const frontage = edge.filter((c) => connected.has(cellKey(...c))).length;
				const snug = edge.filter(([r, c]) => blocked(r, c)).length - 4 * frontage;
				if (!best || gain > best.gain || (gain === best.gain && snug > best.snug)) best = { placement: { row, col, rotation, flipped }, gain, snug };
			}
	return best;
}

/** Shortest run of new path squares (one action's worth) that would give one of these rides a spot. */
function branchPath(p: PlayerState, rides: string[]): Cell[] | null {
	const start = [...p.paths, ...p.rides.filter((r) => r.open && RIDES[r.ride].countsAsPath).flatMap((r) => r.cells)];
	const connected = connectedPaths(p);
	const seen = new Set(start.map((c) => cellKey(...c)));
	let routes: Cell[][] = start.filter((c) => connected.has(cellKey(...c))).map((c) => [c]);
	for (let step = 1; step <= CONFIG.pathsPerAction; step++) {
		routes = routes.flatMap((route) =>
			neighbours(route[route.length - 1])
				.filter((c) => !seen.has(cellKey(...c)) && checkCells(p, [c]) === true && seen.add(cellKey(...c)))
				.map((c) => [...route, c]),
		);
		for (const route of routes) {
			const cells = route.slice(1);
			const after = previewPark(p, { cells });
			if (rides.some((r) => bestSpot(after, r))) return cells;
		}
	}
	return null;
}

function playDecision(G: ParkState, me: PlayerState, rand: () => number): BotMove {
	const taken = occupied(me);
	const spineLeft = SPINE.filter((c) => c[0] >= lockedRows(me) && !taken.has(cellKey(...c)));
	const layPath: BotMove = { move: 'layPaths', args: [spineLeft.slice(0, CONFIG.pathsPerAction)] };
	if (!me.paths.length) return layPath;

	const weeksLeft = CONFIG.weeks - me.week;
	const options: { m: BotMove; score: number }[] = [];
	const consider = (move: string, ride: string, cost: number) => {
		const def = RIDES[ride];
		if (def.weeks > weeksLeft) return;
		const spot = bestSpot(me, ride);
		if (spot) options.push({ m: { move, args: [ride, spot.placement] }, score: (rideValue(G, ride) - def.rating + spot.gain) / (def.weeks + cost / CONFIG.runParkCash) + rand() * 0.2 });
	};
	for (const ride of me.held) consider('install', ride, 0);
	for (const r of NEW_RIDES) if (G.supply[r.name] > 0 && r.cost <= (me.cash ?? 0)) consider('build', r.name, r.cost);
	options.sort((a, b) => b.score - a.score);
	if (options.length) return options[0].m;
	// Something affordable or waiting has nowhere to go: extend the path.
	const wants = [...me.held, ...NEW_RIDES.filter((r) => G.supply[r.name] > 0 && r.cost <= (me.cash ?? 0)).map((r) => r.name)].filter((r) => RIDES[r].weeks < weeksLeft);
	if (wants.length) {
		if (spineLeft.length) return layPath;
		const branch = branchPath(me, wants);
		if (branch) return { move: 'layPaths', args: [branch] };
	}

	// Nothing bigger fits: make room, then fill gaps.
	const cash = me.cash ?? 0;
	if (lockedRows(me) && cash >= CONFIG.unlockRowCost && weeksLeft > 4) return { move: 'unlockRow', args: [] };
	const fillable = emptySquares(me) - weeksLeft * 2 <= CONFIG.fullPark[CONFIG.fullPark.length - 1].maxEmpty;
	for (const stall of [...STALLS].reverse()) {
		if (stall.cost > cash) continue;
		const spot = (G.quarter < 4 ? bestSpot(me, stall.name) : null) ?? (fillable ? bestSpot(me, stall.name, true) : null);
		if (spot) return { move: 'build', args: [stall.name, spot.placement] };
	}

	// Run until the cheapest thing worth saving for is affordable, or to the quarter line.
	const toLine = quarterLine(G) - me.week;
	const prices = NEW_RIDES.filter((r) => G.supply[r.name] > 0 && r.cost > cash).map((r) => r.cost);
	const saving = prices.length ? Math.ceil((Math.min(...prices) - cash) / CONFIG.runParkCash) : toLine;
	return { move: 'runPark', args: [Math.max(1, Math.min(toLine, saving))] };
}

export function botDecision(G: ParkState, seat: string, rand: () => number = Math.random): BotMove | null {
	if (!actors(G).includes(seat)) return null;
	const me = G.players[seat];
	const cash = me.cash ?? 0;
	const ok = (m: BotMove) => checkMove(G, seat, m.move, m.args) === true;

	if (G.stage === 'play') {
		const m = playDecision(G, me, rand);
		return ok(m) ? m : { move: 'runPark', args: [1] };
	}
	if (G.stage === 'auction' && G.auction) {
		const worth = (ride: string) => (bestSpot(me, ride) ? rideValue(G, ride) : 0);
		if (G.auction.lot == null) {
			const lots = G.lots.map((l, i) => ({ i, l })).filter(({ i }) => ok({ move: 'nominate', args: [i] }));
			lots.sort((a, b) => worth(b.l.ride) - RIDES[b.l.ride].minBid - (worth(a.l.ride) - RIDES[a.l.ride].minBid));
			return { move: 'nominate', args: [lots[0].i] };
		}
		const ride = G.lots[G.auction.lot].ride;
		const min = RIDES[ride].minBid;
		const limit = Math.min(cash, Math.round(worth(ride) * (0.9 + rand() * 0.6)));
		const amount = limit >= min ? limit : G.auction.nominator === seat ? min : 0;
		return { move: 'bid', args: [amount] };
	}
	if (G.stage === 'opening') {
		const shows = qualifiedShows(G, seat);
		const split: Record<string, number> = Object.fromEntries(shows.map((s) => [s, 0]));
		for (let i = 0; i < cash && shows.length; i++) split[shows[Math.floor(rand() * shows.length)]]++;
		return { move: 'commitShows', args: [split] };
	}
	return null;
}

