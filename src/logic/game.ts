import type { Game } from 'boardgame.io';
import { defineGame } from '@engine/client';
import type { BaseGameState } from '@engine/client';
import { CONFIG, NEW_RIDES, RIDES, SHOWS, USED_RIDES } from '../data/gameConfig';
import { cellKey, checkCells, checkDemolish, demolish, emptySquares, fullParkRating, lockedRows, openRides, placedCells, refreshPark } from './park';
import { HIDDEN, type Cell, type Lot, type ParkGameOver, type ParkState, type Placement, type PlayerState } from './types';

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
/** Matches from before the option existed always had the Dealer. */
export const usesDealer = (G: ParkState) => G.dealer ?? true;
const lotsPerAuction = (G: ParkState) => CONFIG.lotsPerAuction[seats(G).length];
const cashOf = (p: PlayerState) => p.cash ?? 0;

/** Calendar order: furthest back acts; on a tie, whoever arrived most recently. */
function nextOnCalendar(G: ParkState): string | null {
	const waiting = Object.values(G.players).filter((p) => p.lineOrder == null);
	waiting.sort((a, b) => a.week - b.week || b.arrival - a.arrival);
	return waiting[0]?.id ?? null;
}

/** Seats that can act right now (several, during hidden bids). */
export function actors(G: ParkState): string[] {
	if (G.stage === 'play') return [nextOnCalendar(G)].filter((s): s is string => s != null);
	if (G.stage === 'auction' && G.auction) {
		const a = G.auction;
		return a.lot == null ? [a.nominator] : seats(G).filter((s) => a.bids[s] === undefined);
	}
	if (G.stage === 'opening') return seats(G).filter((s) => G.showBids[s] === undefined);
	return [];
}

/** Shows this player meets the requirement for. */
export function qualifiedShows(G: ParkState, seat: string): string[] {
	return G.shows.filter((name) => openRides(G.players[seat], showDef(name).type) >= showDef(name).needed);
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/** true, or why the move isn't allowed. Shared by the UI and the server. */
export function checkMove(G: ParkState, seat: string, name: string, args: unknown[]): true | string {
	const me = G.players?.[seat];
	if (!me) return 'You are not in this game';
	if (!actors(G).includes(seat)) return 'Not your turn';
	const cash = cashOf(me);

	const placement = (ride: string, p: unknown): true | string => {
		const pl = p as Placement;
		if (!pl || !isInt(pl.row) || !isInt(pl.col) || !isInt(pl.rotation) || typeof pl.flipped !== 'boolean') return 'Choose where it goes';
		return checkCells(me, placedCells(ride, pl));
	};

	if (['build', 'install', 'layPaths', 'runPark', 'unlockRow', 'demolish'].includes(name) && G.stage !== 'play') return 'You can only do that during the season';
	switch (name) {
		case 'build': {
			const def = Object.hasOwn(RIDES, String(args[0])) ? RIDES[String(args[0])] : null;
			if (!def || def.used) return 'No such ride';
			if (def.type !== 'Stall' && !(G.supply[def.name] > 0)) return `No ${def.name} left`;
			if (cash < def.cost) return `${def.name} costs $${def.cost}`;
			return placement(def.name, args[1]);
		}
		case 'install':
			if (!me.held.includes(String(args[0]))) return "You don't have that ride waiting";
			return placement(String(args[0]), args[1]);
		case 'demolish':
		case 'layPaths': {
			const cells = args[0] as Cell[];
			if (!Array.isArray(cells) || !cells.length || !cells.every((c) => Array.isArray(c) && c.length === 2)) return 'Choose at least one square';
			if (name === 'layPaths' && cells.length > CONFIG.pathsPerAction) return `At most ${CONFIG.pathsPerAction} path squares`;
			if (new Set(cells.map((c) => cellKey(...c))).size !== cells.length) return 'Choose different squares';
			return name === 'demolish' ? checkDemolish(me, cells) : checkCells(me, cells);
		}
		case 'runPark': {
			const weeks = args[0] ?? 1;
			if (!isInt(weeks) || weeks < 1) return 'Run the park for at least 1 week';
			return me.week + weeks <= quarterLine(G) ? true : 'That runs past the end of the quarter';
		}
		case 'unlockRow':
			if (!lockedRows(me)) return 'Every row is unlocked';
			return cash >= CONFIG.unlockRowCost ? true : `Unlocking a row costs $${CONFIG.unlockRowCost}`;
		case 'nominate': {
			if (G.stage !== 'auction' || !G.auction || G.auction.lot != null) return 'Not time to nominate';
			const lot = isInt(args[0]) ? G.lots[args[0]] : undefined;
			if (!lot || lot.status !== 'open') return 'That lot is gone';
			if (cash < RIDES[lot.ride].minBid) return `You can't afford the minimum bid of $${RIDES[lot.ride].minBid}`;
			return true;
		}
		case 'bid': {
			if (G.stage !== 'auction' || G.auction?.lot == null) return 'Nothing to bid on';
			const amount = args[0];
			const min = RIDES[G.lots[G.auction.lot].ride].minBid;
			if (!isInt(amount) || amount < 0) return 'Bid a whole number of dollars';
			if (amount === 0) return G.auction.nominator === seat ? `You nominated this lot, so you must bid at least $${min}` : true;
			if (amount < min) return `The minimum bid is $${min}`;
			if (amount > cash) return `You only have $${cash}`;
			return true;
		}
		case 'commitShows': {
			if (G.stage !== 'opening') return 'The Grand Opening has not started';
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
		after: Object.fromEntries(Object.values(G.players).map((p) => [p.id, { week: p.week, cash: cashOf(p), rating: p.rating, income: p.income }])),
	});
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

/** Move along the calendar, stopping at the quarter line. Returns the weeks left over. */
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
		log(G, p.id, quarterLine(G) >= CONFIG.weeks ? `will not finish ${ride.ride} before the Grand Opening` : `has ${plural(left, 'week')} left on ${ride.ride}, carried into next quarter`);
		return;
	}
	ride.built = true;
	const wasOpen = new Set(p.rides.filter((r) => r.open).map((r) => r.uid));
	refreshPark(p);
	log(G, p.id, ride.open ? `opened ${ride.ride}` : `finished ${ride.ride}, closed until a path connects it to the gate`);
	logOpenings(G, p, wasOpen, uid);
}

