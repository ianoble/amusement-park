/** A simple opponent for solo testing. Sees only what a real player in its seat would. */
import { CONFIG, isRide, GUEST_TYPES, HEADLINER, HEADLINERS, MAPS, NEW_RIDES, RIDES, SCENERY, SEASON_JOB, SEASON_JOBS, SHOWS, STALLS, VISIONS, ratingOf, type GuestType, type HeadlinerId, type MapId } from '../data/gameConfig';
import { actionOf, actors, checkMove, isWinter, jobCash, mapOwner, mapPicker, overtimeWeeks, onSale, overLimit, qualifiedShows, secondAction, wanderTargets } from './game';
import { countGuests, openSeats, rehearsalRating, ridesWithSeats, seatsOn, suggestSeating } from './guests';
import { cellKey, checkPath, checkRide, connectedPaths, ferryRuns, isGate, lockedRows, mapOf, neighbours, newCircles, occupied, openWater, overlappedRides, pathPiece, pathsNeeded, placedCells, previewPark, shapeCells, wornRide } from './park';
import { edgesReached, visionOf, visionProgress, visionShare } from './visions';
import type { Cell, ParkState, Placement, PlayerState } from './types';

export interface BotMove {
	move: string;
	args: unknown[];
}

/** What a bot likes to build. Bonuses are in rating points. */
export interface BotStyle {
	name: string;
	text: string;
	/** Bonus for rides of a type. */
	likes: Partial<Record<GuestType, number>>;
	/** How much slow rides put it off: 1 judges a ride by what it gives per week, 0 ignores the weeks. */
	hurry: number;
	/** Bonus for each seat, which mostly means bigger rides. */
	perSeat?: number;
	/** Multiplies its auction bids. */
	bids?: number;
	/** The vision it keeps if it can. */
	vision?: string;
}

/** A prime number of them, so that five bots in a game always differ (see styleOf). */
export const BOT_STYLES: BotStyle[] = [
	{ name: 'Quick Builder', text: 'Likes cheap rides that open fast', likes: {}, hurry: 1, vision: 'Something for Everyone' },
	{ name: 'Thrill Seeker', text: 'Likes Thrill rides', likes: { Thrill: 3 }, hurry: 0.65, vision: 'Thrill Capital' },
	{ name: 'Family Park', text: 'Likes Family rides', likes: { Family: 1.5 }, hurry: 0.4, perSeat: 1.5, vision: 'Family Favorite' },
	{ name: 'Garden Lover', text: 'Likes Charm rides', likes: { Charm: 2 }, hurry: 0.6, vision: 'Storybook Park' },
	{ name: 'Water Fan', text: 'Likes Water rides', likes: { Water: 3 }, hurry: 0.65, vision: 'Making Waves' },
	{ name: 'Big Dreamer', text: 'Goes for the biggest rides', likes: {}, hurry: 0.3, perSeat: 1, vision: 'Full House' },
	{ name: 'Bargain Hunter', text: 'Bids high for used rides', likes: {}, hurry: 0.6, bids: 1.5, vision: 'Second Chances' },
];

/** A bot's style. Worked out from things that never change during a game, so it stays the same after a reload. */
export function styleOf(G: ParkState, seat: string): BotStyle {
	const hash = [...`${G.shows.join()}${G.firstPlayer}`].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 1_000_003, 7);
	const n = BOT_STYLES.length;
	return BOT_STYLES[(hash + Number(seat) * (1 + (Math.floor(hash / n) % (n - 1)))) % n];
}

/** Taken off a new ride's worth for each copy the park already has. */
const REPEAT = 1.5;

/** Added to a ride's worth if it helps toward a show. */
const GOAL_BONUS = 1;

/** Path plans worth checking for a ride that would then fit. */
const PLANS_TRIED = 15;

/** Last season in which it's worth heading for a dock or the other gate. */
const SPECIAL_BY = 2;

/** Rides to open before heading for the high ground. Rushing there costs too much. */
const RIDES_BEFORE_RIDGE = 2;

/** First season to restore the old ride in, once money is less tight. */
const RESTORE_FROM = 3;

/** First season to clear rows for a vision. */
const CLEAR_FROM = 2;

/** Least a job has to be worth for each week. Resting earns $1. */
const JOB_WORTH = 0.35;

/** How many new path squares away ground can be and still count as room to grow. */
const ROOM_REACH = 8;
/** Rating a bot would give up to keep each of those squares. */
const ROOM = 0.15;
/** Rating that the snuggest spot is worth on its own. */
const TIGHT = 0.5;
/** The best few rides to check for that. */
const OPTIONS_CHECKED = 3;
/** Taken off a used ride's worth for each path square it would need first. */
const DISTANCE = 0.4;

/** Dollars are worth about this much rating. */
const DOLLAR = 0.25;

/** The share of a used ride's worth that bots bid, so that prices stay close to those of similar new rides. */
const BID_SHARE = 0.7;

