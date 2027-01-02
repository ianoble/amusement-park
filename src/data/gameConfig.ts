/**
 * Every tunable number in the game, matching the rulebook. Balance changes should
 * only ever need this file.
 */
/** Stalls earn from the rides beside them. They have no seats and don't count for shows or 'beside' quirks. */
export type RideType = 'Family' | 'Thrill' | 'Water' | 'Charm' | 'Stall' | 'Scenery';

export type GuestType = Exclude<RideType, 'Stall' | 'Scenery'>;
/** Stalls and scenery are built like rides, but aren't rides. */
export const isRide = (type: RideType): type is GuestType => type !== 'Stall' && type !== 'Scenery';
export const GUEST_TYPES: GuestType[] = ['Family', 'Thrill', 'Water', 'Charm'];
/** Guests of each color. */
export type Guests = Record<GuestType, number>;

export const CONFIG = {
	/** The last rulebook draft that changed how the game plays. Matches started under other rules can't be continued. */
	rules: 26,

	/** On the standard map. */
	startingCash: 12,
	weeks: 52,
	quarterLength: 13,

	gridRows: 10,
	gridCols: 10,
	/** Rows at the back (top of the grid) that can't be built on until a player clears them, nearest first. */
	lockedBackRows: 2,
	unlockRowCost: 6,
	unlockRowWeeks: 1,

	/** Loose squares laid instead of a piece. */
	loosePerAction: 2,
	pathWeeks: 1,
	/** Removes one stall, one path piece or a few loose squares. No refund. */
	demolishWeeks: 1,
	demolishLoose: 4,
	/** For each week skipped; a build always takes at least 1. */
	overtimeCost: 2,
	/** For each week rested, except in winter. */
	restCash: 1,
	/** Dress Rehearsal: resting in winter gives 1 rating a week, each for a different open ride with seats, up to this many. */
	rehearsalMax: 3,

	townSize: 5,
	startingLine: 3,
	lineLimit: 10,
	advertiseWeeks: 2,
	/** Guests in the bag at the start, by player count. */
	bag: {
		2: { Family: 12, Thrill: 10, Water: 8, Charm: 10 },
		3: { Family: 18, Thrill: 15, Water: 12, Charm: 15 },
		4: { Family: 21, Thrill: 17, Water: 14, Charm: 18 },
		5: { Family: 24, Thrill: 20, Water: 16, Charm: 20 },
	} as Record<number, Guests>,

	minPlayers: 2,
	maxPlayers: 5,
	/** Balanced for up to this many. More is experimental, and belongs to the expansion in the rulebook. */
	bestUpTo: 4,
	/** Added to every new ride's `copies`, by player count. */
	extraRideCopies: { 2: 0, 3: 1, 4: 2, 5: 2 } as Record<number, number>,
	/** Three auctions of these come from the 24 used rides, all different. */
	lotsPerAuction: { 2: 4, 3: 6, 4: 7, 5: 8 } as Record<number, number>,

	/** The Scrap Dealer only bids in games this small. */
	dealerUpTo: 2,
	hotLots: 1,
	dealerCards: [0, 0, 1, 2, 3, 5],
	/** Cards the Dealer flips for a hot lot; the highest counts. */
	dealerCardsForHotLot: 2,

	/** Money for each guest seated on another color in the morning, by player count. */
	wrongColorCash: { 2: 1, 3: 2, 4: 2, 5: 2 } as Record<number, number>,
	walkIns: { 2: 8, 3: 3, 4: 4, 5: 5 } as Record<number, number>,
	/** Rides built in winter give this many times their usual rating. */
	winterRating: 2,
	/** The Grand Opening. */
	ownColorRating: 2,
	/** For a full ride, for each seat after the first. */
	fullSeatRating: 2,
	walkInRating: 4,
	wandererRating: 2,

	/** Job cards face up. A taken one is replaced from the deck at once. */
	jobsShown: 3,
	/** Headliner cards to choose from in winter. */
	headlinersShown: 3,
	/** Most jobs a park can do each season: it keeps the cards until the season ends. */
	jobsPerSeason: 3,
	/** Copies of each job card. Enough that the deck never runs out. */
	jobCopies: 3,
	/** Every job pays this, on top of what the card does. */
	jobPay: 1,

	showsRevealed: 3,
	showRating: 6,
	minShowBid: 1,

	visionsDealt: 2,
	/** Rating for a vision, by its difficulty. */
	visionRating: { 1: 6, 2: 8, 3: 10 },
};

