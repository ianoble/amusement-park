/** A simple opponent for solo testing. Sees only what a real player in its seat would. */
import { CONFIG, GUEST_TYPES, JOBS, NEW_RIDES, RIDES, STALLS, type GuestType } from '../data/gameConfig';
import { actors, checkMove, isWinter, overLimit, qualifiedShows, wanderTargets } from './game';
import { countGuests, openSeats, ridesWithSeats, seatsOn, suggestSeating } from './guests';
import { cellKey, checkCells, checkRide, connectedPaths, lockedRows, neighbours, occupied, placedCells, previewPark, shapeCells } from './park';
import type { Cell, ParkState, Placement, PlayerState } from './types';

export interface BotMove {
	move: string;
	args: unknown[];
}

/** Squares along straight legs between these corners. */
function route(...corners: Cell[]): Cell[] {
	const out: Cell[] = [corners[0]];
	for (const [r, c] of corners.slice(1)) {
		for (let [y, x] = out[out.length - 1]; y !== r || x !== c; ) {
			y += Math.sign(r - y);
			x += Math.sign(c - x);
			out.push([y, x]);
		}
	}
	return out;
}
/** Main paths a bot may plan, all about as good: straight back, a step to the side, and a bend around the middle. */
const ROUTES: Cell[][] = [
	route([9, 5], [0, 5]),
	route([9, 3], [7, 3], [7, 5], [0, 5]),
	route([9, 4], [5, 4], [5, 6], [2, 6], [2, 5], [0, 5]),
];
/** The same one all game, and different for bots with the same vision. */
const spineOf = (p: PlayerState) => ROUTES[([...(p.vision ?? '')].reduce((n, ch) => n + ch.charCodeAt(0), 0) + Number(p.id)) % ROUTES.length];

/** Dollars are worth about this much rating. */
const DOLLAR = 0.25;

/** Rough worth in rating points: half the rating survives, plus seats and the preview days still to come. */
function rideValue(G: ParkState, ride: string): number {
	const def = RIDES[ride];
	return def.rating / 2 + def.seats * 1.2 + (def.income + 1) * (CONFIG.weeks / CONFIG.quarterLength - G.quarter) * DOLLAR;
}

