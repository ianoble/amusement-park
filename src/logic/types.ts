import type { BaseGameState } from '@engine/client';
import type { GuestType, Guests, HeadlinerId, MapId, SeasonJobId } from '../data/gameConfig';

/** Each color is a park of its own. Red and blue were only offered in older matches. */
export type PlayerColor = 'yellow' | 'purple' | 'green' | 'white' | 'pink' | 'teal' | 'brown' | 'gray' | 'red' | 'blue';
/** The colors to choose from: the base game's four, then the expansion's. */
export const PLAYER_COLORS: PlayerColor[] = ['yellow', 'purple', 'green', 'white', 'pink', 'teal', 'brown', 'gray'];

/** [row, col]; row 0 is the back of the park, the last row is the front (gate) edge. */
export type Cell = [number, number];

export interface Placement {
	/** Top-left of the piece's bounding box after flipping and rotating. */
	row: number;
	col: number;
	/** Clockwise quarter turns. */
	rotation: number;
	flipped: boolean;
}

export interface PlacedRide {
	uid: string;
	ride: string;
	cells: Cell[];
	/** False while under construction. */
	built: boolean;
	/** Finished in winter, so its rating isn't halved. */
	debut?: boolean;
	open: boolean;
	/** Rating it gives now, landmarks and quirks included (0 while closed). */
	rating: number;
	/** What it pays on a preview day once it has a guest (for a stall, always), without color matches. */
	income: number;
	/** Grand Opening: who rode in the morning, and who took the seats after lunch. */
	morning?: GuestType[];
	afternoon?: GuestType[];
}

/** Rating gained in each part of the Grand Opening. */
export interface Score {
	start: number;
	headliners: number;
	morning: number;
	mascot: number;
	walkIns: number;
	wanderers: number;
	shows: number;
	vision: number;
}

export interface PlayerState {
	id: string;
	/** Which land the park is on: the standard map if missing. */
	map?: MapId;
	/** Has gained the rating for joining the gates. */
	linked?: boolean;
	/** null when hidden from the viewer. */
	cash: number | null;
	week: number;
	/** Higher = reached its current week more recently. */
	arrival: number;
	/** Order in which it reached the current quarter line (1 = first), or null. */
	lineOrder: number | null;
	rides: PlacedRide[];
	/** Every path square, whether from a piece or loose. */
	paths: Cell[];
	/** Path pieces laid, which can only be demolished whole. */
	pathPieces: { piece: string; cells: Cell[] }[];
	/** Back rows not cleared yet. */
	lockedRows: number;
	/** Guests waiting outside the gate. */
	line: Guests;
	/** Bonus circles already gained, as "row,col". Each pays once. */
	circles: string[];
	/** Rating from bonus circles, kept even if the ride closes. */
	circleRating: number;
	/** Headliner cards taken in winter. */
	jobs: HeadlinerId[];
	/** In winter: how many more new rides may replace an old one. */
	renovations?: number;
	/** The path square its mascot stands on, once there is a path. */
	mascot?: Cell;
	/** Rides (by uid) its mascot has visited this season. */
	visited?: string[];
	/** Job cards done this season. */
	jobCards?: SeasonJobId[];
	/** Rides (by uid) it has painted. */
	painted?: string[];
	/** Rides (by uid) with this player's TV crew and extra seat. */
	crewed?: string;
	extraSeat?: string;
	/** Vision cards dealt, until one is kept. Hidden from the others. */
	visionsDealt: string[];
	/** null while hidden from the viewer or not chosen. */
	vision: string | null;
	visionMet?: boolean;
	/** Has seated their guests on opening morning. */
	seated?: boolean;
	/** Set once the Grand Opening starts. */
	score?: Score;
	/** Won at auction, waiting for an Install action. */
	held: string[];
	/** Weeks left on a build that ran into the quarter line. */
	carry: { uid: string; weeks: number } | null;
	/** From open rides and circles; from the Grand Opening on, the score so far. */
	rating: number;
	showsWon: string[];
}