export interface PathPiece {
	name: string;
	/** X is a path square, . is empty. */
	shape: string[];
	/** In the printed game. Players can always take any shape, so this is only enough that a stack shouldn't run out. */
	copies: number;
}

export const PATH_PIECES: PathPiece[] = [
	{ name: 'Straight', shape: ['XXXX'], copies: 10 },
	{ name: 'Bend', shape: ['XXX', 'X..'], copies: 12 },
	{ name: 'Step', shape: ['XX.', '.XX'], copies: 6 },
	{ name: 'Tee', shape: ['XXX', '.X.'], copies: 6 },
];

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

// ---------------------------------------------------------------------------
// The land (row 0 is the back)
// ---------------------------------------------------------------------------

export interface Landmark {
	name: string;
	cells: [number, number][];
	/** Rides of this type (or any ride) beside it gain 1 rating. */
	boosts?: GuestType | 'Any';
	/** Counts as water for Bumper Boats, even though it isn't only for Water rides. */
	water?: boolean;
	/** Rides beside it earn this much more on a preview day. */
	previewCash?: number;
}

export const LANDMARK_RATING = 1;

export interface Circle {
	cell: [number, number];
	cash?: number;
	guests?: number;
	rating?: number;
	/** Weeks off the build that covers it. */
	skip?: number;
}

export type MapId = 'Standard' | 'City Block' | 'Two Gates' | 'Hillside' | 'Lakeside' | 'Old Fairground';

/** The ride that comes with the Old Fairground. Restoring it turns it into another ride. */
export const OLD_RIDE = { worn: 'Old Helter Skelter', restored: 'Helter Skelter', restoreWeeks: 2, restoreCost: 5, tearDownWeeks: 1 };

export const MAX_COMPLEXITY = 4;

export interface ParkMap {
	/** Its special rule, if it has one. */
	text: string;
	/** How much there is to learn and plan, from 1 to MAX_COMPLEXITY. */
	complexity: number;
	cash: number;
	landmarks: Landmark[];
	circles: Circle[];
	/** Squares at each gate. Rides and stalls can never cover all of one. */
	gates: [number, number][][];
	/** The ferry: a path from the gate on one of these squares turns the whole Lake into path. */
	docks?: [number, number][];
	/** Rating for joining all the gates with one path, once. */
	street?: number;
	/** Open rides with every square behind this row gain rating. */
	highGround?: { ridge: number; rating: number };
	/** Loose paths and the old ride already there when the game starts. */
	start?: { paths: [number, number][]; ride: [number, number][] };
}

