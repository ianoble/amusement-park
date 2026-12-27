/**
 * Every tunable number in the game. All values are untested starting guesses,
 * so balance changes should only ever need this file.
 */
/** Stalls are fillers: they don't count for shows or 'beside' quirks. */
export type RideType = 'Family' | 'Thrill' | 'Water' | 'Charm' | 'Stall';

export const CONFIG = {
	startingCash: 12,
	weeks: 48,
	quarterLength: 12,

	gridRows: 10,
	gridCols: 10,
	/** Rows at the back (top of the grid) that can't be built on until a player buys them, nearest first. */
	lockedBackRows: 2,
	unlockRowCost: 6,
	unlockRowWeeks: 1,
	/** Columns of the front (bottom) row that count as the gate. */
	gateCols: [3, 4, 5, 6],

	pathsPerAction: 4,
	pathWeeks: 1,
	/** Removes one stall, or as many path squares as one action lays. No refund. */
	demolishWeeks: 1,
	/** Per week; a player picks how many weeks to run, up to the quarter line. */
	runParkCash: 2,

	/** End-of-game rating for a full park: the best line whose limit isn't exceeded. */
	fullPark: [
		{ maxEmpty: 0, rating: 8 },
		{ maxEmpty: 5, rating: 5 },
		{ maxEmpty: 10, rating: 3 },
	],

	minPlayers: 2,
	maxPlayers: 4,
	/** Added to every new ride's `copies`, by player count. */
	extraRideCopies: { 2: 0, 3: 1, 4: 2 } as Record<number, number>,
	/** By player count. Used rides repeat once all 12 have been dealt. */
	lotsPerAuction: { 2: 4, 3: 6, 4: 8 } as Record<number, number>,

	/** The Scrap Dealer always plays with this many players; with more, it's an option when creating the game. */
	dealerAlwaysAt: 2,
	/** Hot lots only matter to the Dealer, so there are none without it. */
	hotLots: 1,
	/** The deck is doubled if an auction could need more cards than this. */
	dealerCards: [0, 0, 1, 2, 3, 5],
	/** Cards the Dealer flips for a hot lot; the highest counts. */
	dealerCardsForHotLot: 2,

	showsRevealed: 3,
	showRating: 3,
	minShowBid: 1,
};

export interface Show {
	name: string;
	type: RideType;
	needed: number;
}

export const SHOWS: Show[] = [
	{ name: 'Stunt Show', type: 'Thrill', needed: 2 },
	{ name: 'Character Parade', type: 'Family', needed: 2 },
	{ name: 'Fireworks', type: 'Charm', needed: 2 },
	{ name: 'Splash Party', type: 'Water', needed: 1 },
];

export interface NewRide {
	name: string;
	type: RideType;
	/** [rows, cols] before rotation. */
	size: [number, number];
	weeks: number;
	cost: number;
	income: number;
	rating: number;
	/** Before the adjustment for player count (CONFIG.extraRideCopies). */
	copies: number;
}

export interface UsedRide {
	name: string;
	type: RideType;
	/** X is a filled square, . is empty. */
	shape: string[];
	weeks: number;
	minBid: number;
	income: number;
	rating: number;
	quirk?: string;
	/** Machine-readable quirks. */
	beside?: { type?: RideType; ride?: string; rating: number };
	noPath?: boolean;
	countsAsPath?: boolean;
	/** Extra rating with a square in the very back row. */
	backRow?: number;
	/** The quirk depends on something version 1 leaves out, so it does nothing yet. */
	quirkInactive?: boolean;
}

export const NEW_RIDES: NewRide[] = [
	{ name: 'Arcade', type: 'Family', size: [2, 2], weeks: 1, cost: 4, income: 2, rating: 0, copies: 3 },
	{ name: 'Teacups', type: 'Family', size: [2, 2], weeks: 2, cost: 4, income: 2, rating: 1, copies: 3 },
	{ name: 'Gardens', type: 'Charm', size: [2, 3], weeks: 2, cost: 3, income: 0, rating: 4, copies: 2 },
	{ name: 'Go-Karts', type: 'Family', size: [3, 3], weeks: 3, cost: 5, income: 4, rating: 0, copies: 2 },
	{ name: 'Ferris Wheel', type: 'Charm', size: [2, 3], weeks: 3, cost: 5, income: 2, rating: 3, copies: 2 },
	{ name: 'Kiddie Coaster', type: 'Family', size: [2, 4], weeks: 3, cost: 6, income: 3, rating: 2, copies: 3 },
	{ name: 'Drop Tower', type: 'Thrill', size: [2, 2], weeks: 3, cost: 7, income: 3, rating: 2, copies: 3 },
	{ name: 'Lazy River', type: 'Water', size: [3, 4], weeks: 4, cost: 6, income: 3, rating: 2, copies: 2 },
	{ name: 'Log Flume', type: 'Water', size: [2, 5], weeks: 4, cost: 7, income: 3, rating: 3, copies: 2 },
	{ name: 'Steel Coaster', type: 'Thrill', size: [4, 5], weeks: 6, cost: 10, income: 5, rating: 4, copies: 2 },
];

