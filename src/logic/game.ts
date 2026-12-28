import type { Game } from 'boardgame.io';
import { defineGame } from '@engine/client';
import type { BaseGameState } from '@engine/client';
import { CONFIG, GUEST_TYPES, HEADLINER, HEADLINERS, MAPS, NEW_RIDES, OLD_RIDE, PATH_PIECES, RIDES, SEASON_JOB, SEASON_JOBS, SEASONS, SHOWS, USED_RIDES, VISIONS, type GuestType, type HeadlinerId, type MapId, type SeasonJobId } from '../data/gameConfig';
import { countGuests, guestText, listGuests, mascotScore, meetsVision, morningScore, noGuests, openSeats, previewDay, ridesWithSeats, seatsOn, tally, type Seating } from './guests';
import { cellKey, checkDemolish, checkPath, checkRide, demolish, ferryRuns, lockedRows, mascotReach, newCircles, newVisits, openRides, overlappedRides, pieceCells, placedCells, previewPark, refreshPark, startPark, wornRide } from './park';
import { HIDDEN, type Cell, type Lot, type ParkGameOver, type ParkState, type Placement, type PlayerState, type Score } from './types';

const INVALID_MOVE = 'INVALID_MOVE' as const;

interface Random {
	Shuffle: <T>(deck: T[]) => T[];
	Die: (sides: number) => number;
}
interface MoveCtx {
	G: ParkState;
	playerID: string;
	random: Random;
	events: { endTurn: (arg: { next: string }) => void; setActivePlayers: (arg: { value: Record<string, string> }) => void };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export const quarterLine = (G: ParkState) => G.quarter * CONFIG.quarterLength;
export const seats = (G: ParkState) => Object.keys(G.players);
export const showDef = (name: string) => SHOWS.find((s) => s.name === name)!;
export const usesDealer = (G: ParkState) => G.dealer;
/** Matches from an earlier version of the rules can't be read or continued. */
export const isCurrentRules = (G: ParkState) => G.rules === CONFIG.rules;
export const season = (G: ParkState) => SEASONS[G.quarter - 1];
export const isWinter = (G: ParkState) => G.quarter === SEASONS.length;
const cashOf = (p: PlayerState) => p.cash ?? 0;
/** Guests this player has to put back before anyone goes on. */
export const overLimit = (p: PlayerState) => Math.max(0, countGuests(p.line) - CONFIG.lineLimit);

/** Lowest rating first. Tied, the one who reached the last line later counts as lower. */
const lowestFirst = (G: ParkState) => (a: string, b: string) => G.players[a].rating - G.players[b].rating || G.players[b].lineOrder! - G.players[a].lineOrder!;

/** Calendar order: furthest back acts; on a tie, whoever arrived most recently. */
function nextOnCalendar(G: ParkState): string | null {
	const waiting = Object.values(G.players).filter((p) => p.lineOrder == null);
	waiting.sort((a, b) => a.week - b.week || b.arrival - a.arrival);
	return waiting[0]?.id ?? null;
}

/** Moves that are the same action in the rulebook. Only one of each per turn. */
const SAME_ACTION: Record<string, string> = { install: 'build', layPiece: 'layPaths' };
export const actionOf = (move: string) => SAME_ACTION[move] ?? move;
/** This player has done one action this turn, and may do a different one. */
export const secondAction = (G: ParkState, seat: string) => G.stage === 'play' && G.acted?.seat === seat;

/** Whoever picks a map next: the last player in turn order goes first. Null once everyone has one. */
export function mapPicker(G: ParkState): string | null {
	if (!G.chooseMaps) return null;
	return Object.values(G.players).filter((p) => !p.map).sort((a, b) => a.arrival - b.arrival)[0]?.id ?? null;
}

/** Who already has this map. There's one board of each, except the standard map. */
export const mapOwner = (G: ParkState, map: MapId) => (map === 'Standard' ? undefined : Object.values(G.players).find((p) => p.map === map)?.id);

/** Seats that can act right now (several, when everyone decides at once). */
export function actors(G: ParkState): string[] {
	const undecided = (done: (p: PlayerState) => boolean) => Object.values(G.players).filter((p) => !done(p)).map((p) => p.id);
	if (!isCurrentRules(G)) return [];
	switch (G.stage) {
		case 'setup': {
			const picker = mapPicker(G);
			return picker ? [picker] : undecided((p) => p.vision != null);
		}
		case 'play': {
			const next = Object.values(G.players).find(overLimit)?.id ?? G.acted?.seat ?? nextOnCalendar(G);
			return next == null ? [] : [next];
		}
		case 'auction':
			if (!G.auction) return [];
			return G.auction.lot == null ? [G.auction.nominator] : seats(G).filter((s) => G.auction!.bids[s] === undefined);
		case 'morning':
			return undecided((p) => !!p.seated);
		case 'wander':
			return G.wanderer ? [G.wanderer] : [];
		case 'opening':
			return seats(G).filter((s) => G.showBids[s] === undefined);
	}
	return [];
}

/** Most Overtime this build can use: it always takes at least 1 week. */
export function maxOvertime(p: PlayerState, ride: string, cells: Cell[]): number {
	return buildWeeks(p, ride, cells) - 1;
}
/** Weeks a build takes before Overtime. */
export function buildWeeks(p: PlayerState, ride: string, cells: Cell[]): number {
	return Math.max(1, RIDES[ride].weeks - newCircles(p, cells).reduce((n, c) => n + (c.skip ?? 0), 0));
}

/** Parks a wandering guest could go to. */
export function wanderTargets(G: ParkState, seat: string): string[] {
	return seats(G).filter((s) => s !== seat && freeSeats(G.players[s]).length);
}
const freeSeats = (p: PlayerState) => ridesWithSeats(p).filter((r) => (r.afternoon?.length ?? 0) < seatsOn(p, r));

/** Shows this player meets the requirement for. */
export function qualifiedShows(G: ParkState, seat: string): string[] {
	return G.shows.filter((name) => G.players[seat].jobs.includes('barge') || openRides(G.players[seat], showDef(name).type) >= showDef(name).needed);
}

/** What a player can spend weeks on. */
const ACTIONS = ['build', 'install', 'finishBuild', 'layPaths', 'layPiece', 'advertise', 'unlockRow', 'demolish', 'restoreOldRide', 'tearDownOldRide', 'headliner', 'seasonJob', 'rest'];

const isGuestList = (x: unknown): x is GuestType[] => Array.isArray(x) && x.every((t) => GUEST_TYPES.includes(t as GuestType));
const hasGuests = (p: PlayerState, list: GuestType[]) => GUEST_TYPES.every((t) => tally(list)[t] <= p.line[t]);
const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/** true, or why the move isn't allowed. Shared by the UI and the server. */
export function checkMove(G: ParkState, seat: string, name: string, args: unknown[]): true | string {
	if (!isCurrentRules(G)) return 'This match was started under earlier rules';
	const me = G.players?.[seat];
	if (!me) return 'You are not in this game';
	if (!actors(G).includes(seat)) return 'Not your turn';
	const cash = cashOf(me);

	const isPlacement = (p: unknown): p is Placement => {
		const pl = p as Placement;
		return !!pl && isInt(pl.row) && isInt(pl.col) && isInt(pl.rotation) && typeof pl.flipped === 'boolean';
	};
	const walks = (to: unknown, park = me): true | string => (to == null || (Array.isArray(to) && mascotReach(park, CONFIG.mascotSteps).some((c) => c[0] === to[0] && c[1] === to[1])) ? true : 'Your mascot can\'t walk that far');
	const placement = (ride: string, pl: unknown, overtime: unknown, cost: number): true | string => {
		if (!isPlacement(pl)) return 'Choose where it goes';
		const cells = placedCells(ride, pl);
		const fits = checkRide(me, ride, cells);
		return fits === true ? affordsOvertime(overtime, maxOvertime(me, ride, cells), cost) : fits;
	};
	const affordsOvertime = (weeks: unknown = 0, max: number, cost: number): true | string => {
		if (!isInt(weeks) || weeks < 0) return 'Skip a whole number of weeks';
		if (weeks > max) return 'A build always takes at least 1 week';
		return cash >= cost + weeks * CONFIG.overtimeCost ? true : `That costs $${cost + weeks * CONFIG.overtimeCost} with Overtime`;
	};

	if (ACTIONS.includes(name)) {
		if (G.stage !== 'play') return 'You can only do that during a season';
		if (overLimit(me)) return `Your line holds ${CONFIG.lineLimit} guests. Put some back first`;
		if (me.carry && name !== 'finishBuild') return 'Finish your unfinished ride first';
		if (secondAction(G, seat) && G.acted!.action === actionOf(name)) return 'Already done this turn';
	}
	switch (name) {
		case 'build': {
			const def = Object.hasOwn(RIDES, String(args[0])) ? RIDES[String(args[0])] : null;
			if (!def || def.used) return 'No such ride';
			if (def.type !== 'Stall' && !(G.supply[def.name] > 0)) return `No ${def.name} left`;
			if (cash < def.cost) return `${def.name} costs $${def.cost}`;
			return placement(def.name, args[1], args[2], def.cost);
		}
		case 'install':
			if (!me.held.includes(String(args[0]))) return "You don't have that ride waiting";
			return placement(String(args[0]), args[1], args[2], 0);
		case 'finishBuild':
			return me.carry ? affordsOvertime(args[0], me.carry.weeks - 1, 0) : 'You have no unfinished ride';
		case 'layPiece': {
			const [piece, pl] = args;
			if (!G.pathShop.includes(String(piece))) return 'That path piece is not face up';
			if (!isPlacement(pl)) return 'Choose where it goes';
			const cells = pieceCells(String(piece), pl);
			const fits = checkPath(me, cells);
			return fits === true ? walks(args[2], previewPark(me, { cells })) : fits;
		}
		case 'demolish':
		case 'layPaths': {
			const cells = args[0] as Cell[];
			if (!Array.isArray(cells) || !cells.length || !cells.every((c) => Array.isArray(c) && c.length === 2)) return 'Choose at least one square';
			if (name === 'layPaths' && cells.length > CONFIG.loosePerAction) return `At most ${CONFIG.loosePerAction} loose squares`;
			if (new Set(cells.map((c) => cellKey(...c))).size !== cells.length) return 'Choose different squares';
			if (name === 'demolish') return checkDemolish(me, cells);
			const fits = checkPath(me, cells);
			return fits === true ? walks(args[1], previewPark(me, { cells })) : fits;
		}
		case 'restoreOldRide':
			if (!wornRide(me)) return 'You have no old ride to restore';
			if (me.week + OLD_RIDE.restoreWeeks > quarterLine(G)) return 'That runs past the end of the season';
			return cash >= OLD_RIDE.restoreCost ? true : `Restoring it costs $${OLD_RIDE.restoreCost}`;
		case 'tearDownOldRide': {
			const old = wornRide(me);
			if (!old) return 'You have no old ride to tear down';
			return [me.crewed, me.extraSeat].includes(old.uid) ? "It has a Headliner on it, so it can't be torn down" : true;
		}
		case 'rest':
			return true;
		case 'pass':
			return secondAction(G, seat) && !overLimit(me) ? true : 'You have to do an action first';
		case 'advertise':
			if (isWinter(G)) return "You can't advertise in winter";
			if (me.week + CONFIG.advertiseWeeks > quarterLine(G)) return 'That runs past the end of the season';
			return G.town.includes(args[0] as GuestType) ? walks(args[1]) : 'Choose a guest from the town';
		case 'returnGuests': {
			const over = G.stage === 'play' ? overLimit(me) : 0;
			const back = args[0] as GuestType[];
			if (!over) return 'Your line is not too long';
			if (!isGuestList(back) || back.length !== over) return `Choose ${plural(over, 'guest')} to put back`;
			return hasGuests(me, back) ? true : "You don't have those guests";
		}
		case 'seasonJob': {
			const job = SEASON_JOBS.find((j) => j.id === args[0]);
			if (!job || !G.seasonJobs.includes(job.id)) return 'That job is not on offer';
			if ((me.jobCards?.length ?? 0) >= CONFIG.jobsPerSeason) return `You've done ${CONFIG.jobsPerSeason} jobs this season`;
			if (me.week + job.weeks > quarterLine(G)) return 'That runs past the end of the season';
			const can = walks(args[2]);
			if (can !== true) return can;
			const choice = args[1];
			if (job.id === 'late' || job.id === 'paint') {
				if (!me.rides.some((r) => r.open && r.uid === choice && RIDES[r.ride].type !== 'Stall')) return 'Choose one of your open rides';
				return job.id === 'paint' && me.painted?.includes(String(choice)) ? 'That ride is already painted' : true;
			}
			if (job.id === 'radio') return G.town.includes(choice as GuestType) ? true : 'Choose a guest from the town';
			if (job.id === 'balloons') {
				const { give, take } = (choice ?? {}) as { give: GuestType[]; take: GuestType[] };
				if (!isGuestList(give) || !isGuestList(take) || !give.length || give.length !== take.length || give.length > SEASON_JOB.swap) return 'Choose guests to swap';
				return hasGuests(me, give) && GUEST_TYPES.every((t) => tally(take)[t] <= tally(G.town)[t]) ? true : 'Those guests are not there';
			}
			return true;
		}
		case 'headliner': {
			const job = HEADLINERS.find((j) => j.id === args[0]);
			if (!job) return 'No such card';
			if (!isWinter(G)) return 'Headliners are only for winter';
			if (!G.headliners.includes(job.id)) return 'That card is not on offer';
			if (me.week + job.weeks > quarterLine(G)) return `There aren't ${plural(job.weeks, 'week')} left`;
			if (cash < job.cost) return `${job.name} costs $${job.cost}`;
			if (job.id === 'crew' || job.id === 'train') return ridesWithSeats(me).some((r) => r.uid === args[1]) ? true : 'Choose one of your open rides';
			if (job.id === 'posters') {
				const picks = args[1] as GuestType[];
				const needed = Math.min(HEADLINER.posters, G.town.length);
				if (!isGuestList(picks) || picks.length !== needed) return `Choose ${plural(needed, 'guest')} from the town`;
				const town = tally(G.town);
				return GUEST_TYPES.every((t) => tally(picks)[t] <= town[t]) ? true : 'Those guests are not in the town';
			}
			return true;
		}
		case 'chooseMap':
			if (G.stage !== 'setup' || !mapPicker(G)) return 'Maps are chosen before the game';
			if (!Object.hasOwn(MAPS, String(args[0]))) return "That map isn't in this game";
			return mapOwner(G, args[0] as MapId) === undefined ? true : 'Someone else has that map';
		case 'keepVision':
			if (G.stage !== 'setup') return 'Visions are chosen before the game';
			if (mapPicker(G)) return 'Choose a map first';
			return me.visionsDealt.includes(String(args[0])) ? true : 'You were not dealt that vision';
		case 'seatGuests': {
			if (G.stage !== 'morning') return 'It is not opening morning';
			const seating = args[0] as Seating;
			if (!seating || typeof seating !== 'object' || Array.isArray(seating)) return 'Choose who sits where';
			for (const [uid, list] of Object.entries(seating)) {
				const ride = ridesWithSeats(me).find((r) => r.uid === uid);
				if (!ride || !isGuestList(list)) return 'Guests can only sit on your open rides';
				if (list.length > seatsOn(me, ride)) return `${ride.ride} has ${plural(seatsOn(me, ride), 'seat')}`;
			}
			return hasGuests(me, Object.values(seating).flat()) ? true : "You don't have that many guests";
		}
		case 'sendGuest':
			if (G.stage !== 'wander') return 'Nobody is wandering yet';
			return wanderTargets(G, seat).includes(String(args[0])) ? true : 'That park has no empty seat';
		case 'unlockRow':
			if (!lockedRows(me)) return 'Every row is cleared';
			return cash >= CONFIG.unlockRowCost ? true : `Clearing a row costs $${CONFIG.unlockRowCost}`;
		case 'nominate': {
			if (G.stage !== 'auction' || !G.auction || G.auction.lot != null) return 'Not time to choose a ride';
			const lot = isInt(args[0]) ? G.lots[args[0]] : undefined;
			return lot?.status === 'open' ? true : 'That ride is gone';
		}
		case 'bid': {
			if (G.stage !== 'auction' || G.auction?.lot == null) return 'Nothing to bid on';
			const amount = args[0];
			const min = RIDES[G.lots[G.auction.lot].ride].minBid;
			if (!isInt(amount) || amount < 0) return 'Bid a whole number of dollars';
			if (amount === 0) return true;
			if (amount < min) return `The minimum bid is $${min}`;
			if (amount > cash) return `You only have $${cash}`;
			return true;
		}
		case 'commitShows': {
			if (G.stage !== 'opening') return 'The shows have not started';
			const split = args[0] as Record<string, number>;
			if (!split || typeof split !== 'object' || Array.isArray(split)) return 'Choose your show bids';
			const ok = qualifiedShows(G, seat);
			let total = 0;
			for (const [show, amount] of Object.entries(split)) {
				if (!isInt(amount) || amount < 0) return 'Bid a whole number of dollars';
				if (amount > 0 && !ok.includes(show)) return `Your park doesn't qualify for the ${show}`;
				total += amount;
			}
			return total <= cash ? true : `You only have $${cash}`;
		}
	}
	return 'Unknown move';
}

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------

/** Public, readable log. Never put hidden bids, cash totals or deck order here. */
function log(G: ParkState, seat: string | null, text: string) {
	G.log.push({ seat, text });
}

/** Full playtest record; stripped from clients until the game is over. */
function record(G: ParkState, type: string, seat: string | null, data: Record<string, unknown> = {}) {
	G.record.push({
		n: G.record.length + 1,
		type,
		seat,
		quarter: G.quarter,
		data,
		after: Object.fromEntries(Object.values(G.players).map((p) => [p.id, { week: p.week, cash: cashOf(p), rating: p.rating }])),
	});
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

/** Move along the calendar, stopping at the line. Returns the weeks left over. */
function advance(G: ParkState, p: PlayerState, weeks: number): number {
	const line = quarterLine(G);
	const target = Math.min(line, p.week + weeks);
	const left = p.week + weeks - target;
	p.week = target;
	p.arrival = ++G.counter;
	if (p.week === line) p.lineOrder = Object.values(G.players).filter((o) => o.lineOrder != null).length + 1;
	return left;
}

/** Spend weeks building a ride; it opens once they are all spent. */
function construct(G: ParkState, p: PlayerState, uid: string, weeks: number) {
	const left = advance(G, p, weeks);
	const ride = p.rides.find((r) => r.uid === uid)!;
	p.carry = left > 0 ? { uid, weeks: left } : null;
	if (left > 0) {
		log(G, p.id, isWinter(G) ? `will not finish ${ride.ride} before the Grand Opening` : `has ${plural(left, 'week')} left on ${ride.ride}, to finish next season`);
		return;
	}
	const logMap = watchMap(G, p);
	ride.built = true;
	if (isWinter(G)) ride.debut = true;
	const wasOpen = new Set(p.rides.filter((r) => r.open).map((r) => r.uid));
	refreshPark(p);
	log(G, p.id, ride.open ? `opened ${ride.ride}` : `finished ${ride.ride}, closed until a path connects it to the gate`);
	logMap();
	logOpenings(G, p, wasOpen, uid);
}

function drawToLine(G: ParkState, p: PlayerState, n: number): GuestType[] {
	const drawn = Array.from({ length: n }, () => G.bag.pop()).filter((t): t is GuestType => !!t);
	for (const t of drawn) p.line[t]++;
	return drawn;
}

function refillTown(G: ParkState) {
	while (G.town.length < CONFIG.townSize && G.bag.length) G.town.push(G.bag.pop()!);
}

/** Remember where a map's special rule stands, and log it if the park has just set it off. */
function watchMap(G: ParkState, p: PlayerState): () => void {
	const before = { ferry: ferryRuns(p), linked: p.linked };
	return () => {
		if (!before.ferry && ferryRuns(p)) log(G, p.id, 'started the ferry: the whole lake counts as path');
		if (!before.linked && p.linked) log(G, p.id, `joined both gates (+${MAPS[p.map!].street} rating)`);
	};
}

function logOpenings(G: ParkState, p: PlayerState, wasOpen: Set<string>, skip?: string) {
	for (const r of p.rides) if (r.open && !wasOpen.has(r.uid) && r.uid !== skip) log(G, p.id, `opened ${r.ride}`);
}

/**
 * After any play action: a second one, carry on with the calendar, or resolve the quarter.
 * A player who is still furthest back would go again anyway, so that's simply a new turn.
 */
function afterAction(c: MoveCtx, action?: string) {
	if (action) {
		const more = !c.G.acted && c.G.players[c.playerID].lineOrder == null && nextOnCalendar(c.G) !== c.playerID;
		c.G.acted = more ? { seat: c.playerID, action: actionOf(action) } : null;
	}
	// A line that's too long is settled before anything else.
	if (!Object.values(c.G.players).some(overLimit) && nextOnCalendar(c.G) == null) endQuarter(c);
	passControl(c);
}

/** Tell boardgame.io who acts next. */
function passControl({ G, events }: MoveCtx) {
	const next = actors(G);
	if (G.stage === 'play' && next.length) events.endTurn({ next: next[0] });
	else if (next.length) events.setActivePlayers({ value: Object.fromEntries(next.map((s) => [s, G.stage])) });
}

function endQuarter(c: MoveCtx) {
	const { G } = c;
	log(G, null, `${season(G)} ends.`);
	if (isWinter(G)) return startOpening(c);
	log(G, null, 'Preview day!');
	for (const p of Object.values(G.players)) {
		const day = previewDay(p);
		G.previews[p.id] = day;
		p.cash = cashOf(p) + day.total;
		log(G, p.id, `earned $${day.total}${day.rides.length ? `: ${day.rides.map((r) => `${r.ride} $${r.paid}`).join(', ')}` : ''}`);
	}
	record(G, 'previewDay', null, { ...G.previews });
	startAuction(c);
}

function startNextQuarter(c: MoveCtx) {
	const { G } = c;
	G.auction = null;
	G.dealerDeck = [];
	for (const p of Object.values(G.players)) {
		p.visited = [];
		p.jobCards = [];
	}
	G.quarter++;
	G.stage = 'play';
	for (const p of Object.values(G.players)) p.lineOrder = null;
	log(G, null, `${season(G)} begins.`);
	if (isWinter(G)) {
		for (const p of Object.values(G.players)) p.renovations = CONFIG.renovations;
		G.headlinerDeck = c.random.Shuffle(HEADLINERS.map((j) => j.id));
		G.headliners = G.headlinerDeck.splice(-CONFIG.headlinersShown);
	}
	if (isWinter(G)) G.lots = [];
	else revealLots(G, c.random);
	dealSeasonJobs(G, c.random);
	record(G, 'seasonStart', null, { lots: G.lots.map((l) => ({ ...l })) });
}

// ---------------------------------------------------------------------------
// Auction
// ---------------------------------------------------------------------------

/** Every job card goes back in the deck, and new ones come up. Winter has its own list. */
function dealSeasonJobs(G: ParkState, random: Random) {
	const cards = isWinter(G) ? [] : SEASON_JOBS.flatMap((j) => Array<SeasonJobId>(CONFIG.jobCopies).fill(j.id));
	G.jobDeck = random.Shuffle(cards);
	G.seasonJobs = [];
	while (G.jobDeck.length && G.seasonJobs.length < CONFIG.jobsShown) G.seasonJobs.push(drawJob(G)!);
}
/** The next job card, passing over any that match one already face up, unless there's nothing else left. */
function drawJob(G: ParkState): SeasonJobId | undefined {
	const fresh = G.jobDeck.filter((id) => !G.seasonJobs.includes(id)).pop();
	return G.jobDeck.splice(fresh ? G.jobDeck.lastIndexOf(fresh) : -1, 1)[0];
}

function revealLots(G: ParkState, random: Random) {
	const names = G.usedDeck.splice(0, CONFIG.lotsPerAuction[seats(G).length]);
	const hot = new Set(usesDealer(G) ? random.Shuffle(names.map((_, i) => i)).slice(0, CONFIG.hotLots) : []);
	G.lots = names.map((ride, i): Lot => ({ ride, hot: hot.has(i), status: 'open' }));
	log(G, null, `Next auction: ${G.lots.map((l) => l.ride + (l.hot ? ' (hot)' : '')).join(', ')}.`);
}

/** Every seat in table order, starting from this one. */
function around(G: ParkState, seat: string): string[] {
	const all = seats(G);
	const i = all.indexOf(seat);
	return [...all.slice(i), ...all.slice(0, i)];
}

/** Enough shuffled copies of the Dealer's cards to get through every lot without reshuffling. */
function dealerDeck(G: ParkState, random: Random): number[] {
	if (!usesDealer(G)) return [];
	const needed = G.lots.reduce((n, l) => n + (l.hot ? CONFIG.dealerCardsForHotLot : 1), 0);
	return random.Shuffle(Array.from({ length: Math.ceil(needed / CONFIG.dealerCards.length) }, () => CONFIG.dealerCards).flat());
}

function startAuction(c: MoveCtx) {
	const { G, random } = c;
	G.stage = 'auction';
	G.dealerDeck = dealerDeck(G, random);
	G.auctionResults = [];
	const [first] = seats(G).sort(lowestFirst(G));
	log(G, null, 'The auction begins.');
	nextNomination(c, first);
}

function nextNomination(c: MoveCtx, nominator: string) {
	const { G } = c;
	if (G.lots.some((l) => l.status === 'open')) G.auction = { nominator, lot: null, bids: {} };
	else startNextQuarter(c);
}

function resolveLot(c: MoveCtx) {
	const { G } = c;
	const a = G.auction!;
	const lot = G.lots[a.lot!];
	const bids = { ...a.bids };
	const anyBid = Object.values(bids).some((b) => b > 0);
	// The Dealer only bids against somebody.
	const cards = usesDealer(G) && anyBid ? G.dealerDeck.splice(0, lot.hot ? CONFIG.dealerCardsForHotLot : 1) : [];
	const dealerBid = cards.length ? RIDES[lot.ride].minBid + Math.max(...cards) : null;
	// Highest bid; player ties go to whoever reached the line first, and players beat the Dealer on ties.
	const [best] = seats(G).sort((x, y) => bids[y] - bids[x] || G.players[x].lineOrder! - G.players[y].lineOrder!);
	const winner = anyBid && bids[best] >= (dealerBid ?? 0) ? best : null;
	const price = winner ? bids[best] : (dealerBid ?? 0);
	G.auctionResults.push({ ride: lot.ride, hot: lot.hot, bids, dealerCards: cards, dealerBid, winner, price });
	if (winner) {
		const p = G.players[winner];
		p.cash = cashOf(p) - price;
		p.held.push(lot.ride);
		lot.status = 'sold';
		lot.winner = winner;
		lot.price = price;
		log(G, winner, `won ${lot.ride} for $${price}${dealerBid == null ? '' : ` (Dealer bid $${dealerBid})`}`);
	} else if (!anyBid) {
		lot.status = 'unsold';
		log(G, null, `Nobody wanted ${lot.ride}, so it leaves the game.`);
	} else {
		lot.status = 'dealer';
		log(G, null, `The Scrap Dealer took ${lot.ride} with $${dealerBid}.`);
	}
	record(G, 'auctionResult', winner, { ride: lot.ride, hot: lot.hot, nominator: a.nominator, bids, dealerCards: cards, dealerBid, price });
	nextNomination(c, around(G, a.nominator)[1]);
}

// ---------------------------------------------------------------------------
// Grand Opening
// ---------------------------------------------------------------------------

function startOpening(c: MoveCtx) {
	const { G, random } = c;
	G.stage = 'morning';
	G.bag = random.Shuffle([...G.bag, ...G.town]);
	G.town = [];
	log(G, null, 'The Grand Opening! Every rating is cut in half, except for rides that opened in winter.');
	for (const p of Object.values(G.players)) {
		const debut = p.rides.reduce((n, r) => n + (r.debut ? r.rating : 0), 0);
		const start = Math.ceil((p.rating - debut) / 2) + debut;
		const parade = p.jobs.includes('parade') ? HEADLINER.parade : 0;
		p.score = { start, headliners: parade, morning: 0, mascot: 0, walkIns: 0, wanderers: 0, shows: 0, vision: 0 };
		p.rating = start + parade;
		log(G, p.id, `starts the day on ${p.rating} rating${debut ? `, with ${debut} from rides that opened in winter` : ''}`);
	}
	record(G, 'openingStart', null, { visions: Object.fromEntries(Object.values(G.players).map((p) => [p.id, p.vision])) });
	// Nothing to decide without guests or seats.
	for (const p of Object.values(G.players)) if (!countGuests(p.line) || !openSeats(p)) seatGuests(G, p, {});
	if (!actors(G).length) startAfternoon(c);
}

function gain(p: PlayerState, part: keyof Score, rating: number) {
	p.score![part] += rating;
	p.rating += rating;
}

function seatGuests(G: ParkState, p: PlayerState, seating: Seating) {
	const paid = p.rides.filter((r) => RIDES[r.ride].type === 'Stall').reduce((n, r) => n + r.income, 0);
	let cash = paid;
	let rating = 0;
	for (const r of p.rides) {
		r.morning = [...(seating[r.uid] ?? [])];
		for (const t of r.morning) p.line[t]--;
		if (!r.morning.length) continue;
		const s = morningScore(p, r, r.morning, seats(G).length);
		rating += s.rating;
		cash += s.cash;
	}
	if (p.jobs.includes('food')) gain(p, 'headliners', Math.min(HEADLINER.foodMax, HEADLINER.food * p.rides.filter((r) => r.open && RIDES[r.ride].type === 'Stall').length));
	const mascot = mascotScore(p, seating);
	p.seated = true;
	gain(p, 'morning', rating);
	gain(p, 'mascot', mascot);
	p.cash = cashOf(p) + cash;
	p.visionMet = meetsVision(p, p.vision, Object.fromEntries(p.rides.map((r) => [r.uid, r.morning!])));
	log(G, p.id, `seated ${plural(Object.values(seating).flat().length, 'guest')} for ${rating} rating${cash ? ` and $${cash}` : ''}${mascot ? `, and the mascot added ${mascot} rating` : ''}`);
	record(G, 'morning', p.id, { seating, rating, mascot, cash });
}

function startAfternoon(c: MoveCtx) {
	const { G } = c;
	log(G, null, 'Afternoon: the morning guests go home happy, and every seat is empty again.');
	for (const p of Object.values(G.players))
		if (p.jobs.includes('performers')) {
			const n = Math.min(HEADLINER.performers, countGuests(p.line));
			for (const t of listGuests(p.line).slice(0, n)) p.line[t]--;
			gain(p, 'headliners', n);
			if (n) log(G, p.id, `sent ${plural(n, 'waiting guest')} home happy with Street performers (+${n} rating)`);
		}
	const drawn: { guest: GuestType; to: string | null }[] = [];
	for (let i = 0; i < CONFIG.walkIns[seats(G).length] && G.bag.length; i++) {
		const guest = G.bag.pop()!;
		const spot = (s: string) => freeSeats(G.players[s]).find((r) => RIDES[r.ride].type === guest);
		const celebrity = i < HEADLINER.celebrity ? seats(G).find((s) => G.players[s].jobs.includes('celebrity') && spot(s)) : undefined;
		const to = celebrity ?? seats(G).filter(spot).sort(lowestFirst(G))[0];
		drawn.push({ guest, to: to ?? null });
		if (!to) {
			log(G, null, `A ${guest} guest walked in, found no seat and went home.`);
			continue;
		}
		const ride = spot(to)!;
		(ride.afternoon ??= []).push(guest);
		gain(G.players[to], 'walkIns', CONFIG.walkInRating);
		log(G, to, `welcomed a ${guest} walk-in on ${ride.ride} (+${CONFIG.walkInRating} rating)`);
	}
	record(G, 'walkIns', null, { drawn });
	G.stage = 'wander';
	wander(c, seats(G).sort(lowestFirst(G))[0]);
}

/** Send waiting guests off one at a time, stopping whenever a player has a choice of parks. */
function wander(c: MoveCtx, from: string) {
	const { G } = c;
	G.wanderer = null;
	for (let seat = from, passed = 0; passed < seats(G).length; seat = around(G, seat)[1]) {
		const targets = countGuests(G.players[seat].line) ? wanderTargets(G, seat) : [];
		if (targets.length > 1) {
			G.wanderer = seat;
			return;
		}
		if (targets.length) sendGuest(G, seat, targets[0]);
		passed = targets.length ? 0 : passed + 1;
	}
	for (const p of Object.values(G.players)) p.line = noGuests();
	startShows(c);
}

function sendGuest(G: ParkState, seat: string, to: string) {
	const guest = listGuests(G.players[seat].line)[0];
	G.players[seat].line[guest]--;
	const host = G.players[to];
	const ride = freeSeats(host)[0];
	(ride.afternoon ??= []).push(guest);
	gain(host, 'wanderers', CONFIG.wandererRating);
	log(G, seat, `lost a tired ${guest} guest to {@${to}} (+${CONFIG.wandererRating} rating for them)`);
	record(G, 'wanderer', seat, { guest, to });
}

function startShows(c: MoveCtx) {
	const { G } = c;
	G.stage = 'opening';
	log(G, null, `Night falls. Shows: ${G.shows.join(', ')}.`);
	for (const s of seats(G)) {
		if (!qualifiedShows(G, s).length) {
			G.showBids[s] = {};
			log(G, s, "doesn't qualify for any show");
		}
	}
	if (!actors(G).length) finishOpening(G);
}

function finishOpening(G: ParkState) {
	for (const show of G.shows) {
		const bids = Object.fromEntries(seats(G).map((s) => [s, G.showBids[s][show] ?? 0]));
		// Tied bids go to the lower rating.
		const [best] = seats(G).sort(lowestFirst(G)).sort((x, y) => bids[y] - bids[x]);
		const winner = bids[best] >= CONFIG.minShowBid ? best : null;
		G.showResults.push({ show, bids, winner });
		if (winner) {
			G.players[winner].showsWon.push(show);
			gain(G.players[winner], 'shows', CONFIG.showRating);
			log(G, winner, `won the ${show} with $${bids[winner]} (+${CONFIG.showRating} rating)`);
		} else log(G, null, `Nobody won the ${show}.`);
	}
	for (const p of Object.values(G.players)) p.cash = cashOf(p) - Object.values(G.showBids[p.id]).reduce((n, b) => n + b, 0);
	for (const s of seats(G).sort(lowestFirst(G))) {
		const p = G.players[s];
		if (p.visionMet) gain(p, 'vision', CONFIG.visionRating);
		log(G, s, `revealed ${p.vision}: ${p.visionMet ? `achieved (+${CONFIG.visionRating} rating)` : 'not achieved'}`);
	}
	G.stage = 'over';
	const won = winners(G);
	for (const w of won) log(G, w, won.length > 1 ? 'shares the victory' : 'wins the game');
	record(G, 'gameOver', won[0], { shows: G.showResults.map((r) => ({ ...r })), scores: Object.fromEntries(Object.values(G.players).map((p) => [p.id, { ...p.score }])), ranking: ranking(G), winners: won });
}

const byResult = (a: PlayerState, b: PlayerState) => b.rating - a.rating || b.showsWon.length - a.showsWon.length;

/** Rating, then shows won. Anyone still tied is level. */
export function ranking(G: ParkState): string[] {
	return Object.values(G.players).sort(byResult).map((p) => p.id);
}
/** Several players if they tie on rating and shows. */
export function winners(G: ParkState): string[] {
	const first = G.players[ranking(G)[0]];
	return ranking(G).filter((s) => byResult(first, G.players[s]) === 0);
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

function placeRide(c: MoveCtx, name: string, placement: Placement, overtime: number) {
	const { G } = c;
	const p = G.players[c.playerID];
	const uid = `r${++G.counter}`;
	const cells = placedCells(name, placement);
	const weeks = buildWeeks(p, name, cells) - overtime;
	payOvertime(G, p, overtime);
	p.rides.push({ uid, ride: name, cells, built: false, open: false, rating: 0, income: 0 });
	for (const circle of newCircles(p, cells)) {
		p.circles.push(cellKey(...circle.cell));
		if (circle.cash) p.cash = cashOf(p) + circle.cash;
		if (circle.rating) p.circleRating += circle.rating;
		const drawn = circle.guests ? drawToLine(G, p, circle.guests) : [];
		const what = circle.cash ? `$${circle.cash}` : circle.rating ? `${circle.rating} rating` : circle.skip ? `${plural(circle.skip, 'week')} off the build` : guestText(drawn) || 'no guests, because the bag is empty';
		log(G, p.id, `covered a bonus circle: ${what}`);
	}
	refreshPark(p);
	construct(G, p, uid, weeks);
}

/**
 * Three matching pieces are no choice: they go under the pile for three new ones, as long as the pile holds another kind.
 * Late in the game the pile can be nothing but matching threes, so stop after going through it once.
 */
function refreshPathShop(G: ParkState) {
	for (let tries = Math.ceil(G.pathPile.length / CONFIG.piecesShown) + 1; tries > 0; tries--) {
		const kind = G.pathShop[0];
		if (G.pathShop.length < CONFIG.piecesShown || G.pathShop.some((x) => x !== kind) || G.pathPile.every((x) => x === kind)) return;
		G.pathPile.unshift(...G.pathShop);
		G.pathShop = G.pathPile.splice(-CONFIG.piecesShown).reverse();
		log(G, null, `All three path pieces were a ${kind}, so three new ones came up.`);
	}
}

/** The mascot walks, and gets a tip at each open ride beside it that it hasn't visited this season. */
function walk(G: ParkState, p: PlayerState, to: Cell | undefined) {
	if (!to || isWinter(G)) return;
	p.mascot = [to[0], to[1]];
	const fresh = newVisits(p, to);
	if (!fresh.length) return;
	(p.visited ??= []).push(...fresh.map((r) => r.uid));
	p.cash = cashOf(p) + fresh.length * CONFIG.mascotTip;
	log(G, p.id, `got $${fresh.length * CONFIG.mascotTip} in tips from the mascot's visit to ${fresh.map((r) => r.ride).join(' and ')}`);
}

function layPath({ G, playerID }: MoveCtx, cells: Cell[], text: string, mascotTo?: Cell) {
	const p = G.players[playerID];
	const wasOpen = new Set(p.rides.filter((r) => r.open).map((r) => r.uid));
	const logMap = watchMap(G, p);
	p.paths.push(...cells.map(([r, c]): Cell => [r, c]));
	refreshPark(p);
	advance(G, p, CONFIG.pathWeeks);
	log(G, p.id, text);
	walk(G, p, mascotTo);
	logMap();
	logOpenings(G, p, wasOpen);
}

/** Money a season job pays on the spot. */
export function jobCash(p: PlayerState, id: SeasonJobId, uid?: string): number {
	switch (id) {
		case 'trip':
			return Math.min(SEASON_JOB.tripMax, p.line.Family);
		case 'clean':
			return Math.min(SEASON_JOB.cleanMax, Math.floor(p.paths.length / SEASON_JOB.cleanPer));
		case 'late':
			return p.rides.find((r) => r.uid === uid)?.income ?? 0;
	}
	return 0;
}

function payOvertime(G: ParkState, p: PlayerState, weeks: number) {
	if (!weeks) return;
	p.cash = cashOf(p) - weeks * CONFIG.overtimeCost;
	log(G, p.id, `paid $${weeks * CONFIG.overtimeCost} Overtime to skip ${plural(weeks, 'week')}`);
}

const MOVES: Record<string, (c: MoveCtx, ...args: never[]) => void> = {
	build(c, name: string, placement: Placement, overtime = 0) {
		const p = c.G.players[c.playerID];
		const def = RIDES[name];
		p.cash = cashOf(p) - def.cost;
		if (def.type !== 'Stall') c.G.supply[name]--;
		const [old] = overlappedRides(p, name, placedCells(name, placement));
		log(c.G, p.id, `built ${name} for $${def.cost}${old ? `, replacing ${old.ride}` : ''} (${plural(def.weeks, 'week')})`);
		if (old) p.renovations!--;
		const wasOpen = p.rides.filter((r) => r.open);
		p.rides = p.rides.filter((r) => r !== old);
		placeRide(c, name, placement, overtime);
		for (const r of p.rides) if (!r.open && wasOpen.some((o) => o.uid === r.uid)) log(c.G, p.id, `closed ${r.ride}, which lost its path to the gate`);
		record(c.G, 'build', p.id, { ride: name, placement, overtime, ...(old ? { replaced: old.ride } : {}) });
		afterAction(c, 'build');
	},
	install(c, name: string, placement: Placement, overtime = 0) {
		const p = c.G.players[c.playerID];
		p.held.splice(p.held.indexOf(name), 1);
		const [old] = overlappedRides(p, name, placedCells(name, placement));
		log(c.G, p.id, `placed ${name}${old ? `, replacing ${old.ride}` : ''} (${plural(RIDES[name].weeks, 'week')})`);
		const wasOpen = p.rides.filter((r) => r.open);
		p.rides = p.rides.filter((r) => r !== old);
		placeRide(c, name, placement, overtime);
		for (const r of p.rides) if (!r.open && wasOpen.some((o) => o.uid === r.uid)) log(c.G, p.id, `closed ${r.ride}, which lost its path to the gate`);
		record(c.G, 'install', p.id, { ride: name, placement, overtime, ...(old ? { replaced: old.ride } : {}) });
		afterAction(c, 'install');
	},
	finishBuild(c, overtime = 0) {
		const p = c.G.players[c.playerID];
		const { uid, weeks } = p.carry!;
		payOvertime(c.G, p, overtime);
		construct(c.G, p, uid, weeks - overtime);
		record(c.G, 'finishBuild', p.id, { overtime });
		afterAction(c);
	},
	layPaths(c, cells: Cell[], mascotTo?: Cell) {
		layPath(c, cells, `laid ${plural(cells.length, 'loose path square')}`, mascotTo);
		record(c.G, 'layPaths', c.playerID, { cells });
		afterAction(c, 'layPaths');
	},
	layPiece(c, piece: string, placement: Placement, mascotTo?: Cell) {
		const { G } = c;
		const cells = pieceCells(piece, placement);
		const next = G.pathPile.pop();
		// The new piece takes the old one's place, so the others don't move.
		G.pathShop.splice(G.pathShop.indexOf(piece), 1, ...(next ? [next] : []));
		G.players[c.playerID].pathPieces.push({ piece, cells });
		layPath(c, cells, `laid a ${piece} path piece`, mascotTo);
		refreshPathShop(G);
		record(G, 'layPiece', c.playerID, { piece, cells, shop: [...G.pathShop] });
		afterAction(c, 'layPiece');
	},
	demolish(c, cells: Cell[]) {
		const { G } = c;
		const p = G.players[c.playerID];
		const wasOpen = p.rides.filter((r) => r.open).map((r) => r.uid);
		const stall = p.rides.find((r) => r.cells.some((a) => cellKey(...a) === cellKey(...cells[0])))?.ride;
		const piece = p.pathPieces.find((x) => x.cells.some((a) => cellKey(...a) === cellKey(...cells[0])))?.piece;
		demolish(p, cells);
		advance(G, p, CONFIG.demolishWeeks);
		log(G, p.id, `demolished ${stall ? `a ${stall}` : piece ? `a ${piece} path piece` : plural(cells.length, 'loose path square')}`);
		for (const r of p.rides) if (!r.open && wasOpen.includes(r.uid)) log(G, p.id, `closed ${r.ride}, which lost its path to the gate`);
		record(G, 'demolish', p.id, { cells, ...(stall ? { stall } : {}) });
		afterAction(c, 'demolish');
	},
	restoreOldRide(c) {
		const { G } = c;
		const p = G.players[c.playerID];
		p.cash = cashOf(p) - OLD_RIDE.restoreCost;
		wornRide(p)!.ride = OLD_RIDE.restored;
		refreshPark(p);
		advance(G, p, OLD_RIDE.restoreWeeks);
		log(G, p.id, `restored the ${OLD_RIDE.worn} for $${OLD_RIDE.restoreCost}`);
		record(G, 'restoreOldRide', p.id);
		afterAction(c, 'restoreOldRide');
	},
	tearDownOldRide(c) {
		const { G } = c;
		const p = G.players[c.playerID];
		p.rides = p.rides.filter((r) => r !== wornRide(p));
		refreshPark(p);
		advance(G, p, OLD_RIDE.tearDownWeeks);
		log(G, p.id, `tore down the ${OLD_RIDE.worn}`);
		record(G, 'tearDownOldRide', p.id);
		afterAction(c, 'tearDownOldRide');
	},
	rest(c) {
		const { G } = c;
		const p = G.players[c.playerID];
		const weeks = quarterLine(G) - p.week;
		const earned = isWinter(G) ? 0 : weeks * CONFIG.restCash;
		p.cash = cashOf(p) + earned;
		advance(G, p, weeks);
		log(G, p.id, `rested for ${plural(weeks, 'week')}${earned ? `, earning $${earned}` : ''}`);
		record(G, 'rest', p.id, { weeks });
		afterAction(c, 'rest');
	},
	advertise(c, pick: GuestType, mascotTo?: Cell) {
		const { G } = c;
		const p = G.players[c.playerID];
		G.town.splice(G.town.indexOf(pick), 1);
		p.line[pick]++;
		const drawn = drawToLine(G, p, 1);
		refillTown(G);
		advance(G, p, CONFIG.advertiseWeeks);
		log(G, p.id, `advertised: ${pick} from the town${drawn.length ? ` and ${drawn[0]} from the bag` : ''}`);
		walk(G, p, mascotTo);
		record(G, 'advertise', p.id, { pick, drawn });
		afterAction(c, 'advertise');
	},
	returnGuests(c, back: GuestType[]) {
		const { G } = c;
		const p = G.players[c.playerID];
		for (const t of back) p.line[t]--;
		G.bag = c.random.Shuffle([...G.bag, ...back]);
		log(G, p.id, `put ${guestText(back)} back in the bag`);
		record(G, 'returnGuests', p.id, { back });
		afterAction(c);
	},
	seasonJob(c, id: SeasonJobId, choice?: string | GuestType | { give: GuestType[]; take: GuestType[] }, mascotTo?: Cell) {
		const { G } = c;
		const p = G.players[c.playerID];
		const job = SEASON_JOBS.find((j) => j.id === id)!;
		// The new card takes the old one's place, so the others don't move.
		const at = G.seasonJobs.indexOf(id);
		G.seasonJobs.splice(at, 1);
		const next = drawJob(G);
		if (next) G.seasonJobs.splice(at, 0, next);
		(p.jobCards ??= []).push(id);
		const ride = p.rides.find((r) => r.uid === choice);
		const cash = jobCash(p, id, ride?.uid);
		p.cash = cashOf(p) + cash;
		if (id === 'paint') {
			(p.painted ??= []).push(ride!.uid);
			refreshPark(p);
		}
		const swap = id === 'radio' ? { give: [], take: [choice as GuestType] } : id === 'balloons' ? (choice as { give: GuestType[]; take: GuestType[] }) : null;
		if (swap) {
			for (const t of swap.give) p.line[t]--;
			for (const t of swap.take) {
				p.line[t]++;
				G.town.splice(G.town.indexOf(t), 1);
			}
			G.town.push(...swap.give);
			refillTown(G);
		}
		advance(G, p, job.weeks);
		log(G, p.id, `did a job: ${job.name}${ride ? ` on ${ride.ride}` : swap ? `: ${guestText(swap.take)}` : ''}${cash ? ` for $${cash}` : ''}`);
		walk(G, p, mascotTo);
		record(G, 'seasonJob', p.id, { job: id, choice, cash });
		afterAction(c, 'seasonJob');
	},
	headliner(c, id: HeadlinerId, choice?: string | GuestType[]) {
		const { G } = c;
		const p = G.players[c.playerID];
		const job = HEADLINERS.find((j) => j.id === id)!;
		const next = G.headlinerDeck.pop();
		G.headliners.splice(G.headliners.indexOf(id), 1, ...(next ? [next] : []));
		p.cash = cashOf(p) - job.cost;
		p.jobs.push(id);
		const ride = p.rides.find((r) => r.uid === choice)?.ride;
		let detail = '';
		if (id === 'crew') p.crewed = choice as string;
		if (id === 'train') p.extraSeat = choice as string;
		if (ride) detail = ` on ${ride}`;
		if (id === 'posters') {
			for (const t of choice as GuestType[]) {
				G.town.splice(G.town.indexOf(t), 1);
				p.line[t]++;
			}
			detail = `: ${guestText(choice as GuestType[])}`;
			refillTown(G);
		}
		if (id === 'sponsor') {
			const earned = HEADLINER.sponsor * GUEST_TYPES.filter((t) => p.rides.some((r) => r.open && RIDES[r.ride].type === t)).length;
			p.cash += earned;
			detail = ` for $${earned}`;
		}
		if (id === 'tickets') {
			const earned = countGuests(p.line) * HEADLINER.tickets;
			p.cash += earned;
			detail = ` for $${earned}`;
		}
		advance(G, p, job.weeks);
		log(G, p.id, `booked a Headliner: ${job.name}${detail}`);
		record(G, 'headliner', p.id, { job: id, choice });
		afterAction(c, 'headliner');
	},
	chooseMap(c, map: MapId) {
		const { G } = c;
		const p = G.players[c.playerID];
		p.map = map;
		p.cash = MAPS[map].cash;
		startPark(p);
		log(G, p.id, `builds on the ${map} map`);
		record(G, 'chooseMap', p.id, { map });
		passControl(c);
	},
	keepVision(c, name: string) {
		const { G } = c;
		const p = G.players[c.playerID];
		p.vision = name;
		p.map ??= 'Standard';
		record(G, 'keepVision', p.id, { kept: name, dealt: p.visionsDealt });
		if (!actors(G).length) {
			G.stage = 'play';
			log(G, null, 'Everyone has a secret vision. Spring begins.');
		}
		passControl(c);
	},
	seatGuests(c, seating: Seating) {
		const { G } = c;
		seatGuests(G, G.players[c.playerID], seating);
		if (!actors(G).length) startAfternoon(c);
		passControl(c);
	},
	sendGuest(c, to: string) {
		const { G } = c;
		sendGuest(G, c.playerID, to);
		wander(c, around(G, c.playerID)[1]);
		passControl(c);
	},
	unlockRow(c) {
		const { G } = c;
		const p = G.players[c.playerID];
		p.cash = cashOf(p) - CONFIG.unlockRowCost;
		p.lockedRows = lockedRows(p) - 1;
		advance(G, p, CONFIG.unlockRowWeeks);
		log(G, p.id, `cleared a back row for $${CONFIG.unlockRowCost}`);
		record(G, 'unlockRow', p.id, { left: p.lockedRows });
		afterAction(c, 'unlockRow');
	},
	pass(c) {
		c.G.acted = null;
		record(c.G, 'pass', c.playerID);
		afterAction(c);
	},
	nominate(c, index: number) {
		const { G } = c;
		G.auction!.lot = index;
		log(G, c.playerID, `put ${G.lots[index].ride} up for auction`);
		record(G, 'nominate', c.playerID, { ride: G.lots[index].ride });
		passControl(c);
	},
	bid(c, amount: number) {
		const { G } = c;
		G.auction!.bids[c.playerID] = amount;
		if (!actors(G).length) resolveLot(c);
		passControl(c);
	},
	commitShows(c, split: Record<string, number>) {
		const { G } = c;
		G.showBids[c.playerID] = Object.fromEntries(Object.entries(split).filter(([, n]) => n > 0));
		record(G, 'showBids', c.playerID, { split: G.showBids[c.playerID] });
		if (!actors(G).length) finishOpening(G);
		passControl(c);
	},
};

/** Moves whose arguments must stay out of the log other players receive. */
const SECRET_MOVES = ['bid', 'commitShows', 'keepVision'];

function toLongForm(name: string) {
	return {
		move: (context: unknown, ...args: unknown[]) => {
			const c = context as MoveCtx;
			if (checkMove(c.G, c.playerID, name, args) !== true) return INVALID_MOVE;
			(MOVES[name] as (c: MoveCtx, ...a: unknown[]) => void)(c, ...args);
		},
		// Clients don't hold the secret state, so only the server runs moves.
		client: false,
		undoable: false,
		redact: SECRET_MOVES.includes(name),
		// Everyone does these at once, so later ones always arrive on an older state.
		ignoreStaleStateID: SECRET_MOVES.includes(name) || name === 'seatGuests',
	};
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

export function createInitialState(random: Random, numPlayers = CONFIG.minPlayers, chooseMaps = false): ParkState {
	const ids = Array.from({ length: numPlayers }, (_, i) => String(i));
	const firstPlayer = ids[random.Die(numPlayers) - 1];
	const bag = random.Shuffle(GUEST_TYPES.flatMap((t) => Array<GuestType>(CONFIG.bag[numPlayers][t]).fill(t)));
	const visions = random.Shuffle(VISIONS.flatMap((v) => Array<string>(CONFIG.visionCopies[numPlayers]).fill(v.name)));
	// Nobody gets the same vision twice. Hands are dealt in turn, and a repeat is swapped for the next different card.
	const dealVisions = () => {
		const hand: string[] = [];
		while (hand.length < CONFIG.visionsDealt) hand.push(...visions.splice(visions.findIndex((v) => !hand.includes(v)), 1));
		return hand;
	};
	const town = bag.splice(-CONFIG.townSize);
	const G: ParkState = {
		stage: 'setup',
		rules: CONFIG.rules,
		players: Object.fromEntries(
			ids.map((id): [string, PlayerState] => [
				id,
				{
					id,
					cash: CONFIG.startingCash,
					week: 0,
					// Markers are stacked clockwise with the first player on top.
					arrival: numPlayers - ((Number(id) - Number(firstPlayer) + numPlayers) % numPlayers),
					lineOrder: null,
					rides: [],
					paths: [],
					pathPieces: [],
					lockedRows: CONFIG.lockedBackRows,
					line: tally(bag.splice(-CONFIG.startingLine)),
					circles: [],
					circleRating: 0,
					jobs: [],
					visionsDealt: dealVisions(),
					vision: null,
					held: [],
					carry: null,
					rating: 0,
					showsWon: [],
				},
			]),
		),
		firstPlayer,
		chooseMaps,
		dealer: numPlayers <= CONFIG.dealerUpTo,
		quarter: 1,
		supply: Object.fromEntries(NEW_RIDES.map((r) => [r.name, r.copies + CONFIG.extraRideCopies[numPlayers]])),
		pathShop: [],
		pathPile: [],
		lots: [],
		usedDeck: random.Shuffle(USED_RIDES.map((r) => r.name)),
		dealerDeck: [],
		auction: null,
		auctionResults: [],
		town,
		bag,
		previews: {},
		wanderer: null,
		seasonJobs: [],
		jobDeck: [],
		headliners: [],
		headlinerDeck: [],
		shows: random.Shuffle(SHOWS.map((s) => s.name)).slice(0, CONFIG.showsRevealed),
		showBids: {},
		showResults: [],
		counter: numPlayers,
		log: [],
		record: [],
		history: [],
	};
	log(G, null, `Grand Opening shows: ${G.shows.join(', ')}.`);
	revealLots(G, random);
	dealSeasonJobs(G, random);
	G.pathPile = random.Shuffle(PATH_PIECES.flatMap((p) => Array<string>(p.copies).fill(p.name)));
	G.pathShop = G.pathPile.splice(-CONFIG.piecesShown);
	refreshPathShop(G);
	log(G, firstPlayer, 'goes first');
	record(G, 'setup', null, { players: numPlayers, dealer: G.dealer, firstPlayer, shows: G.shows, lots: G.lots.map((l) => ({ ...l })), config: structuredClone(CONFIG) });
	return G;
}

export const AmusementParkGame: Game<ParkState> = {
	name: 'amusement-park',
	disableUndo: true,
	minPlayers: CONFIG.minPlayers,
	maxPlayers: CONFIG.maxPlayers,
	setup: ({ random, ctx }, setupData?: { maps?: boolean }) => createInitialState(random as unknown as Random, ctx.numPlayers, setupData?.maps === true),
	moves: Object.fromEntries(Object.keys(MOVES).map((name) => [name, toLongForm(name)])) as Game<ParkState>['moves'],
	turn: {
		order: {
			first: ({ G }) => Number(G.firstPlayer),
			next: ({ ctx }) => ctx.playOrderPos,
		},
		// No stage-specific moves: checkMove decides what each seat can do.
		stages: { setup: {}, auction: {}, morning: {}, wander: {}, opening: {} },
		// The game opens with choosing maps, if it uses them, and visions.
		onBegin: ({ G, events }) => {
			if (G.stage === 'setup') events.setActivePlayers({ value: Object.fromEntries(actors(G).map((s) => [s, 'setup'])) });
		},
	},
	endIf: ({ G }): ParkGameOver | undefined => (G.stage === 'over' ? { winner: ranking(G)[0], winners: winners(G), ranking: ranking(G) } : undefined),
};

/** Once the gates open, everyone's money is on show. Bids aren't taken from it until they're all in. */
export const gatesOpen = (G: ParkState) => ['morning', 'wander', 'opening', 'over'].includes(G.stage);

/** What one player (or a spectator, null) is allowed to receive. */
export function stripSecrets(G: ParkState, viewer: string | null): BaseGameState {
	if (G.stage === 'over' || !isCurrentRules(G)) return { ...G, usedDeck: [], dealerDeck: [], history: [] };
	const hideBids = (bids: Record<string, number>) => Object.fromEntries(Object.entries(bids).map(([s, b]) => [s, s === viewer ? b : HIDDEN]));
	return {
		...G,
		players: Object.fromEntries(Object.values(G.players).map((p) => [p.id, p.id === viewer ? p : { ...p, cash: gatesOpen(G) ? p.cash : null, visionsDealt: [], vision: null, visionMet: undefined }])),
		usedDeck: [],
		pathPile: [],
		dealerDeck: [],
		jobDeck: [],
		headlinerDeck: [],
		bag: [],
		bagLeft: G.bag.length,
		auction: G.auction && { ...G.auction, bids: hideBids(G.auction.bids) },
		showBids: Object.fromEntries(Object.entries(G.showBids).map(([s, split]) => [s, s === viewer ? split : {}])),
		record: [],
		// The engine's own history stores raw move arguments, bids included.
		history: [],
	};
}

export const gameDef = defineGame<ParkState>({
	game: AmusementParkGame,
	id: 'amusement-park',
	displayName: 'Turnstile',
	description: 'Build an amusement park in a year, then open the gates. A playtest prototype for 2 to 4 players, or an experimental 5.',
	minPlayers: CONFIG.minPlayers,
	maxPlayers: CONFIG.maxPlayers,
	setupOptions: [{ type: 'boolean', id: 'maps', label: 'Choose park maps', description: 'The last player in turn order picks first. Everyone can use the standard map, but there is only one of each other map. Rated 1 to 4 for complexity. Best after a game or two on the standard map.', default: false }],
	validateMove: ({ G, playerID }, moveName, ...args) => checkMove(G, playerID, moveName, args),
	stripSecretInfo: stripSecrets,
});