/** Simplest first. */
export const MAPS: Record<MapId, ParkMap> = {
	Standard: {
		text: '',
		complexity: 1,
		cash: CONFIG.startingCash,
		gates: [[[9, 3], [9, 4], [9, 5], [9, 6]]],
		landmarks: [
			{ name: 'Fountain Plaza', cells: [[4, 4], [4, 5], [5, 4], [5, 5]], boosts: 'Any' },
			{ name: 'Pond', cells: [[3, 1], [3, 2], [4, 0], [4, 1], [4, 2]], boosts: 'Water' },
			{ name: 'Rocks', cells: [[2, 7], [2, 8], [3, 8]], boosts: 'Thrill' },
			{ name: 'Security', cells: [[8, 1]], boosts: 'Family' },
			{ name: 'Restrooms', cells: [[6, 7], [6, 8]], previewCash: 1 },
			{ name: 'Tree', cells: [[1, 3]] },
			{ name: 'Tree', cells: [[8, 8]] },
		],
		circles: [
			{ cell: [2, 4], cash: 2 },
			{ cell: [2, 0], guests: 1 },
			{ cell: [5, 9], skip: 1 },
			{ cell: [9, 9], cash: 2 },
			{ cell: [1, 6], cash: 3 },
			{ cell: [0, 1], cash: 5 },
			{ cell: [0, 4], rating: 2 },
			{ cell: [0, 8], guests: 2 },
		],
	},
	'City Block': {
		text: 'City Crowds: on a preview day, each open ride earns $1 more for every building it touches.',
		complexity: 2,
		cash: 12,
		gates: [[[9, 3], [9, 4], [9, 5], [9, 6]]],
		landmarks: [
			{ name: 'Building', cells: [[2, 0], [2, 1], [3, 0], [3, 1]], previewCash: 1 },
			{ name: 'Building', cells: [[2, 6], [2, 7], [2, 8]], previewCash: 1 },
			{ name: 'Building', cells: [[7, 0], [7, 1], [8, 0], [8, 1]], previewCash: 1 },
			{ name: 'Building', cells: [[6, 8], [6, 9], [7, 8], [7, 9]], previewCash: 1 },
			{ name: 'Fountain', cells: [[5, 4], [5, 5]], boosts: 'Any', water: true },
			{ name: 'Restrooms', cells: [[4, 9], [5, 9]], previewCash: 1 },
			{ name: 'Security', cells: [[9, 9]], boosts: 'Family' },
			{ name: 'Tree', cells: [[1, 4]] },
		],
		circles: [
			{ cell: [5, 0], guests: 1 },
			{ cell: [3, 4], cash: 2 },
			{ cell: [8, 7], cash: 2 },
			{ cell: [2, 9], skip: 1 },
			{ cell: [0, 2], cash: 5 },
			{ cell: [0, 7], rating: 2 },
		],
	},
	'Two Gates': {
		text: 'Main Street: rides can connect to either gate. Join both gates with one unbroken path to gain 3 rating, once.',
		complexity: 2,
		cash: 9,
		gates: [[[9, 2], [9, 3]], [[5, 9], [6, 9]]],
		street: 3,
		landmarks: [
			{ name: 'Pond', cells: [[2, 0], [2, 1], [3, 0], [3, 1], [4, 0]], boosts: 'Water' },
			{ name: 'Rocks', cells: [[7, 6], [8, 6], [8, 7]], boosts: 'Thrill' },
			{ name: 'Security', cells: [[8, 0]], boosts: 'Family' },
			{ name: 'Restrooms', cells: [[2, 8], [2, 9]], previewCash: 1 },
			{ name: 'Tree', cells: [[1, 6]] },
			{ name: 'Tree', cells: [[9, 5]] },
		],
		circles: [
			{ cell: [9, 9], cash: 3 },
			{ cell: [6, 0], skip: 1 },
			{ cell: [2, 4], guests: 1 },
			{ cell: [0, 2], cash: 5 },
			{ cell: [0, 8], rating: 2 },
		],
	},
	Hillside: {
		text: 'High Ground: every open ride completely behind the ridge gains 1 rating. Only the two gaps lead there.',
		complexity: 3,
		cash: 9,
		gates: [[[9, 3], [9, 4], [9, 5], [9, 6]]],
		highGround: { ridge: 4, rating: 1 },
		landmarks: [
			{ name: 'Ridge', cells: [[4, 0], [4, 1], [4, 3], [4, 4], [4, 5], [4, 6], [4, 8], [4, 9]], boosts: 'Thrill' },
			{ name: 'Pond', cells: [[8, 0], [9, 0], [9, 1]], boosts: 'Water' },
			{ name: 'Security', cells: [[2, 9]], boosts: 'Family' },
			{ name: 'Restrooms', cells: [[9, 8], [9, 9]], previewCash: 1 },
			{ name: 'Tree', cells: [[1, 4]] },
		],
		circles: [
			{ cell: [5, 0], cash: 2 },
			{ cell: [6, 9], cash: 2 },
			{ cell: [2, 0], guests: 1 },
			{ cell: [3, 5], cash: 3 },
			{ cell: [2, 6], skip: 1 },
			{ cell: [0, 1], cash: 5 },
			{ cell: [0, 5], rating: 2 },
			{ cell: [0, 9], guests: 2 },
		],
	},
	Lakeside: {
		text: 'The Ferry: once a path from your gate covers a dock, the whole lake counts as path, so every ride on its shore is connected.',
		complexity: 3,
		cash: 9,
		gates: [[[9, 3], [9, 4], [9, 5], [9, 6]]],
		docks: [[5, 1], [3, 5]],
		landmarks: [
			{ name: 'Lake', cells: [[3, 3], [3, 4], [4, 2], [4, 3], [4, 4], [5, 2], [5, 3], [5, 4], [6, 3], [6, 4]], boosts: 'Water' },
			{ name: 'Rocks', cells: [[1, 0], [1, 1]], boosts: 'Thrill' },
			{ name: 'Security', cells: [[9, 0]], boosts: 'Family' },
			{ name: 'Restrooms', cells: [[9, 8], [9, 9]], previewCash: 1 },
			{ name: 'Tree', cells: [[1, 9]] },
		],
		circles: [
			{ cell: [7, 1], cash: 2 },
			{ cell: [2, 1], guests: 1 },
			{ cell: [5, 9], skip: 1 },
			{ cell: [2, 7], cash: 2 },
			{ cell: [1, 5], cash: 3 },
			{ cell: [0, 8], cash: 5 },
			{ cell: [0, 3], rating: 2 },
			{ cell: [0, 0], guests: 2 },
		],
	},
	'Old Fairground': {
		text: `The Old Helter Skelter: once, restore it ($${OLD_RIDE.restoreCost}, ${OLD_RIDE.restoreWeeks} weeks) for 2 seats and 3 rating, and it counts as a used ride, or tear it down (${OLD_RIDE.tearDownWeeks} week) to clear the land and uncover a $5 circle.`,
		complexity: 4,
		cash: 6,
		gates: [[[9, 3], [9, 4], [9, 5], [9, 6]]],
		start: { paths: [[9, 5], [8, 5], [8, 4], [7, 4]], ride: [[5, 4], [5, 5], [6, 4], [6, 5]] },
		landmarks: [
			{ name: 'Pond', cells: [[2, 0], [3, 0], [3, 1], [4, 0]], boosts: 'Water' },
			{ name: 'Rocks', cells: [[2, 8], [2, 9], [3, 9]], boosts: 'Thrill' },
			{ name: 'Security', cells: [[9, 1]], boosts: 'Family' },
			{ name: 'Restrooms', cells: [[8, 9], [9, 9]], previewCash: 1 },
			{ name: 'Tree', cells: [[1, 3]] },
			{ name: 'Tree', cells: [[6, 9]] },
		],
		circles: [
			// Under the old ride until it's gone.
			{ cell: [5, 5], cash: 5 },
			{ cell: [7, 1], cash: 2 },
			{ cell: [2, 3], guests: 1 },
			{ cell: [4, 8], skip: 1 },
			{ cell: [1, 6], cash: 3 },
			{ cell: [0, 1], cash: 5 },
			{ cell: [0, 5], rating: 2 },
		],
	},
};