/** How hard bots chase their vision, for each rating it scores. More than its worth, because every step counts on the way to an all-or-nothing goal. */
const VISION_PULL = 1.25;
/** Points for how far along the vision is. */
const visionPoints = (p: PlayerState) => {
	const v = visionOf(p);
	return v ? VISION_PULL * ratingOf(v) * visionProgress(p) : 0;
};
/** Rating to add to a spot's worth for the vision, so that it comes to that many points. */
const visionGain = (before: number, after: PlayerState) => 2 * (visionPoints(after) - before);

/** Everything from winter on scores double, so there a bot counts 2 rating as 1 point. */
const points = (p: PlayerState, rating: number) => (p.renovating ? rating / 2 : rating);

const forSale = (G: ParkState, ride: string) => onSale(G, ride) && G.supply[ride] > 0;

/** Rough worth in points (2 rating on opening day): a ride's rating counts double if it opens in winter, plus seats and the preview days still to come. */
function rideValue(G: ParkState, ride: string): number {
	const def = RIDES[ride];
	// An auction comes after the season's preview day, so that one has already paid out.
	const previewDays = CONFIG.weeks / CONFIG.quarterLength - G.quarter - (G.stage === 'auction' ? 1 : 0);
	return (isWinter(G) ? def.rating : def.rating / 2) + def.seats * 1.2 + (def.income + 1) * previewDays * DOLLAR;
}

/** What a ride is worth to this bot, on top of rideValue: its taste, its goals and some variety. */
function appeal(G: ParkState, p: PlayerState, ride: string, style: BotStyle): number {
	const def = RIDES[ride];
	if (!isRide(def.type)) return 0;
	const has = (type: string) => p.rides.filter((r) => RIDES[r.ride].type === type).length;
	const show = SHOWS.some((s) => G.shows.includes(s.name) && s.type === def.type && has(s.type) < s.needed);
	const vision = visionOf(p);
	return (
		(style.likes[def.type as GuestType] ?? 0) +
		(style.perSeat ?? 0) * (def.seats - 1) +
		(show ? GOAL_BONUS : 0) +
		// Anywhere but in an auction there is a spot to judge, which already counts the vision.
		(vision && G.stage === 'auction' ? VISION_PULL * ratingOf(vision) * visionShare(p, ride) : 0) -
		REPEAT * p.rides.filter((r) => r.ride === ride).length
	);
}