export interface Lot {
	ride: string;
	hot: boolean;
	status: 'open' | 'sold' | 'dealer' | 'unsold';
	winner?: string;
	price?: number;
}

export interface AuctionResult {
	ride: string;
	hot: boolean;
	bids: Record<string, number>;
	/** Empty, with a null bid, when the Dealer isn't bidding. */
	dealerCards: number[];
	dealerBid: number | null;
	winner: string | null;
	price: number;
}

export interface AuctionState {
	/** Who chooses the next lot, going around the table. */
	nominator: string;
	/** Lot being bid on, or null while waiting for a nomination. */
	lot: number | null;
	/** 0 is a pass. Other players' bids read HIDDEN until revealed. */
	bids: Record<string, number>;
}

/** Stands in for another player's committed bid. */
export const HIDDEN = -1;

export interface PreviewResult {
	total: number;
	/** One line per ride or stall that paid. */
	rides: { ride: string; paid: number; guests: GuestType[] }[];
}

export interface ShowResult {
	show: string;
	bids: Record<string, number>;
	winner: string | null;
}

export interface LogLine {
	seat: string | null;
	text: string;
}

/** One entry of the full playtest log (secrets included, only sent once the game is over). */
export interface PlaytestEvent {
	n: number;
	type: string;
	seat: string | null;
	quarter: number;
	data: Record<string, unknown>;
	after: Record<string, { week: number; cash: number; rating: number }>;
}

export type Stage = 'setup' | 'play' | 'auction' | 'morning' | 'wander' | 'opening' | 'over';

export interface ParkState extends BaseGameState {
	stage: Stage;
	/** CONFIG.rules when the match was created. */
	rules: number;
	players: Record<string, PlayerState>;
	firstPlayer: string;
	/** Who has done one action this turn and may do a second, and which one they can't repeat. */
	acted?: { seat: string; action: string } | null;
	/** Everyone picks a map along with their vision. */
	chooseMaps?: boolean;
	/** Whether the Scrap Dealer bids. */
	dealer: boolean;
	/** 1 to 4. */
	quarter: number;
	/** New rides left to build. */
	supply: Record<string, number>;
	/** Path pieces face up, by name. */
	pathShop: string[];
	/** Path pieces face down, next one last. Secret: empty for clients. */
	pathPile: string[];
	/** Lots of the next (or current) auction. */
	lots: Lot[];
	/** Used rides not revealed yet. Secret: empty for clients. */
	usedDeck: string[];
	/** Dealer cards left this auction. Secret: empty for clients. */
	dealerDeck: number[];
	auction: AuctionState | null;
	/** Results of the current or most recent auction, in order. */
	auctionResults: AuctionResult[];
	/** Guests anyone can pick from. */
	town: GuestType[];
	/** Top of the bag is the last one. Secret: empty for clients, who only get the count. */
	bag: GuestType[];
	bagLeft?: number;
	/** What each park earned on the last preview day. */
	previews: Record<string, PreviewResult>;
	/** Whose waiting guest leaves next, while they have a choice of parks. */
	wanderer: string | null;
	/** Job cards face up. None in winter. */
	seasonJobs: SeasonJobId[];
	/** Job cards face down, next one last. Secret: empty for clients. */
	jobDeck: SeasonJobId[];
	/** Headliner cards face up in winter, and the rest of the deck (secret). */
	headliners: HeadlinerId[];
	headlinerDeck: HeadlinerId[];
	shows: string[];
	/** Grand Opening bids, once committed. Other players' read {} until revealed. */
	showBids: Record<string, Record<string, number>>;
	showResults: ShowResult[];
	counter: number;
	log: LogLine[];
	record: PlaytestEvent[];
}

export interface ParkGameOver {
	/** Highest ranked. A shared victory lists everyone in `winners`. */
	winner: string;
	winners: string[];
	ranking: string[];
}