// ---------------------------------------------------------------------------
// Season jobs: spring, summer and autumn
// ---------------------------------------------------------------------------

export type SeasonJobId = 'trip' | 'clean' | 'late' | 'paint' | 'radio' | 'balloons';
export interface SeasonJob {
	id: SeasonJobId;
	name: string;
	weeks: number;
	text: string;
}
/** They cost weeks, not money. */
export const SEASON_JOBS: SeasonJob[] = [
	{ id: 'trip', name: 'School trip', weeks: 1, text: '$1 for each Family guest in your line (up to $4), plus $1' },
	{ id: 'clean', name: 'Clean the paths', weeks: 1, text: '$1 for every 4 path squares in your park (up to $3), plus $1' },
	{ id: 'late', name: 'Open late', weeks: 2, text: 'Pick an open ride. It pays you its income now, plus $1' },
	{ id: 'paint', name: 'Paint a ride', weeks: 1, text: 'Pick an open ride. It gains 2 rating, once for each ride. Gain $1' },
	{ id: 'radio', name: 'Radio ad', weeks: 1, text: 'Take 1 guest of your choice from the town. Gain $1' },
	{ id: 'balloons', name: 'Free balloons', weeks: 1, text: 'Swap up to 2 guests in your line with the town. Gain $1' },
];
export const SEASON_JOB = { tripMax: 4, cleanPer: 4, cleanMax: 3, paint: 2, swap: 2 };

