/**
 * Every tunable number in the game, matching the rulebook. Balance changes should
 * only ever need this file.
 */
/** Stalls earn from the rides beside them. They have no seats and don't count for shows or 'beside' quirks. */
export type RideType = 'Family' | 'Thrill' | 'Water' | 'Charm' | 'Stall';

export type GuestType = Exclude<RideType, 'Stall'>;
export const GUEST_TYPES: GuestType[] = ['Family', 'Thrill', 'Water', 'Charm'];
/** Guests of each color. */
export type Guests = Record<GuestType, number>;

export const CONFIG = {
	/** Which rulebook draft this is. Matches started under other rules can't be continued. */
	rules: 9,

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

	/** Shaped path pieces to choose from. */
	piecesShown: 3,
	/** Loose squares laid instead of a piece. */
	loosePerAction: 2,
	/** Most path squares in a row, across or up and down. */
	maxPathRun: 4,
	pathWeeks: 1,
	/** Removes one stall, one path piece or a few loose squares. No refund. */
	demolishWeeks: 1,
	demolishLoose: 4,
	/** For each week skipped; a build always takes at least 1. */
	overtimeCost: 2,
	/** For each week rested, except in winter. */
	restCash: 1,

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
	walkInRating: 2,
	wandererRating: 1,

	/** Job cards face up. A taken one is replaced from the deck at once. */
	jobsShown: 3,
	/** Most jobs a park can do each season: it keeps the cards until the season ends. */
	jobsPerSeason: 3,
	/** Copies of each job card. Enough that the deck never runs out. */
	jobCopies: 3,
	/** Squares a mascot can walk whenever its park does a job, advertises or lays path, except in winter. */
	mascotSteps: 3,
	/** Tip when the mascot stops beside an open ride, once a season for each ride. */
	mascotTip: 1,
	/** Scored on opening morning for each ride beside the mascot with a guest on it. */
	mascotRating: 1,
	/** Rides finished in winter keep their full rating at the Grand Opening. */
	winterDebut: true,
	/** In winter, new rides can replace old ones too. */
	winterReplace: true,
	/** Winter jobs are one-off cards, 3 face up, instead of a list. */
	headliners: true,

	showsRevealed: 3,
	showRating: 3,
	minShowBid: 1,

	visionsDealt: 2,
	/** Copies of each vision card, by player count. */
	visionCopies: { 2: 1, 3: 1, 4: 2, 5: 2 } as Record<number, number>,
	visionRating: 4,
};

export interface PathPiece {
	name: string;
	/** X is a path square, . is empty. */
	shape: string[];
	copies: number;
}