/** How many more guests of this color the park has room for. */
function wanted(p: PlayerState, type: GuestType): number {
	const seats = p.rides.reduce((n, r) => n + (RIDES[r.ride].type === type ? RIDES[r.ride].seats : 0), 0);
	const v = visionOf(p);
	const short = v?.matching?.type === type ? p.line[type] < Math.min(v.matching.needed, seats) : v?.everyColor && seats > 0 && !p.line[type];
	return seats - p.line[type] + (short ? 2 : 0);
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

/** The distinct ways a shape can be turned and flipped. */
function orientations(outline: string[]): { rotation: number; flipped: boolean; cells: Cell[] }[] {
	const seen = new Set<string>();
	const all = [false, true].flatMap((flipped) => [0, 1, 2, 3].map((rotation) => ({ rotation, flipped, cells: shapeCells(outline, rotation, flipped) })));
	return all.filter((o) => {
		const key = o.cells.map((c) => cellKey(...c)).sort().join(' ');
		return !seen.has(key) && seen.add(key);
	});
}

/** Best place where the ride would be open (or anywhere, with allowClosed): most rating, then least path frontage, then tightest against walls and other pieces. */
function bestSpot(p: PlayerState, ride: string, allowClosed = false, touching?: Set<string>): { placement: Placement; gain: number } | null {
	// Leave room to carry on from the far end of the path.
	const tip = p.paths.filter((c) => connectedPaths(p).has(cellKey(...c))).sort((a, b) => a[0] - b[0])[0];
	const ahead = new Set(tip ? neighbours(tip).map((c) => cellKey(...c)) : []);
	const taken = occupied(p);
	for (const k of openWater(p, ride)) taken.delete(k);
	const connected = connectedPaths(p);
	const blocked = (r: number, c: number) => r < lockedRows(p) || r >= CONFIG.gridRows || c < 0 || c >= CONFIG.gridCols || taken.has(cellKey(r, c));
	const vision = visionPoints(p);
	let best: { placement: Placement; gain: number; snug: number } | null = null;
	for (const { rotation, flipped, cells: shape } of orientations(RIDES[ride].shape))
		for (let row = lockedRows(p); row < CONFIG.gridRows; row++)
			for (let col = 0; col < CONFIG.gridCols; col++) {
				const cells = shape.map(([r, c]): Cell => [r + row, c + col]);
				if (cells.some(([r, c]) => blocked(r, c)) || (touching && !cells.some((c) => touching.has(cellKey(...c))))) continue;
				const edge = cells.flatMap(neighbours);
				if (!allowClosed && !RIDES[ride].noPath && !edge.some((c) => connected.has(cellKey(...c)))) continue;
				const after = previewPark(p, { ride, cells });
				const gain = points(p, after.rating - p.rating + visionGain(vision, after));
				// Path frontage is what runs out first, so use as little as possible.
				const frontage = edge.filter((c) => connected.has(cellKey(...c))).length;
				const snug = edge.filter(([r, c]) => blocked(r, c)).length - 4 * frontage - (cells.some((c) => ahead.has(cellKey(...c))) ? 6 : 0);
				if (!best || gain > best.gain || (gain === best.gain && snug > best.snug)) best = { placement: { row, col, rotation, flipped }, gain, snug };
			}
	return best;
}

/** Every spot with room for the ride, whether or not a path reaches it yet. */
function openSpots(p: PlayerState, ride: string): { placement: Placement; cells: Cell[] }[] {
	const taken = occupied(p);
	for (const k of openWater(p, ride)) taken.delete(k);
	const out: { placement: Placement; cells: Cell[] }[] = [];
	for (const { rotation, flipped, cells: shape } of orientations(RIDES[ride].shape))
		for (let row = lockedRows(p); row < CONFIG.gridRows; row++)
			for (let col = 0; col < CONFIG.gridCols; col++) {
				const cells = shape.map(([r, c]): Cell => [r + row, c + col]);
				if (cells.every(([r, c]) => r < CONFIG.gridRows && c < CONFIG.gridCols && !taken.has(cellKey(r, c)))) out.push({ placement: { row, col, rotation, flipped }, cells });
			}
	return out;
}

/** Open ground that a few more path squares could reach. */
function roomLeft(p: PlayerState): number {
	const taken = occupied(p);
	return [...pathsNeeded(p)].filter(([k, n]) => n <= ROOM_REACH && !taken.has(k)).length;
}

/** Like bestSpot, but gives up a little rating rather than wall off the rest of the park. */
function roomySpot(p: PlayerState, ride: string): { placement: Placement; lost: number } | null {
	const connected = connectedPaths(p);
	const tight = bestSpot(p, ride);
	const before = roomLeft(p);
	const vision = visionPoints(p);
	let best: { placement: Placement; lost: number; score: number } | null = null;
	for (const { placement, cells } of openSpots(p, ride)) {
		if (!RIDES[ride].noPath && !cells.flatMap(neighbours).some((c) => connected.has(cellKey(...c)))) continue;
		if (checkRide(p, ride, cells) !== true) continue;
		const after = previewPark(p, { ride, cells });
		const same = tight && (['row', 'col', 'rotation', 'flipped'] as const).every((k) => tight.placement[k] === placement[k]);
		// Ground it stands on is put to use, so only count what it cuts off.
		const lost = Math.max(0, before - roomLeft(after) - cells.length);
		const score = points(p, after.rating - p.rating + visionGain(vision, after)) - lost * ROOM + (same ? TIGHT : 0);
		if (!best || score > best.score) best = { placement, lost, score };
	}
	return best;
}

/** Fewest new path squares that would open a ride with these cells. */
const squaresTo = (needed: Map<string, number>, cells: Cell[]) => Math.min(...cells.flatMap(neighbours).map((c) => needed.get(cellKey(...c)) ?? Infinity));

/** The ride and spot that take the least path to reach, when nothing fits beside the path as it is. */
function nearestSpot(p: PlayerState, rides: string[]): { ride: string; cells: Cell[]; squares: number } | null {
	const needed = pathsNeeded(p);
	let best: { ride: string; cells: Cell[]; squares: number } | null = null;
	for (const ride of rides)
		for (const { cells } of openSpots(p, ride)) {
			const squares = squaresTo(needed, cells);
			if (squares < (best?.squares ?? Infinity)) best = { ride, cells, squares };
		}
	return best;
}

/** The path that gets closest to the nearest spot for one of these rides. */
function wayOut(p: PlayerState, rides: string[], plans: PathPlan[], weeksLeft: number): PathPlan | null {
	const target = nearestSpot(p, rides);
	if (!target || Math.ceil(target.squares / CONFIG.loosePerAction) + RIDES[target.ride].weeks > weeksLeft) return null;
	const site = new Set(target.cells.map((c) => cellKey(...c)));
	let best: { plan: PathPlan; squares: number } | null = null;
	for (const plan of plans) {
		if (plan.cells.some((c) => site.has(cellKey(...c)))) continue;
		const squares = squaresTo(pathsNeeded(previewPark(p, { cells: plan.cells })), target.cells);
		if (squares < (best?.squares ?? target.squares)) best = { plan, squares };
	}
	return best?.plan ?? null;
}

/** Best way to put a won ride where one of ours stands, and the ride's worth it would cost us. */
function bestSwap(G: ParkState, p: PlayerState, ride: string): { placement: Placement; gain: number; lost: number } | null {
	let best: { placement: Placement; gain: number; lost: number } | null = null;
	for (const old of p.rides) {
		if (!isRide(RIDES[old.ride].type) || RIDES[old.ride].countsAsPath) continue;
		const without = { ...p, rides: p.rides.filter((r) => r !== old) };
		const spot = bestSpot(without, ride, false, new Set(old.cells.map((c) => cellKey(...c))));
		if (!spot || checkRide(p, ride, placedCells(ride, spot.placement)) !== true) continue;
		const def = RIDES[old.ride];
		// In winter, compare what the old ride would still score with what the new one will.
		const lost = visionPoints(p) - visionPoints(without) + (isWinter(G) ? def.seats * 1.2 + points(p, old.rating) : rideValue(G, old.ride) + (old.rating - def.rating) / 2);
		const gain = spot.gain + (isWinter(G) ? points(p, old.rating) : 0);
		const keep = isWinter(G) ? 1 : 0.5;
		if (!best || gain * keep - lost > best.gain * keep - best.lost) best = { placement: spot.placement, gain, lost };
	}
	return best;
}

/** Stalls that would help the vision, with what each is worth in points. */
function visionStalls(p: PlayerState): { m: BotMove; gain: number; weeks: number }[] {
	const v = visionOf(p);
	if (!v?.busyStalls && !v?.covered) return [];
	return STALLS.filter((s) => s.cost <= (p.cash ?? 0)).flatMap((s) => {
		const spot = bestSpot(p, s.name);
		if (!spot) return [];
		const after = previewPark(p, { ride: s.name, cells: placedCells(s.name, spot.placement) });
		return [{ m: { move: 'build', args: [s.name, spot.placement] }, gain: visionPoints(after) - visionPoints(p) - s.cost * (p.renovating ? WINTER_DOLLAR : DOLLAR), weeks: s.weeks }];
	});
}

/** The vision needs a ride against the back edge, and rows are still in the way. */
const needsBackRow = (p: PlayerState) => !!visionOf(p)?.edges && lockedRows(p) > 0 && edgesReached(p.rides) < 4;

/** Least that scenery has to be worth for each week, before winter and in it. */
const SCENERY_WORTH = [0.25, 0.2];

/** Scenery it could build, best first, each on the ground that is least use for anything else. */
function sceneryPlans(G: ParkState, p: PlayerState): { m: BotMove; score: number }[] {
	const winter = isWinter(G);
	const previewDays = CONFIG.weeks / CONFIG.quarterLength - G.quarter;
	const reach = pathsNeeded(p);
	const taken = occupied(p);
	const out: { m: BotMove; score: number }[] = [];
	for (const s of SCENERY) {
		let best: { placement: Placement; cells: Cell[]; worth: number } | null = null;
		for (const { placement, cells } of openSpots(p, s.name)) {
			// Ground a path could still reach is better kept for rides.
			const useful = cells.filter((c) => (reach.get(cellKey(...c)) ?? Infinity) <= ROOM_REACH).length;
			const circles = newCircles(p, cells).reduce((n, c) => n + (c.rating ?? 0) / 2 + (c.cash ?? 0) * DOLLAR + (c.guests ?? 0) * 0.6, 0);
			const snug = cells.flatMap(neighbours).filter(([r, c]) => r < lockedRows(p) || r >= CONFIG.gridRows || c < 0 || c >= CONFIG.gridCols || taken.has(cellKey(r, c))).length;
			const worth = circles - useful * (winter ? 0.05 : ROOM) + snug * 0.02;
			if (!best || worth > best.worth) best = { placement, cells, worth };
		}
		if (!best) continue;
		const m = { move: 'build', args: [s.name, best.placement] };
		if (s.weeks > CONFIG.weeks - p.week || checkMove(G, p.id, m.move, m.args) !== true) continue;
		const vision = visionPoints(previewPark(p, { ride: s.name, cells: best.cells })) - visionPoints(p);
		const score = (s.rating / 2 + s.income * previewDays * DOLLAR - s.cost * (winter ? WINTER_DOLLAR : DOLLAR) + best.worth + vision) / s.weeks;
		if (score >= SCENERY_WORTH[winter ? 1 : 0]) out.push({ m, score });
	}
	return out.sort((a, b) => b.score - a.score);
}

interface PathPlan extends BotMove {
	cells: Cell[];
	score: number;
	/** Gets nearer to a dock or the other gate. */
	closer: boolean;
}
/** Every way to extend the path with a face-up piece or loose squares, best first: the most new ground within 2 squares, a little for going further back, and not over bonus circles. */
function pathPlans(G: ParkState, p: PlayerState, rand: () => number): PathPlan[] {
	const taken = occupied(p);
	const connected = connectedPaths(p);
	const near = (cells: Cell[], into = new Set<string>()) => {
		for (const [r, c] of cells)
			for (let y = Math.max(0, lockedRows(p) - 1, r - 2); y <= Math.min(CONFIG.gridRows - 1, r + 2); y++)
				for (let x = Math.max(0, c - 2); x <= Math.min(CONFIG.gridCols - 1, c + 2); x++) if (!taken.has(cellKey(y, x))) into.add(cellKey(y, x));
		return into;
	};
	const served = near(p.paths.filter((c) => connected.has(cellKey(...c))));
	const shapes = [
		...[...new Set(G.pathShop)].flatMap((name) => orientations(pathPiece(name)!.shape).map((o) => ({ name, ...o }))),
		...['XX', 'X'].flatMap((shape) => orientations([shape]).map((o) => ({ name: null, ...o }))),
	];
	// Head for a dock, or for the gate that isn't joined up yet.
	const { docks = [], gates, highGround } = mapOf(p);
	const goals = ferryRuns(p) ? [] : docks.filter((c) => !taken.has(cellKey(...c)));
	const unjoined = gates.length > 1 && !p.linked ? gates.filter((g) => !g.some((c) => connected.has(cellKey(...c)))) : [];
	if (unjoined.length === 1) goals.push(...unjoined[0]);
	// Or for the ground just behind a gap in the ridge.
	if (highGround && ![...connected].some((k) => Number(k.split(',')[0]) < highGround.ridge))
		for (let c = 0; c < CONFIG.gridCols; c++) if (![highGround.ridge, highGround.ridge - 1].some((r) => taken.has(cellKey(r, c)))) goals.push([highGround.ridge - 1, c]);
	const away = (cells: Cell[]) => (goals.length ? Math.min(...cells.flatMap(([r, c]) => goals.map(([y, x]) => Math.abs(r - y) + Math.abs(c - x)))) : 0);
	const start = away(p.paths.length ? p.paths.filter((c) => connected.has(cellKey(...c))) : gates[0]);
	const out: PathPlan[] = [];
	for (const { name, rotation, flipped, cells: shape } of shapes)
		for (let row = lockedRows(p); row < CONFIG.gridRows; row++)
			for (let col = 0; col < CONFIG.gridCols; col++) {
				const cells = shape.map(([r, c]): Cell => [r + row, c + col]);
				if (cells.some(([r, c]) => r >= CONFIG.gridRows || c >= CONFIG.gridCols || taken.has(cellKey(r, c)))) continue;
				if (!cells.some((c) => isGate(p, ...c) || neighbours(c).some((n) => connected.has(cellKey(...n))))) continue;
				// Carry on from the first gate instead of starting again at the other.
				if (unjoined.length === 1 && !cells.some((c) => neighbours(c).some((n) => connected.has(cellKey(...n))))) continue;
				if (checkPath(p, cells) !== true) continue;
				const ground = near(cells, new Set(served));
				for (const c of cells) ground.delete(cellKey(...c));
				const score = ground.size - served.size + 0.4 * (CONFIG.gridRows - 1 - Math.min(...cells.map(([r]) => r))) - 1.5 * newCircles(p, cells).length + (docks.length ? 2 : 1) * Math.max(0, start - away(cells)) + rand() * 0.3;
				out.push({ ...(name ? { move: 'layPiece', args: [name, { row, col, rotation, flipped }] } : { move: 'layPaths', args: [cells] }), cells, score, closer: away(cells) < start });
			}
	return out.sort((a, b) => b.score - a.score);
}

function playDecision(G: ParkState, me: PlayerState, rand: () => number, style: BotStyle): BotMove {
	const lay = ({ move, args }: PathPlan): BotMove => ({ move, args });
	if (!me.paths.length) return lay(pathPlans(G, me, rand)[0]);

	const weeksLeft = CONFIG.weeks - me.week;
	const cash = me.cash ?? 0;
	if (isWinter(G)) {
		const plan = winterPlan(G, me, style);
		if (plan.move !== 'rest') return plan;
		// Nothing left to do inside the park, so try to open up some more of it.
		const wants = [...me.held, ...NEW_RIDES.filter((r) => forSale(G, r.name) && r.cost <= cash).map((r) => r.name)];
		const out = me.paths.length && (countGuests(me.line) || wants.length) ? wayOut(me, wants, pathPlans(G, me, rand), weeksLeft) : null;
		return out ? lay(out) : plan;
	}
	const ok = (m: BotMove) => checkMove(G, me.id, m.move, m.args) === true;

	// Fill the line first when there are seats standing empty.
	const best = pickGuests(me, G.town, 1)[0];
	const advertise: BotMove = { move: 'advertise', args: [best] };
	const job = bestJob(G, me);
	if (best && countGuests(me.line) < Math.min(CONFIG.lineLimit, openSeats(me)) && ok(advertise)) return advertise;

	// The map's special rule pays best early, once there's a ride to earn with.
	const restore: BotMove = { move: 'restoreOldRide', args: [] };
	if (G.quarter >= RESTORE_FROM && wornRide(me) && ok(restore)) return restore;
	if (G.quarter <= SPECIAL_BY && me.rides.length >= (mapOf(me).highGround ? RIDES_BEFORE_RIDGE : 1)) {
		const plan = job && job.score > 0.5 ? null : pathPlans(G, me, rand).find((x) => x.closer);
		if (plan) return lay(plan);
	}

	const unlock: BotMove = { move: 'unlockRow', args: [] };
	if (needsBackRow(me) && G.quarter >= CLEAR_FROM && cash >= CONFIG.unlockRowCost + 2 && ok(unlock)) return unlock;

	const options: { m: BotMove; score: number }[] = [];
	const scoreOf = (ride: string, gain: number, cost: number) => (rideValue(G, ride) + appeal(G, me, ride, style) + (gain - RIDES[ride].rating) / 2 - cost * DOLLAR + 1) / RIDES[ride].weeks ** style.hurry;
	/** What a build costs with any Overtime. */
	const withOvertime = (ride: string, placement: Placement, cost: number) => cost + overtimeWeeks(G, me, ride, placedCells(ride, placement)) * CONFIG.overtimeCost;
	const consider = (move: string, ride: string, cost: number) => {
		if (RIDES[ride].weeks > weeksLeft) return;
		const spot = bestSpot(me, ride);
		if (!spot) return;
		const total = withOvertime(ride, spot.placement, cost);
		if (total <= cash) options.push({ m: { move, args: [ride, spot.placement] }, score: scoreOf(ride, spot.gain, total) + rand() * 0.2 });
	};
	// Keep enough money for a favorite that the next preview day would pay for.
	const dayPay = isWinter(G) ? 0 : me.rides.filter((r) => r.open).reduce((n, r) => n + r.income, 0);
	const dream = NEW_RIDES.filter((r) => forSale(G, r.name) && r.cost > cash && r.cost <= cash + dayPay && r.weeks <= weeksLeft - (CONFIG.quarterLength * G.quarter - me.week))
		.map((r) => ({ ...r, score: scoreOf(r.name, r.rating, r.cost) }))
		.sort((a, b) => b.score - a.score)[0];
	const spoilsPlan = (ride: string, cost: number) => !!dream && cash - cost + dayPay < dream.cost && scoreOf(ride, RIDES[ride].rating, cost) < dream.score;
	for (const ride of me.held) {
		consider('install', ride, 0);
		const def = RIDES[ride];
		const swap = def.weeks <= weeksLeft ? bestSwap(G, me, ride) : null;
		const total = swap ? withOvertime(ride, swap.placement, 0) : 0;
		const worth = swap ? rideValue(G, ride) - def.rating / 2 + swap.gain / 2 - swap.lost - total * DOLLAR : 0;
		if (swap && total <= cash && worth > 0.5) options.push({ m: { move: 'install', args: [ride, swap.placement] }, score: (worth + appeal(G, me, ride, style)) / def.weeks ** style.hurry });
	}
	for (const r of NEW_RIDES) if (forSale(G, r.name) && r.cost <= cash && !spoilsPlan(r.name, r.cost)) consider('build', r.name, r.cost);
	for (const s of visionStalls(me)) if (s.weeks <= weeksLeft && s.gain > 0.3) options.push({ m: s.m, score: s.gain / s.weeks ** style.hurry });
	options.sort((a, b) => b.score - a.score);
	if (options.length) {
		// Before settling on one, check whether it would wall off the rest of the park.
		const checked = options.slice(0, OPTIONS_CHECKED).map(({ m, score }) => {
			const ride = String(m.args[0]);
			// A swap has to stay on the ride it replaces, and a stall takes too little room to matter.
			if (!isRide(RIDES[ride].type) || overlappedRides(me, ride, placedCells(ride, m.args[1] as Placement)).length) return { m, score };
			const roomy = roomySpot(me, ride);
			return roomy && withOvertime(ride, roomy.placement, m.move === 'build' ? RIDES[ride].cost : 0) <= cash ? { m: { move: m.move, args: [ride, roomy.placement] }, score: score - (roomy.lost * ROOM) / RIDES[ride].weeks ** style.hurry } : { m, score };
		});
		return checked.sort((a, b) => b.score - a.score)[0].m;
	}
	// Something affordable or waiting has nowhere to go: extend the path.
	const wants = [...me.held, ...NEW_RIDES.filter((r) => forSale(G, r.name) && r.cost <= (me.cash ?? 0)).map((r) => r.name)].filter((r) => RIDES[r].weeks < weeksLeft);
	const scenery = G.quarter > 1 ? sceneryPlans(G, me)[0] : undefined;
	if (scenery && scenery.score > (job?.score ?? 0)) return scenery.m;
	if (wants.length) {
		const all = pathPlans(G, me, rand);
		const plans = all.slice(0, PLANS_TRIED);
		const plan = plans.find(({ cells }) => {
			const after = previewPark(me, { cells });
			return wants.some((r) => bestSpot(after, r));
		});
		if (plan) return lay(plan);
		if (job && job.score >= JOB_WORTH) return job.m;
		// It takes more than one path to get to the next good spot.
		const out = wayOut(me, wants, all, weeksLeft);
		if (out) return lay(out);
		// Nothing fits yet, but there's still ground to open up.
		if (plans[0]?.score > 4) return lay(plans[0]);
	}

	if (job && job.score >= JOB_WORTH) return job.m;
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

/** The best season job on offer, with its worth in rating points for each week. */
export function bestJob(G: ParkState, me: PlayerState): { m: BotMove; score: number } | null {
	const pay = CONFIG.jobPay * DOLLAR;
	const found: { m: BotMove; score: number }[] = [];
	for (const id of G.seasonJobs) {
		let choice: unknown;
		let worth = jobCash(me, id) * DOLLAR - pay;
		const open = me.rides.filter((r) => r.open && isRide(RIDES[r.ride].type));
		if (id === 'late') {
			const r = [...open].sort((a, b) => b.income - a.income)[0];
			choice = r?.uid;
			worth = (r?.income ?? 0) * DOLLAR;
		}
		if (id === 'paint') {
			choice = open.find((r) => !me.painted?.includes(r.uid))?.uid;
			worth = SEASON_JOB.paint / 2;
		}
		if (id === 'radio') {
			choice = pickGuests(me, G.town, 1)[0];
			worth = choice && countGuests(me.line) < CONFIG.lineLimit ? (wanted(me, choice as GuestType) > 0 ? 0.8 : 0.3) : 0;
		}
		if (id === 'balloons') {
			const take = pickGuests(me, G.town, SEASON_JOB.swap).filter((t) => wanted(me, t) > 0);
			const give = pickGuests(me, GUEST_TYPES.flatMap((t) => Array<GuestType>(me.line[t]).fill(t)), take.length, false).filter((t) => wanted(me, t) < 0);
			const n = Math.min(take.length, give.length);
			choice = { give: give.slice(0, n), take: take.slice(0, n) };
			worth = n * 0.45;
		}
		const m = { move: 'seasonJob', args: [id, choice] };
		const weeks = SEASON_JOBS.find((j) => j.id === id)!.weeks;
		if (checkMove(G, me.id, m.move, m.args) === true) found.push({ m, score: (worth + pay) / weeks });
	}
	return found.sort((a, b) => b.score - a.score)[0] ?? null;
}

/** Rating a dollar is worth in winter, when only the shows are left to spend it on. */
const WINTER_DOLLAR = 0.12;

/** Everything worth doing in winter, by rating for each week it takes. */
function winterPlan(G: ParkState, me: PlayerState, style: BotStyle): BotMove {
	const cash = me.cash ?? 0;
	const weeksLeft = CONFIG.weeks - me.week;
	const second = secondAction(G, me.id) ? G.acted!.action : null;
	const found: { m: BotMove; score: number }[] = [];
	const add = (m: BotMove, value: number, weeks: number) => value > 0.3 && weeks <= weeksLeft && checkMove(G, me.id, m.move, m.args) === true && found.push({ m, score: value / weeks });
	if (second !== 'build') {
		const seen = new Set<string>();
		for (const { ride, move, cost } of [...me.held.map((ride) => ({ ride, move: 'install', cost: 0 })), ...NEW_RIDES.filter((r) => forSale(G, r.name) && r.cost <= cash).map((r) => ({ ride: r.name, move: 'build', cost: r.cost }))]) {
			const def = RIDES[ride];
			if (def.weeks > weeksLeft || seen.has(ride)) continue;
			seen.add(ride);
			// Some of the bot's taste still counts, but the finish line matters more.
			const base = rideValue(G, ride) - def.rating + appeal(G, me, ride, style) / 2 - cost * WINTER_DOLLAR;
			const spot = bestSpot(me, ride);
			if (spot) add({ move, args: [ride, spot.placement] }, base + spot.gain, def.weeks);
			const swap = bestSwap(G, me, ride);
			if (swap) add({ move, args: [ride, swap.placement] }, base + swap.gain - swap.lost, def.weeks);
		}
	}
	if (second !== 'build') for (const s of visionStalls(me)) add(s.m, s.gain, s.weeks);
	if (needsBackRow(me)) add({ move: 'unlockRow', args: [] }, 1.2, 1);
	if (second !== 'build') found.push(...sceneryPlans(G, me));
	if (second !== 'headliner') {
		const line = countGuests(me.line);
		const seats = openSeats(me);
		const bySeats = ridesWithSeats(me).sort((a, b) => seatsOn(me, b) - seatsOn(me, a));
		for (const job of HEADLINERS.filter((j) => G.headliners.includes(j.id))) {
			const picks = pickGuests(me, G.town, Math.min(HEADLINER.posters, G.town.length));
			const choice = job.id === 'crew' || job.id === 'train' ? bySeats[0]?.uid : job.id === 'posters' ? picks : undefined;
			const worth: Record<HeadlinerId, number> = {
				crew: bySeats[0] ? Math.min(line, seatsOn(me, bySeats[0])) : 0,
				train: 1.2,
				parade: HEADLINER.parade / 2,
				posters: line + HEADLINER.posters <= CONFIG.lineLimit ? picks.filter((t) => wanted(me, t) > 0).length + (line < seats ? 0.4 : 0) : 0,
				tickets: line * WINTER_DOLLAR,
				sponsor: 2 * WINTER_DOLLAR * GUEST_TYPES.filter((t) => me.rides.some((r) => r.open && RIDES[r.ride].type === t)).length,
				celebrity: 1.8,
				barge: G.shows.length > qualifiedShows(G, me.id).length ? cash * 0.08 : 0,
				food: Math.min(4, 2 * me.rides.filter((r) => r.open && RIDES[r.ride].type === 'Stall').length),
				performers: Math.max(0, Math.min(3, line - seats)),
				photos: me.rides.filter((r) => r.open && RIDES[r.ride].seats > 1).length * Math.min(1, line / Math.max(1, seats)),
			};
			add({ move: 'headliner', args: [job.id, choice] }, worth[job.id] - job.cost * WINTER_DOLLAR, job.weeks);
		}
	}
	const best = found.sort((a, b) => b.score - a.score)[0];
	// A Dress Rehearsal gives 1 rating (half a point) a week, so it beats anything smaller once few enough weeks are left.
	const rehearse = rehearsalRating(me, weeksLeft) === weeksLeft && (best?.score ?? 0) < 0.5;
	return best && !rehearse ? best.m : { move: 'rest', args: [] };
}

export function botDecision(G: ParkState, seat: string, rand: () => number = Math.random, style = styleOf(G, seat)): BotMove | null {
	if (!actors(G).includes(seat)) return null;
	const me = G.players[seat];
	const cash = me.cash ?? 0;
	const ok = (m: BotMove) => checkMove(G, seat, m.move, m.args) === true;

	if (G.stage === 'setup') {
		if (mapPicker(G)) {
			const free = (Object.keys(MAPS) as MapId[]).filter((m) => mapOwner(G, m) === undefined);
			return { move: 'chooseMap', args: [free[Math.floor(rand() * free.length)]] };
		}
		// VISIONS runs from the easiest to the hardest.
		const easiest = VISIONS.map((v) => v.name);
		return { move: 'keepVision', args: [me.visionsDealt.find((v) => v === style.vision) ?? [...me.visionsDealt].sort((a, b) => easiest.indexOf(a) - easiest.indexOf(b))[0]] };
	}
	if (G.stage === 'play') {
		if (overLimit(me)) return { move: 'returnGuests', args: [pickGuests(me, GUEST_TYPES.flatMap((t) => Array<GuestType>(me.line[t]).fill(t)), overLimit(me), false)] };
		const m = playDecision(G, me, rand, style);
		if (secondAction(G, seat) && !ok(m)) {
			// It wants to do the same again, so fit in a job or wait for the next turn.
			const job = isWinter(G) || actionOf(m.move) === 'seasonJob' ? null : bestJob(G, me);
			return job && job.score >= JOB_WORTH ? job.m : { move: 'pass', args: [] };
		}
		return ok(m) ? m : { move: 'rest', args: [] };
	}
	if (G.stage === 'auction' && G.auction) {
		const worth = (ride: string) => {
			const swap = bestSpot(me, ride) ? null : bestSwap(G, me, ride);
			const value = rideValue(G, ride) + appeal(G, me, ride, style);
			const far = bestSpot(me, ride) ? 0 : (nearestSpot(me, [ride])?.squares ?? Infinity) * DISTANCE;
			return ((style.bids ?? 1) * Math.max(0, value - Math.min(far, swap?.lost ?? Infinity))) / DOLLAR / 2;
		};
		if (G.auction.lot == null) {
			const lots = G.lots.map((l, i) => ({ i, l })).filter(({ l }) => l.status === 'open');
			lots.sort((a, b) => worth(b.l.ride) - RIDES[b.l.ride].minBid - (worth(a.l.ride) - RIDES[a.l.ride].minBid));
			return { move: 'nominate', args: [lots[0].i] };
		}
		const ride = G.lots[G.auction.lot].ride;
		const limit = Math.min(cash, Math.round(worth(ride) * BID_SHARE * (0.7 + rand() * 0.6)));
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