// ---------------------------------------------------------------------------
// Headliners (winter)
// ---------------------------------------------------------------------------

export type HeadlinerId = 'crew' | 'celebrity' | 'barge' | 'train' | 'parade' | 'food' | 'performers' | 'photos' | 'sponsor' | 'posters' | 'tickets';
export interface Headliner {
	id: HeadlinerId;
	name: string;
	weeks: number;
	cost: number;
	text: string;
}
/** Rating, guests and money they give. */
export const HEADLINER = { crew: 2, parade: 6, food: 4, foodMax: 8, performers: 3, performerRating: 2, photos: 2, celebrity: 2, sponsor: 2, posters: 3, tickets: 1 };
/** One of each. Some are face up, like season jobs. */
export const HEADLINERS: Headliner[] = [
	{ id: 'crew', name: 'TV crew', weeks: 3, cost: 4, text: 'Pick an open ride. In the morning, each guest on it scores 2 extra rating' },
	{ id: 'celebrity', name: 'Celebrity guest', weeks: 2, cost: 4, text: 'The first 2 walk-ins come to you if you have a seat of their color' },
	{ id: 'barge', name: 'Fireworks barge', weeks: 2, cost: 3, text: 'You can bid on every show, whatever rides you have' },
	{ id: 'train', name: 'Extra train', weeks: 2, cost: 3, text: 'Pick an open ride. It has 1 more seat for the Grand Opening' },
	{ id: 'parade', name: 'Light parade', weeks: 3, cost: 4, text: '6 rating at the start of the Grand Opening' },
	{ id: 'food', name: 'Food festival', weeks: 2, cost: 3, text: 'In the morning, each open stall scores 4 rating, up to 8' },
	{ id: 'performers', name: 'Street performers', weeks: 2, cost: 0, text: 'After the morning, up to 3 of your waiting guests go home happy for 2 rating each' },
	{ id: 'photos', name: 'Ride photos', weeks: 3, cost: 4, text: 'In the morning, each full ride with 2 or more seats scores 2 extra rating' },
	{ id: 'sponsor', name: 'Big sponsor', weeks: 2, cost: 0, text: '$2 for each different color among your open rides (up to $8)' },
	{ id: 'posters', name: 'Put up posters', weeks: 1, cost: 0, text: 'Take 3 guests of your choice from the town' },
	{ id: 'tickets', name: 'Season tickets', weeks: 2, cost: 0, text: '$1 for each guest in your line' },
];

// ---------------------------------------------------------------------------
// Visions
// ---------------------------------------------------------------------------

export interface Vision {
	name: string;
	text: string;
	/** How hard it is, from 1 to MAX_DIFFICULTY. Harder ones score more (see CONFIG.visionRating). */
	difficulty: 1 | 2 | 3;
	/** Guests on rides of their own color. */
	matching?: { type: GuestType; needed: number };
	/** Used rides with any guest. */
	usedRides?: number;
	everyColor?: boolean;
	/** Every open seat taken, with at least this many seats. */
	fullSeats?: number;
	/** Open rides of one color, joined edge to edge. */
	sameColorGroup?: number;
	/** Outside edges of the park with an open ride against them. */
	edges?: number;
	/** Open stalls that each touch this many open rides. */
	busyStalls?: { stalls: number; rides: number };
	/** Open rides printed with exactly 1 seat. */
	oneSeaters?: number;
	/** Squares under open rides, stalls and scenery. */
	covered?: number;
}

export const MAX_DIFFICULTY = 3;
export const ratingOf = (v: Vision) => CONFIG.visionRating[v.difficulty];