function logOpenings(G: ParkState, p: PlayerState, wasOpen: Set<string>, skip?: string) {
	for (const r of p.rides) if (r.open && !wasOpen.has(r.uid) && r.uid !== skip) log(G, p.id, `opened ${r.ride}`);
}

/** After any play action: carry on with the calendar, or resolve the quarter. */
function afterAction(c: MoveCtx) {
	if (nextOnCalendar(c.G) == null) endQuarter(c);
	passControl(c);
}

/** Tell boardgame.io who acts next. */
function passControl({ G, events }: MoveCtx) {
	const next = actors(G);
	if (G.stage === 'play') events.endTurn({ next: next[0] });
	else if (next.length) events.setActivePlayers({ value: Object.fromEntries(next.map((s) => [s, G.stage])) });
}

function endQuarter(c: MoveCtx) {
	const { G } = c;
	log(G, null, `Quarter ${G.quarter} ends.`);
	for (const p of Object.values(G.players)) {
		p.cash = cashOf(p) + p.income;
		log(G, p.id, `collected $${p.income} income`);
	}
	record(G, 'income', null, { income: Object.fromEntries(Object.values(G.players).map((p) => [p.id, p.income])) });
	if (quarterLine(G) >= CONFIG.weeks) startOpening(c);
	else startAuction(c);
}

function startNextQuarter(c: MoveCtx) {
	const { G } = c;
	G.auction = null;
	G.dealerDeck = [];
	G.quarter++;
	G.stage = 'play';
	const order = Object.values(G.players).sort((a, b) => a.lineOrder! - b.lineOrder!);
	for (const p of order) p.lineOrder = null;
	log(G, null, `Quarter ${G.quarter} begins.`);
	if (quarterLine(G) < CONFIG.weeks) revealLots(G, c.random);
	else G.lots = [];
	// Unfinished builds use up their weeks before anything else.
	for (const p of order) if (p.carry) construct(G, p, p.carry.uid, p.carry.weeks);
	record(G, 'quarterStart', null, { lots: G.lots.map((l) => ({ ...l })) });
	if (nextOnCalendar(G) == null) endQuarter(c);
}

// ---------------------------------------------------------------------------
// Auction
// ---------------------------------------------------------------------------

function revealLots(G: ParkState, random: Random) {
	const names: string[] = [];
	for (let i = 0; i < lotsPerAuction(G); i++) {
		// Avoid the same ride twice in one auction while there's a choice.
		const fresh = G.usedDeck.findIndex((r) => !names.includes(r));
		names.push(...G.usedDeck.splice(Math.max(0, fresh), 1));
	}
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
	// Lowest rating nominates first; tied, whoever reached the line last.
	const [first] = Object.values(G.players).sort((a, b) => a.rating - b.rating || b.lineOrder! - a.lineOrder!);
	log(G, null, 'The auction begins.');
	nextNomination(c, first.id);
}