export const PATH_PIECES: PathPiece[] = [
	{ name: 'Straight', shape: ['XXXX'], copies: 4 },
	{ name: 'Bend', shape: ['XXX', 'X..'], copies: 8 },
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
	/** Rides of this type beside it gain 1 rating. */
	boosts?: GuestType;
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
		cash: 9,
		gates: [[[9, 3], [9, 4], [9, 5], [9, 6]]],
		landmarks: [
			{ name: 'Building', cells: [[2, 0], [2, 1], [3, 0], [3, 1]], previewCash: 1 },
			{ name: 'Building', cells: [[2, 6], [2, 7], [2, 8]], previewCash: 1 },
			{ name: 'Building', cells: [[7, 0], [7, 1], [8, 0], [8, 1]], previewCash: 1 },
			{ name: 'Building', cells: [[6, 8], [6, 9], [7, 8], [7, 9]], previewCash: 1 },
			{ name: 'Fountain', cells: [[5, 4], [5, 5]], boosts: 'Water' },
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
		text: `The Old Helter Skelter: once, restore it ($${OLD_RIDE.restoreCost}, ${OLD_RIDE.restoreWeeks} weeks) for 2 seats and 3 rating, or tear it down (${OLD_RIDE.tearDownWeeks} week) to clear the land and uncover a $5 circle.`,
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
	{ id: 'trip', name: 'School trip', weeks: 1, text: '$1 for each Family guest in your line, up to $4' },
	{ id: 'clean', name: 'Clean the paths', weeks: 1, text: '$1 for every 4 path squares in your park, up to $3' },
	{ id: 'late', name: 'Open late', weeks: 2, text: 'Pick an open ride. It pays you its income now' },
	{ id: 'paint', name: 'Paint a ride', weeks: 1, text: 'Pick an open ride. It gains 2 rating, once for each ride' },
	{ id: 'radio', name: 'Radio ad', weeks: 1, text: 'Take 1 guest of your choice from the town' },
	{ id: 'balloons', name: 'Free balloons', weeks: 1, text: 'Swap up to 2 guests in your line with the town' },
];
export const SEASON_JOB = { tripMax: 4, cleanPer: 4, cleanMax: 3, paint: 2, swap: 2 };

// ---------------------------------------------------------------------------
// Winter jobs
// ---------------------------------------------------------------------------

export type JobId = 'staff' | 'test' | 'decorate' | 'posters' | 'tickets' | 'band' | 'ribbon' | 'barge' | 'food' | 'performers' | 'sponsor' | 'photos';
export interface Job {
	id: JobId;
	name: string;
	weeks: number;
	cost: number;
	text: string;
}

export const JOBS: Job[] = [
	{ id: 'staff', name: 'Hire staff', weeks: 3, cost: 4, text: 'Pick an open ride. Each guest on it scores 1 extra rating on opening morning' },
	{ id: 'test', name: 'Test a ride', weeks: 3, cost: 3, text: 'Pick an open ride. It has 1 more seat for the Grand Opening' },
	{ id: 'decorate', name: 'Decorate', weeks: 4, cost: 4, text: '2 rating at the start of the Grand Opening, after halving' },
	{ id: 'posters', name: 'Put up posters', weeks: 1, cost: 0, text: 'Take 2 guests of your choice from the town' },
	{ id: 'tickets', name: 'Sell season tickets', weeks: 3, cost: 0, text: '$1 for each guest in your line' },
];
/** One of each, 3 face up. Taken like season jobs, but there's no second copy. */
export const HEADLINERS: Job[] = [
	{ id: 'band', name: 'Marching band', weeks: 2, cost: 4, text: 'In the morning, your mascot scores 2 rating for each ride instead of 1' },
	{ id: 'staff', name: 'TV crew', weeks: 3, cost: 4, text: 'Pick an open ride. In the morning, each guest on it scores 1 extra rating' },
	{ id: 'ribbon', name: 'Celebrity guest', weeks: 2, cost: 4, text: 'The first 2 walk-ins come to you if you have a seat of their color' },
	{ id: 'barge', name: 'Fireworks barge', weeks: 2, cost: 3, text: 'You can bid on every show, whatever rides you have' },
	{ id: 'test', name: 'Extra train', weeks: 3, cost: 3, text: 'Pick an open ride. It has 1 more seat for the Grand Opening' },
	{ id: 'decorate', name: 'Light parade', weeks: 3, cost: 4, text: '3 rating at the start of the Grand Opening, after halving' },
	{ id: 'food', name: 'Food festival', weeks: 2, cost: 3, text: 'In the morning, each open stall scores 2 rating, up to 4' },
	{ id: 'performers', name: 'Street performers', weeks: 2, cost: 0, text: 'After the morning, up to 3 of your waiting guests go home happy for 1 rating each' },
	{ id: 'photos', name: 'Ride photos', weeks: 3, cost: 4, text: 'In the morning, each full ride with 2 or more seats scores 1 extra rating' },
	{ id: 'sponsor', name: 'Big sponsor', weeks: 2, cost: 0, text: '$2 for each color of ride you have open' },
	{ id: 'posters', name: 'Put up posters', weeks: 1, cost: 0, text: 'Take 2 guests of your choice from the town' },
	{ id: 'tickets', name: 'Season tickets', weeks: 2, cost: 0, text: '$1 for each guest in your line' },
];
export const winterJobs = () => (CONFIG.headliners ? HEADLINERS : JOBS);
export const LIGHTS_RATING = 3;
export const DECORATE_RATING = 2;
export const POSTER_GUESTS = 2;
export const TICKET_CASH = 1;

// ---------------------------------------------------------------------------
// Visions
// ---------------------------------------------------------------------------

export interface Vision {
	name: string;
	text: string;
	/** Guests on rides of their own color. */
	matching?: { type: GuestType; needed: number };
	/** Used rides with any guest. */
	usedRides?: number;
	everyColor?: boolean;
	/** Every open seat taken, with at least this many seats. */
	fullSeats?: number;
}

export const VISIONS: Vision[] = [
	{ name: 'Thrill Capital', text: '5 Thrill guests on Thrill rides', matching: { type: 'Thrill', needed: 5 } },
	{ name: 'Family Favorite', text: '7 Family guests on Family rides', matching: { type: 'Family', needed: 7 } },
	{ name: 'Storybook Park', text: '4 Charm guests on Charm rides', matching: { type: 'Charm', needed: 4 } },
	{ name: 'Second Chances', text: 'Any guests on 4 used rides', usedRides: 4 },
	{ name: 'Something for Everyone', text: 'A guest on their own color, for all four colors', everyColor: true },
	{ name: 'Full House', text: 'At least 9 seats on your open rides, all taken in the morning', fullSeats: 9 },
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
	/** [rows, cols] before rotation. */
	size: [number, number];
	weeks: number;
	cost: number;
	income: number;
	rating: number;
	seats: number;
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
	seats: number;
	quirk?: string;
	/** Machine-readable quirks. */
	beside?: { type?: RideType; ride?: string; used?: boolean; rating: number };
	/** Extra rating beside a tree. */
	besideTree?: number;
	/** Extra rating with a tree, or anything finished except path, in the hole in its middle. */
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

export const NEW_RIDES: NewRide[] = [
	{ name: 'Arcade', type: 'Family', size: [2, 2], weeks: 1, cost: 4, income: 2, rating: 0, seats: 1, copies: 3 },
	{ name: 'Teacups', type: 'Family', size: [2, 2], weeks: 2, cost: 4, income: 2, rating: 1, seats: 1, copies: 3 },
	{ name: 'Gardens', type: 'Charm', size: [2, 3], weeks: 2, cost: 3, income: 0, rating: 4, seats: 1, copies: 2 },
	{ name: 'Go-Karts', type: 'Family', size: [3, 3], weeks: 3, cost: 5, income: 4, rating: 0, seats: 2, copies: 2 },
	{ name: 'Ferris Wheel', type: 'Charm', size: [2, 3], weeks: 3, cost: 5, income: 2, rating: 3, seats: 1, copies: 2 },
	{ name: 'Kiddie Coaster', type: 'Family', size: [2, 4], weeks: 3, cost: 6, income: 3, rating: 2, seats: 2, copies: 3 },
	{ name: 'Drop Tower', type: 'Thrill', size: [2, 2], weeks: 3, cost: 7, income: 3, rating: 2, seats: 1, copies: 3 },
	{ name: 'Lazy River', type: 'Water', size: [3, 4], weeks: 4, cost: 6, income: 3, rating: 2, seats: 2, copies: 2 },
	{ name: 'Log Flume', type: 'Water', size: [2, 5], weeks: 4, cost: 7, income: 3, rating: 3, seats: 2, copies: 2 },
	{ name: 'Steel Coaster', type: 'Thrill', size: [4, 5], weeks: 6, cost: 10, income: 5, rating: 4, seats: 3, copies: 2 },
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
	{ name: 'Miniature Railway', type: 'Family', shape: ['XXX', 'X.X', 'XXX'], weeks: 2, minBid: 3, income: 3, rating: 1, seats: 2, quirk: '+2 rating with a tree, stall or ride in the middle', middle: 2 },
	{ name: 'Fun House', type: 'Family', shape: ['.XX', 'XX.', '.X.'], weeks: 2, minBid: 3, income: 2, rating: 1, seats: 2, quirk: 'In the morning, every guest here scores 1 rating', anyGuest: true },
	{ name: 'Ghost Train', type: 'Thrill', shape: ['XXX.', '..XX'], weeks: 1, minBid: 3, income: 1, rating: 1, seats: 2, quirk: '+1 rating beside another used ride', beside: { used: true, rating: 1 } },
	{ name: 'Raging Rapids', type: 'Water', shape: ['XXXX..', '...XXX'], weeks: 2, minBid: 4, income: 3, rating: 2, seats: 2 },
	{ name: 'Aqua Theater', type: 'Water', shape: ['XX.XX', 'XXXXX'], weeks: 2, minBid: 4, income: 3, rating: 1, seats: 3 },
	{ name: 'Stunt Arena', type: 'Thrill', shape: ['XX.', 'XXX', '.XX'], weeks: 2, minBid: 5, income: 2, rating: 2, seats: 2, quirk: 'Counts as 2 Thrill rides for shows', showCount: 2 },
];

/** Pay $1 for each open ride beside them, and never sell out. */
export const STALL_CASH = 1;
export const STALLS: Omit<NewRide, 'type' | 'copies'>[] = [
	{ name: 'Snack Stand', size: [1, 1], weeks: 1, cost: 2, income: 0, rating: 0, seats: 0 },
	{ name: 'Gift Shop', size: [1, 2], weeks: 1, cost: 3, income: 0, rating: 0, seats: 0 },
];

export type RideDef = Omit<UsedRide, 'minBid'> & { used: boolean; cost: number; minBid: number };

/** New and used rides in one shape, by name. */
export const RIDES: Record<string, RideDef> = Object.fromEntries([
	...[...NEW_RIDES, ...STALLS.map((s) => ({ ...s, type: 'Stall' as const }))].map((r) => [
		r.name,
		{ name: r.name, type: r.type, shape: Array(r.size[0]).fill('X'.repeat(r.size[1])), weeks: r.weeks, cost: r.cost, minBid: 0, income: r.income, rating: r.rating, seats: r.seats, used: false },
	]),
	...USED_RIDES.map((r) => [r.name, { ...r, cost: 0, used: true }]),
	...[
		{ name: OLD_RIDE.worn, rating: 0, seats: 1 },
		{ name: OLD_RIDE.restored, rating: 3, seats: 2 },
	].map((r) => [r.name, { ...r, type: 'Family' as const, shape: ['XX', 'XX'], weeks: 0, cost: 0, minBid: 0, income: 2, used: false }]),
]);