/** One card each. Easiest first. */
export const VISIONS: Vision[] = [
	{ name: 'End to End', difficulty: 1, text: 'Open rides touching all four edges of your park', edges: 4 },
	{ name: 'Second Chances', difficulty: 1, text: 'Any guests on 4 used rides', usedRides: 4 },
	{ name: 'Something for Everyone', difficulty: 1, text: 'A guest on their own color, for all four colors', everyColor: true },
	{ name: 'Themed Land', difficulty: 1, text: '3 open rides of the same color, joined side to side', sameColorGroup: 3 },
	{ name: 'Snack Break', difficulty: 1, text: '2 open stalls, each beside at least 2 open rides', busyStalls: { stalls: 2, rides: 2 } },
	{ name: 'Full House', difficulty: 2, text: 'In the morning, fill every seat on your open rides. You need at least 9 seats', fullSeats: 9 },
	{ name: 'Small Wonders', difficulty: 2, text: '7 open rides with exactly 1 seat printed on them', oneSeaters: 7 },
	{ name: 'Storybook Park', difficulty: 2, text: '4 Charm guests on Charm rides', matching: { type: 'Charm', needed: 4 } },
	{ name: 'Not an Inch to Spare', difficulty: 2, text: 'Your open rides, stalls and scenery cover at least 50 squares', covered: 50 },
	{ name: 'Making Waves', difficulty: 3, text: '4 Water guests on Water rides', matching: { type: 'Water', needed: 4 } },
	{ name: 'Thrill Capital', difficulty: 3, text: '5 Thrill guests on Thrill rides', matching: { type: 'Thrill', needed: 5 } },
	{ name: 'Family Favorite', difficulty: 3, text: '6 Family guests on Family rides', matching: { type: 'Family', needed: 6 } },
];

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
	/** X is a filled square, . is empty. */
	shape: string[];
	weeks: number;
	cost: number;
	income: number;
	rating: number;
	seats: number;
	/** Before the adjustment for player count (CONFIG.extraRideCopies). */
	copies: number;
	/** The season it goes on sale, if that isn't spring. */
	arrives?: number;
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
	seats: number;
	quirk?: string;
	/** Machine-readable quirks. */
	beside?: { type?: RideType; ride?: string; used?: boolean; rating: number };
	/** Extra rating beside a tree. */
	besideTree?: number;
	/** Extra rating with a tree, or anything except path, in the hole in its middle. */
	middle?: number;
	/** Can go on the pond, the lake or the fountain, which still count as water. */
	onWater?: boolean;
	/** Any guest scores as if on their own color in the morning. Visions still look at colors. */
	anyGuest?: boolean;
	/** How many rides this counts as for shows. */
	showCount?: number;
	noPath?: boolean;
	countsAsPath?: boolean;
	/** Extra rating with a square in the very back row. */
	backRow?: number;
}

/** Some new rides and all the scenery wait for this season, so that there's less to choose from at the start. */
export const LATE_SEASON = 2;

export const NEW_RIDES: NewRide[] = [
	{ name: 'Arcade', type: 'Family', shape: ['XX', 'XX'], weeks: 1, cost: 4, income: 2, rating: 0, seats: 1, copies: 3 },
	{ name: 'Teacups', type: 'Family', shape: ['.X.', 'XXX'], weeks: 2, cost: 4, income: 2, rating: 1, seats: 1, copies: 3 },
	{ name: 'Gardens', type: 'Charm', shape: ['XXX', 'XXX'], weeks: 2, cost: 3, income: 0, rating: 4, seats: 1, copies: 2 },
	{ name: 'Ferris Wheel', type: 'Charm', shape: ['XXXX'], weeks: 3, cost: 5, income: 2, rating: 3, seats: 1, copies: 2, arrives: LATE_SEASON },
	{ name: 'Kiddie Coaster', type: 'Family', shape: ['XXXX.', '.XXXX'], weeks: 3, cost: 6, income: 3, rating: 2, seats: 2, copies: 3 },
	{ name: 'Zip Line', type: 'Thrill', shape: ['XXXXX'], weeks: 3, cost: 6, income: 2, rating: 3, seats: 1, copies: 2, arrives: LATE_SEASON },
	{ name: 'Drop Tower', type: 'Thrill', shape: ['XX', 'XX'], weeks: 3, cost: 7, income: 3, rating: 2, seats: 1, copies: 3 },
	{ name: 'Log Flume', type: 'Water', shape: ['XXXXXX', 'X.....'], weeks: 4, cost: 7, income: 3, rating: 3, seats: 2, copies: 3 },
	{ name: 'Steel Coaster', type: 'Thrill', shape: ['XXXXX', 'XXXXX', 'XXX..', 'XXX..'], weeks: 6, cost: 10, income: 5, rating: 4, seats: 3, copies: 2 },
];