function nextNomination(c: MoveCtx, scheduled: string) {
	const { G } = c;
	const open = G.lots.filter((l) => l.status === 'open');
	const canNominate = (s: string) => open.some((l) => RIDES[l.ride].minBid <= cashOf(G.players[s]));
	const nominator = around(G, scheduled).find(canNominate);
	if (!nominator) {
		if (open.length) {
			for (const l of open) l.status = 'scrapped';
			log(G, null, `Nobody can afford a minimum bid. Scrapped: ${open.map((l) => l.ride).join(', ')}.`);
			record(G, 'scrapped', null, { rides: open.map((l) => l.ride) });
		}
		startNextQuarter(c);
		return;
	}
	if (nominator !== scheduled) log(G, scheduled, "can't afford a minimum bid, so the nomination passes");
	G.auction = { scheduled, nominator, lot: null, bids: {} };
}

function resolveLot(c: MoveCtx) {
	const { G } = c;
	const a = G.auction!;
	const lot = G.lots[a.lot!];
	const cards = usesDealer(G) ? G.dealerDeck.splice(0, lot.hot ? CONFIG.dealerCardsForHotLot : 1) : [];
	const dealerBid = cards.length ? RIDES[lot.ride].minBid + Math.max(...cards) : null;
	const bids = { ...a.bids };
	// Highest bid; player ties go to whoever reached the line first, and players beat the Dealer on ties.
	const [best] = seats(G).sort((x, y) => bids[y] - bids[x] || G.players[x].lineOrder! - G.players[y].lineOrder!);
	// Without the Dealer someone always wins, because the nominator has to bid.
	const winner = dealerBid == null || bids[best] >= dealerBid ? best : null;
	const price = winner ? bids[best] : dealerBid!;
	G.auctionResults.push({ ride: lot.ride, hot: lot.hot, bids, dealerCards: cards, dealerBid, winner, price });
	if (winner) {
		const p = G.players[winner];
		p.cash = cashOf(p) - price;
		p.held.push(lot.ride);
		lot.status = 'sold';
		lot.winner = winner;
		lot.price = price;
		log(G, winner, `won ${lot.ride} for $${price}${dealerBid == null ? '' : ` (Dealer bid $${dealerBid})`}`);
	} else {
		lot.status = 'dealer';
		log(G, null, `The Scrap Dealer took ${lot.ride} with $${dealerBid}.`);
	}
	record(G, 'auctionResult', winner, { ride: lot.ride, hot: lot.hot, nominator: a.nominator, bids, dealerCards: cards, dealerBid, price });
	nextNomination(c, around(G, a.scheduled)[1]);
}

// ---------------------------------------------------------------------------
// Grand Opening
// ---------------------------------------------------------------------------

function startOpening(c: MoveCtx) {
	const { G } = c;
	G.stage = 'opening';
	log(G, null, `The Grand Opening! Shows: ${G.shows.join(', ')}.`);
	// Nothing to decide without a qualifying show.
	for (const s of seats(G)) {
		if (!qualifiedShows(G, s).length) {
			G.showBids[s] = {};
			log(G, s, "doesn't qualify for any show");
		}
	}
	if (!actors(G).length) resolveOpening(G);
}

function resolveOpening(G: ParkState) {
	for (const show of G.shows) {
		const bids = Object.fromEntries(seats(G).map((s) => [s, G.showBids[s][show] ?? 0]));
		const [best] = seats(G).sort((x, y) => bids[y] - bids[x] || G.players[x].lineOrder! - G.players[y].lineOrder!);
		const winner = bids[best] >= CONFIG.minShowBid ? best : null;
		G.showResults.push({ show, bids, winner });
		if (winner) {
			G.players[winner].showsWon.push(show);
			log(G, winner, `won the ${show} with $${bids[winner]} (+${CONFIG.showRating} rating)`);
		} else log(G, null, `Nobody won the ${show}.`);
	}
	for (const p of Object.values(G.players)) {
		p.cash = cashOf(p) - Object.values(G.showBids[p.id]).reduce((n, b) => n + b, 0);
		const empty = emptySquares(p);
		p.fullPark = fullParkRating(empty);
		if (p.fullPark) log(G, p.id, `gained ${p.fullPark} rating for a full park (${plural(empty, 'empty square')})`);
		refreshPark(p);
	}
	G.stage = 'over';
	const [winner] = ranking(G);
	log(G, winner, 'wins the game');
	record(G, 'gameOver', winner, { shows: G.showResults.map((r) => ({ ...r })), emptySquares: Object.fromEntries(Object.values(G.players).map((p) => [p.id, emptySquares(p)])), ranking: ranking(G) });
}