/** How many more guests of this color the park has room for. */
function wanted(p: PlayerState, type: GuestType): number {
	const seats = p.rides.reduce((n, r) => n + (RIDES[r.ride].type === type ? RIDES[r.ride].seats : 0), 0);
	return seats - p.line[type];
}
/** The best guests to take from a list, one at a time. */
function pickGuests(p: PlayerState, from: GuestType[], count: number, best = true): GuestType[] {
	const me = { ...p, line: { ...p.line } };
	const left = [...from];
	const out: GuestType[] = [];
	while (out.length < count && left.length) {
		left.sort((a, b) => (best ? 1 : -1) * (wanted(me, b) - wanted(me, a)));
		const t = left.shift()!;
		me.line[t] += best ? 1 : -1;
		out.push(t);
	}
	return out;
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
function bestSpot(p: PlayerState, ride: string, allowClosed = false, touching?: Set<string>): { placement: Placement; gain: number } | null {
	const spine = new Set(spineOf(p).map((c) => cellKey(...c)));
	const taken = occupied(p);
	const connected = connectedPaths(p);
	const blocked = (r: number, c: number) => r < lockedRows(p) || r >= CONFIG.gridRows || c < 0 || c >= CONFIG.gridCols || taken.has(cellKey(r, c));
	let best: { placement: Placement; gain: number; snug: number } | null = null;
	for (const { rotation, flipped, cells: shape } of orientations(ride))
		for (let row = lockedRows(p); row < CONFIG.gridRows; row++)
			for (let col = 0; col < CONFIG.gridCols; col++) {
				const cells = shape.map(([r, c]): Cell => [r + row, c + col]);
				if (cells.some(([r, c]) => blocked(r, c) || spine.has(cellKey(r, c))) || (touching && !cells.some((c) => touching.has(cellKey(...c))))) continue;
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

/** Best way to put a won ride where one of ours stands, and the ride's worth it would cost us. */
function bestSwap(G: ParkState, p: PlayerState, ride: string): { placement: Placement; gain: number; lost: number } | null {
	let best: { placement: Placement; gain: number; lost: number } | null = null;
	for (const old of p.rides) {
		if (RIDES[old.ride].type === 'Stall' || RIDES[old.ride].countsAsPath) continue;
		const without = { ...p, rides: p.rides.filter((r) => r !== old) };
		const spot = bestSpot(without, ride, false, new Set(old.cells.map((c) => cellKey(...c))));
		if (!spot || checkRide(p, ride, placedCells(ride, spot.placement)) !== true) continue;
		const lost = rideValue(G, old.ride) + (old.rating - RIDES[old.ride].rating) / 2;
		const gain = spot.gain;
		if (!best || gain / 2 - lost > best.gain / 2 - best.lost) best = { placement: spot.placement, gain, lost };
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
	const spineLeft = spineOf(me).filter((c) => c[0] >= lockedRows(me) && !taken.has(cellKey(...c)));
	const layPath: BotMove = { move: 'layPaths', args: [spineLeft.slice(0, CONFIG.pathsPerAction)] };
	if (!me.paths.length) return layPath;

	const weeksLeft = CONFIG.weeks - me.week;
	const cash = me.cash ?? 0;
	const ok = (m: BotMove) => checkMove(G, me.id, m.move, m.args) === true;

	// Fill the line first when there are seats standing empty.
	const best = pickGuests(me, G.town, 1)[0];
	const advertise: BotMove = { move: 'advertise', args: [best] };
	if (best && countGuests(me.line) < Math.min(CONFIG.lineLimit, openSeats(me)) && ok(advertise)) return advertise;

	const options: { m: BotMove; score: number }[] = [];
	const consider = (move: string, ride: string, cost: number) => {
		const def = RIDES[ride];
		if (def.weeks > weeksLeft) return;
		const spot = bestSpot(me, ride);
		if (spot) options.push({ m: { move, args: [ride, spot.placement] }, score: (rideValue(G, ride) + (spot.gain - def.rating) / 2 - cost * DOLLAR + 1) / def.weeks + rand() * 0.2 });
	};
	for (const ride of me.held) {
		consider('install', ride, 0);
		const def = RIDES[ride];
		const swap = def.weeks <= weeksLeft ? bestSwap(G, me, ride) : null;
		const worth = swap ? rideValue(G, ride) - def.rating / 2 + swap.gain / 2 - swap.lost : 0;
		if (swap && worth > 0.5) options.push({ m: { move: 'install', args: [ride, swap.placement] }, score: worth / def.weeks });
	}
	for (const r of NEW_RIDES) if (G.supply[r.name] > 0 && r.cost <= cash) consider('build', r.name, r.cost);
	options.sort((a, b) => b.score - a.score);
	if (options.length) return options[0].m;
	// In winter there's no time to open up new ground.
	if (isWinter(G)) return winterDecision(G, me) ?? { move: 'rest', args: [] };
	// Something affordable or waiting has nowhere to go: extend the path.
	const wants = [...me.held, ...NEW_RIDES.filter((r) => G.supply[r.name] > 0 && r.cost <= (me.cash ?? 0)).map((r) => r.name)].filter((r) => RIDES[r].weeks < weeksLeft);
	if (wants.length) {
		if (spineLeft.length) return layPath;
		const branch = branchPath(me, wants);
		if (branch) return { move: 'layPaths', args: [branch] };
	}

	// Nothing bigger fits: make room, then fill gaps.
	if (lockedRows(me) && cash >= CONFIG.unlockRowCost + 4) return { move: 'unlockRow', args: [] };
	for (const stall of [...STALLS].reverse()) {
		if (stall.cost > cash) continue;
		const spot = bestSpot(me, stall.name);
		if (!spot) continue;
		const cells = shapeCells(RIDES[stall.name].shape, spot.placement.rotation, spot.placement.flipped).map(([r, c]): Cell => [r + spot.placement.row, c + spot.placement.col]);
		const after = previewPark(me, { ride: stall.name, cells });
		if (after.rides[after.rides.length - 1].income * (CONFIG.weeks / CONFIG.quarterLength - G.quarter) >= stall.cost) return { move: 'build', args: [stall.name, spot.placement] };
	}
	if (best && countGuests(me.line) < CONFIG.lineLimit && ok(advertise)) return advertise;
	return { move: 'rest', args: [] };
}

function winterDecision(G: ParkState, me: PlayerState): BotMove | null {
	const bySeats = ridesWithSeats(me).sort((a, b) => seatsOn(me, b) - seatsOn(me, a));
	for (const id of ['staff', 'decorate', 'posters', 'tickets', 'test'] as const) {
		const job = JOBS.find((j) => j.id === id)!;
		const choice = id === 'staff' || id === 'test' ? bySeats[0]?.uid : id === 'posters' ? pickGuests(me, G.town, 2) : undefined;
		const m = { move: 'winterJob', args: [job.id, choice] };
		if (checkMove(G, me.id, m.move, m.args) === true) return m;
	}
	return null;
}

export function botDecision(G: ParkState, seat: string, rand: () => number = Math.random): BotMove | null {
	if (!actors(G).includes(seat)) return null;
	const me = G.players[seat];
	const cash = me.cash ?? 0;
	const ok = (m: BotMove) => checkMove(G, seat, m.move, m.args) === true;

	if (G.stage === 'setup') {
		const easiest = ['Something for Everyone', 'Storybook Park', 'Second Chances', 'Full House', 'Thrill Capital', 'Family Favorite'];
		return { move: 'keepVision', args: [[...me.visionsDealt].sort((a, b) => easiest.indexOf(a) - easiest.indexOf(b))[0]] };
	}
	if (G.stage === 'play') {
		if (overLimit(me)) return { move: 'returnGuests', args: [pickGuests(me, GUEST_TYPES.flatMap((t) => Array<GuestType>(me.line[t]).fill(t)), overLimit(me), false)] };
		if (me.carry) return { move: 'finishBuild', args: [0] };
		const m = playDecision(G, me, rand);
		return ok(m) ? m : { move: 'rest', args: [] };
	}
	if (G.stage === 'auction' && G.auction) {
		const worth = (ride: string) => {
			const swap = bestSpot(me, ride) ? null : bestSwap(G, me, ride);
			return bestSpot(me, ride) ? rideValue(G, ride) / DOLLAR / 2 : swap ? Math.max(0, rideValue(G, ride) - swap.lost) / DOLLAR / 2 : 0;
		};
		if (G.auction.lot == null) {
			const lots = G.lots.map((l, i) => ({ i, l })).filter(({ l }) => l.status === 'open');
			lots.sort((a, b) => worth(b.l.ride) - RIDES[b.l.ride].minBid - (worth(a.l.ride) - RIDES[a.l.ride].minBid));
			return { move: 'nominate', args: [lots[0].i] };
		}
		const ride = G.lots[G.auction.lot].ride;
		const limit = Math.min(cash, Math.round(worth(ride) * (0.7 + rand() * 0.6)));
		return { move: 'bid', args: [limit >= RIDES[ride].minBid ? limit : 0] };
	}
	if (G.stage === 'morning') return { move: 'seatGuests', args: [suggestSeating(me, Object.keys(G.players).length)] };
	if (G.stage === 'wander') {
		// Help whoever is furthest behind.
		return { move: 'sendGuest', args: [wanderTargets(G, seat).sort((a, b) => G.players[a].rating - G.players[b].rating)[0]] };
	}
	if (G.stage === 'opening') {
		const shows = qualifiedShows(G, seat);
		const split: Record<string, number> = Object.fromEntries(shows.map((s) => [s, 0]));
		for (let i = 0; i < cash && shows.length; i++) split[shows[Math.floor(rand() * shows.length)]]++;
		return { move: 'commitShows', args: [split] };
	}
	return null;
}