export const USED_RIDES: UsedRide[] = [
	{ name: 'Bumper Cars', type: 'Family', shape: ['XXX', 'XX.', 'X..'], weeks: 1, minBid: 2, income: 3, rating: 0, seats: 2 },
	{ name: 'Haunted House', type: 'Thrill', shape: ['.X.', 'XXX', 'X.X'], weeks: 1, minBid: 2, income: 2, rating: 2, seats: 1, quirk: '-1 rating beside Family rides', beside: { type: 'Family', rating: -1 } },
	{ name: 'Pirate Ship', type: 'Thrill', shape: ['X.X', 'XXX'], weeks: 1, minBid: 2, income: 2, rating: 2, seats: 1, quirk: '+1 rating beside Water rides', beside: { type: 'Water', rating: 1 } },
	{ name: 'Mini Golf', type: 'Family', shape: ['XX..', '.XX.', '..XX', '..XX'], weeks: 1, minBid: 2, income: 2, rating: 1, seats: 1, quirk: 'Needs no path', noPath: true },
	{ name: 'Swing Ride', type: 'Thrill', shape: ['.X.', 'XXX', '.X.'], weeks: 1, minBid: 2, income: 1, rating: 2, seats: 1 },
	{ name: 'Antique Carousel', type: 'Charm', shape: ['XX', 'XX'], weeks: 1, minBid: 3, income: 1, rating: 5, seats: 1, quirk: '+1 rating beside Gardens', beside: { ride: 'Gardens', rating: 1 } },
	{ name: 'Dark Ride', type: 'Family', shape: ['XXXX', 'X...', 'XXXX'], weeks: 2, minBid: 3, income: 3, rating: 2, seats: 2 },
	{ name: 'Monorail', type: 'Charm', shape: ['XXXXXXXX'], weeks: 2, minBid: 4, income: 1, rating: 5, seats: 1, quirk: 'Counts as path', countsAsPath: true },
	{ name: 'Observation Tower', type: 'Charm', shape: ['X'], weeks: 2, minBid: 4, income: 1, rating: 4, seats: 1, quirk: '+1 rating in the back row', backRow: 1 },
	{ name: 'Wave Pool', type: 'Water', shape: ['.XX.', 'XXXX', 'XXXX'], weeks: 3, minBid: 4, income: 3, rating: 3, seats: 2 },
	{ name: 'Looping Coaster', type: 'Thrill', shape: ['XXXX', 'X..X', 'XX.X'], weeks: 2, minBid: 5, income: 4, rating: 3, seats: 2 },
	{ name: 'Wooden Coaster', type: 'Thrill', shape: ['XXXXX', 'XX...', 'XX...', 'XX...'], weeks: 3, minBid: 5, income: 2, rating: 6, seats: 3 },
	{ name: 'Bumper Boats', type: 'Water', shape: ['XXX', 'XXX'], weeks: 1, minBid: 2, income: 2, rating: 0, seats: 1, quirk: 'Can cover the pond, lake or fountain', onWater: true },
	{ name: 'Swan Boats', type: 'Water', shape: ['XXX'], weeks: 1, minBid: 2, income: 1, rating: 1, seats: 1, quirk: '+1 rating beside a Charm ride', beside: { type: 'Charm', rating: 1 } },
	{ name: 'Splash Pad', type: 'Water', shape: ['XX', 'X.'], weeks: 1, minBid: 2, income: 1, rating: 0, seats: 1 },
	{ name: 'Treehouse', type: 'Charm', shape: ['XX', 'X.'], weeks: 1, minBid: 2, income: 0, rating: 4, seats: 1, quirk: '+1 rating beside a tree', besideTree: 1 },
	{ name: 'Sky Buckets', type: 'Charm', shape: ['X..', 'XXX', '..X'], weeks: 1, minBid: 3, income: 1, rating: 3, seats: 1, quirk: 'Counts as path', countsAsPath: true },
	{ name: 'Puppet Theater', type: 'Charm', shape: ['XXX', '.X.', '.X.'], weeks: 2, minBid: 3, income: 2, rating: 2, seats: 2 },
	{ name: 'Miniature Railway', type: 'Family', shape: ['XXX', 'X.X', 'XXX'], weeks: 2, minBid: 3, income: 3, rating: 1, seats: 2, quirk: '+2 rating with anything but path in the middle', middle: 2 },
	{ name: 'Fun House', type: 'Family', shape: ['.XX', 'XX.', '.X.'], weeks: 2, minBid: 3, income: 2, rating: 1, seats: 2, quirk: 'In the morning, every guest here scores 2 rating', anyGuest: true },
	{ name: 'Ghost Train', type: 'Thrill', shape: ['XXX.', '..XX'], weeks: 1, minBid: 3, income: 1, rating: 1, seats: 2, quirk: '+1 rating beside another used ride', beside: { used: true, rating: 1 } },
	{ name: 'Raging Rapids', type: 'Water', shape: ['XXXX..', '...XXX'], weeks: 2, minBid: 4, income: 3, rating: 2, seats: 2 },
	{ name: 'Aqua Theater', type: 'Water', shape: ['XX.XX', 'XXXXX'], weeks: 2, minBid: 4, income: 3, rating: 1, seats: 3 },
	{ name: 'Stunt Arena', type: 'Thrill', shape: ['XX.', 'XXX', '.XX'], weeks: 2, minBid: 5, income: 2, rating: 2, seats: 2, quirk: 'Counts as 2 Thrill rides for shows', showCount: 2 },
];