/** Rating, then shows won, then who reached the last line first. */
export function ranking(G: ParkState): string[] {
	return Object.values(G.players)
		.sort((a, b) => b.rating - a.rating || b.showsWon.length - a.showsWon.length || (a.lineOrder ?? 0) - (b.lineOrder ?? 0))
		.map((p) => p.id);
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

function placeRide(c: MoveCtx, name: string, placement: Placement) {
	const { G, playerID } = c;
	const p = G.players[playerID];
	const uid = `r${++G.counter}`;
	p.rides.push({ uid, ride: name, cells: placedCells(name, placement), built: false, open: false, rating: 0, income: 0 });
	construct(G, p, uid, RIDES[name].weeks);
}

const MOVES: Record<string, (c: MoveCtx, ...args: never[]) => void> = {
	build(c, name: string, placement: Placement) {
		const p = c.G.players[c.playerID];
		const def = RIDES[name];
		p.cash = cashOf(p) - def.cost;
		if (def.type !== 'Stall') c.G.supply[name]--;
		log(c.G, p.id, `built ${name} for $${def.cost} (${plural(def.weeks, 'week')})`);
		placeRide(c, name, placement);
		record(c.G, 'build', p.id, { ride: name, placement });
		afterAction(c);
	},
	install(c, name: string, placement: Placement) {
		const p = c.G.players[c.playerID];
		p.held.splice(p.held.indexOf(name), 1);
		log(c.G, p.id, `installed ${name} (${plural(RIDES[name].weeks, 'week')})`);
		placeRide(c, name, placement);
		record(c.G, 'install', p.id, { ride: name, placement });
		afterAction(c);
	},
	layPaths(c, cells: Cell[]) {
		const { G } = c;
		const p = G.players[c.playerID];
		const wasOpen = new Set(p.rides.filter((r) => r.open).map((r) => r.uid));
		p.paths.push(...cells.map(([r, col]): Cell => [r, col]));
		refreshPark(p);
		advance(G, p, CONFIG.pathWeeks);
		log(G, p.id, `laid ${plural(cells.length, 'path square')}`);
		logOpenings(G, p, wasOpen);
		record(G, 'layPaths', p.id, { cells });
		afterAction(c);
	},
	demolish(c, cells: Cell[]) {
		const { G } = c;
		const p = G.players[c.playerID];
		const wasOpen = p.rides.filter((r) => r.open).map((r) => r.uid);
		const stall = p.rides.find((r) => r.cells.some((a) => cellKey(...a) === cellKey(...cells[0])))?.ride;
		demolish(p, cells);
		advance(G, p, CONFIG.demolishWeeks);
		log(G, p.id, `demolished ${stall ? `a ${stall}` : plural(cells.length, 'path square')}`);
		for (const r of p.rides) if (!r.open && wasOpen.includes(r.uid)) log(G, p.id, `closed ${r.ride}, which lost its path to the gate`);
		record(G, 'demolish', p.id, { cells, ...(stall ? { stall } : {}) });
		afterAction(c);
	},
	runPark(c, weeks = 1) {
		const { G } = c;
		const p = G.players[c.playerID];
		const earned = weeks * CONFIG.runParkCash;
		p.cash = cashOf(p) + earned;
		advance(G, p, weeks);
		log(G, p.id, `ran the park for ${plural(weeks, 'week')}, earning $${earned}`);
		record(G, 'runPark', p.id, { weeks });
		afterAction(c);
	},
	unlockRow(c) {
		const { G } = c;
		const p = G.players[c.playerID];
		p.cash = cashOf(p) - CONFIG.unlockRowCost;
		p.lockedRows = lockedRows(p) - 1;
		advance(G, p, CONFIG.unlockRowWeeks);
		log(G, p.id, `unlocked a back row for $${CONFIG.unlockRowCost}`);
		record(G, 'unlockRow', p.id, { left: p.lockedRows });
		afterAction(c);
	},
	nominate(c, index: number) {
		const { G } = c;
		G.auction!.lot = index;
		log(G, c.playerID, `nominated ${G.lots[index].ride}`);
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
		if (!actors(G).length) resolveOpening(G);
		passControl(c);
	},
};

/** Moves whose arguments must stay out of the log other players receive. */
const SECRET_MOVES = ['bid', 'commitShows'];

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
		// Everyone bids at once, so later bids always arrive on an older state.
		ignoreStaleStateID: SECRET_MOVES.includes(name),
	};
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