export const USED_RIDES: UsedRide[] = [
	{ name: 'Bumper Cars', type: 'Family', shape: ['XXX', 'XX.', 'X..'], weeks: 1, minBid: 2, income: 3, rating: 0 },
	{ name: 'Haunted House', type: 'Thrill', shape: ['.X.', 'XXX', 'X.X'], weeks: 1, minBid: 2, income: 2, rating: 2, quirk: '-1 rating beside Family rides', beside: { type: 'Family', rating: -1 } },
	{ name: 'Pirate Ship', type: 'Thrill', shape: ['X.X', 'XXX'], weeks: 1, minBid: 2, income: 2, rating: 2, quirk: '+1 rating beside Water rides', beside: { type: 'Water', rating: 1 } },
	{ name: 'Mini Golf', type: 'Family', shape: ['XX..', '.XX.', '..XX', '..XX'], weeks: 1, minBid: 2, income: 2, rating: 1, quirk: 'Needs no path', noPath: true },
	{ name: 'Swing Ride', type: 'Thrill', shape: ['.X.', 'XXX', '.X.'], weeks: 1, minBid: 2, income: 1, rating: 2 },
	{ name: 'Antique Carousel', type: 'Charm', shape: ['XX', 'XX'], weeks: 1, minBid: 3, income: 1, rating: 5, quirk: '+1 rating beside Gardens', beside: { ride: 'Gardens', rating: 1 } },
	{ name: 'Dark Ride', type: 'Family', shape: ['XXXX', 'X...', 'XXXX'], weeks: 2, minBid: 3, income: 3, rating: 2, quirk: 'Ignores weather events', quirkInactive: true },
	{ name: 'Monorail', type: 'Charm', shape: ['XXXXXXXX'], weeks: 2, minBid: 4, income: 1, rating: 5, quirk: 'Counts as path', countsAsPath: true },
	{ name: 'Observation Tower', type: 'Charm', shape: ['X'], weeks: 2, minBid: 4, income: 1, rating: 4, quirk: '+1 rating in the back row', backRow: 1 },
	{ name: 'Wave Pool', type: 'Water', shape: ['.XX.', 'XXXX', 'XXXX', 'XXXX'], weeks: 3, minBid: 4, income: 3, rating: 3 },
	{ name: 'Looping Coaster', type: 'Thrill', shape: ['XXXXX', 'X...X', 'X...X', 'XX.XX'], weeks: 2, minBid: 5, income: 4, rating: 3, quirk: 'Fails inspection unless maintained', quirkInactive: true },
	{ name: 'Wooden Coaster', type: 'Thrill', shape: ['XXXXXX', 'XXXXXX', 'XX....', 'XX....', 'XX....'], weeks: 3, minBid: 5, income: 2, rating: 6 },
];

/** Gap fillers that never sell out. */
export const STALLS: Omit<NewRide, 'type' | 'copies'>[] = [
	{ name: 'Snack Stand', size: [1, 1], weeks: 1, cost: 2, income: 1, rating: 0 },
	{ name: 'Gift Shop', size: [1, 2], weeks: 1, cost: 3, income: 1, rating: 0 },
];

export type RideDef = Omit<UsedRide, 'minBid'> & { used: boolean; cost: number; minBid: number };

/** New and used rides in one shape, by name. */
export const RIDES: Record<string, RideDef> = Object.fromEntries([
	...[...NEW_RIDES, ...STALLS.map((s) => ({ ...s, type: 'Stall' as const }))].map((r) => [
		r.name,
		{ name: r.name, type: r.type, shape: Array(r.size[0]).fill('X'.repeat(r.size[1])), weeks: r.weeks, cost: r.cost, minBid: 0, income: r.income, rating: r.rating, used: false },
	]),
	...USED_RIDES.map((r) => [r.name, { ...r, cost: 0, used: true }]),
]);