/** Pay $1 for each open ride beside them, and never sell out. */
export const STALL_CASH = 1;
export const STALLS: Omit<NewRide, 'type' | 'copies'>[] = [
	{ name: 'Snack Stand', shape: ['X'], weeks: 1, cost: 2, income: 0, rating: 0, seats: 0 },
	{ name: 'Gift Shop', shape: ['XX'], weeks: 1, cost: 3, income: 0, rating: 0, seats: 0 },
];

/** Scenery never needs a path. Every park has its own set, one of each piece. */
export const SCENERY: Omit<NewRide, 'type' | 'copies' | 'seats'>[] = [
	{ name: 'Statue', shape: ['X'], weeks: 1, cost: 1, income: 0, rating: 1 },
	{ name: 'Picnic Tables', shape: ['XX'], weeks: 1, cost: 1, income: 0, rating: 1 },
	{ name: 'Flower Bed', shape: ['XXX'], weeks: 1, cost: 2, income: 0, rating: 2 },
	{ name: 'Topiary', shape: ['XX', 'X.'], weeks: 1, cost: 2, income: 0, rating: 2 },
	{ name: 'Hedge', shape: ['XX.', '.XX'], weeks: 1, cost: 2, income: 0, rating: 2 },
	{ name: 'Parking Lot', shape: ['XX', 'XX'], weeks: 1, cost: 2, income: 2, rating: 0 },
];

export type RideDef = Omit<UsedRide, 'minBid'> & { used: boolean; cost: number; minBid: number; arrives?: number };

/** New and used rides in one shape, by name. */
export const RIDES: Record<string, RideDef> = Object.fromEntries([
	...[...NEW_RIDES, ...STALLS.map((s) => ({ ...s, type: 'Stall' as const })), ...SCENERY.map((s) => ({ ...s, type: 'Scenery' as const, seats: 0, noPath: true, arrives: LATE_SEASON }))].map((r) => [r.name, { ...r, minBid: 0, used: false }]),
	...USED_RIDES.map((r) => [r.name, { ...r, cost: 0, used: true }]),
	...[
		{ name: OLD_RIDE.worn, rating: 0, seats: 1, used: false },
		{ name: OLD_RIDE.restored, rating: 3, seats: 2, used: true },
	].map((r) => [r.name, { ...r, type: 'Family' as const, shape: ['XX', 'XX'], weeks: 0, cost: 0, minBid: 0, income: 2 }]),
]);