const DEALER_OPTION = 'dealer';

export function createInitialState(random: Random, numPlayers = CONFIG.minPlayers, setupData?: Record<string, unknown>): ParkState {
	const auctions = CONFIG.weeks / CONFIG.quarterLength - 1;
	const rideSets = Math.ceil((CONFIG.lotsPerAuction[numPlayers] * auctions) / USED_RIDES.length);
	const ids = Array.from({ length: numPlayers }, (_, i) => String(i));
	const firstPlayer = ids[random.Die(numPlayers) - 1];
	const G: ParkState = {
		stage: 'play',
		players: Object.fromEntries(
			ids.map((id): [string, PlayerState] => [
				id,
				// The first player counts as the latest arrival at week 0, which wins the tie.
				{ id, cash: CONFIG.startingCash, week: 0, arrival: id === firstPlayer ? 1 : 0, lineOrder: null, rides: [], paths: [], lockedRows: CONFIG.lockedBackRows, held: [], carry: null, rating: 0, income: 0, showsWon: [] },
			]),
		),
		firstPlayer,
		dealer: numPlayers <= CONFIG.dealerAlwaysAt || !!setupData?.[DEALER_OPTION],
		quarter: 1,
		supply: Object.fromEntries(NEW_RIDES.map((r) => [r.name, r.copies + CONFIG.extraRideCopies[numPlayers]])),
		lots: [],
		// One full set after another, so repeats only turn up once every ride has been seen.
		usedDeck: Array.from({ length: rideSets }, () => random.Shuffle(USED_RIDES.map((r) => r.name))).flat(),
		dealerDeck: [],
		auction: null,
		auctionResults: [],
		shows: random.Shuffle(SHOWS.map((s) => s.name)).slice(0, CONFIG.showsRevealed),
		showBids: {},
		showResults: [],
		counter: 1,
		log: [],
		record: [],
		history: [],
	};
	log(G, null, `Grand Opening shows: ${G.shows.join(', ')}.`);
	revealLots(G, random);
	log(G, firstPlayer, 'goes first');
	record(G, 'setup', null, { players: numPlayers, dealer: G.dealer, firstPlayer, shows: G.shows, lots: G.lots.map((l) => ({ ...l })), config: CONFIG });
	return G;
}

export const AmusementParkGame: Game<ParkState> = {
	name: 'amusement-park',
	disableUndo: true,
	minPlayers: CONFIG.minPlayers,
	maxPlayers: CONFIG.maxPlayers,
	setup: ({ random, ctx }, setupData?: Record<string, unknown>) => createInitialState(random as unknown as Random, ctx.numPlayers, setupData),
	moves: Object.fromEntries(Object.keys(MOVES).map((name) => [name, toLongForm(name)])) as Game<ParkState>['moves'],
	turn: {
		order: {
			first: ({ G }) => Number(G.firstPlayer),
			next: ({ ctx }) => ctx.playOrderPos,
		},
		// No stage-specific moves: checkMove decides what each seat can do.
		stages: { auction: {}, opening: {} },
	},
	endIf: ({ G }): ParkGameOver | undefined => (G.stage === 'over' ? { winner: ranking(G)[0], ranking: ranking(G) } : undefined),
};

/** What one player (or a spectator, null) is allowed to receive. */
export function stripSecrets(G: ParkState, viewer: string | null): BaseGameState {
	if (G.stage === 'over') return { ...G, usedDeck: [], dealerDeck: [], history: [] };
	const hideBids = (bids: Record<string, number>) => Object.fromEntries(Object.entries(bids).map(([s, b]) => [s, s === viewer ? b : HIDDEN]));
	return {
		...G,
		players: Object.fromEntries(Object.values(G.players).map((p) => [p.id, { ...p, cash: p.id === viewer ? p.cash : null }])),
		usedDeck: [],
		dealerDeck: [],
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
	displayName: 'Amusement Park',
	description: 'Build the best-rated park before the Grand Opening. A playtest prototype for 2 to 4 players.',
	minPlayers: CONFIG.minPlayers,
	maxPlayers: CONFIG.maxPlayers,
	setupOptions: [
		{
			type: 'boolean',
			id: DEALER_OPTION,
			label: 'Scrap Dealer with 3 or 4 players',
			description: 'A rival bidder in every auction. Always on with 2 players.',
			default: false,
		},
	],
	validateMove: ({ G, playerID }, moveName, ...args) => checkMove(G, playerID, moveName, args),
	stripSecretInfo: stripSecrets,
});
