import type { BaseGameState } from '@engine/client';

export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow' | 'purple';
export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow', 'purple'];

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
	open: boolean;
	/** Rating it gives now, quirks included (0 while closed). */
	rating: number;
	income: number;
}

export interface PlayerState {
	id: string;
	/** null when hidden from the viewer. */
	cash: number | null;
	week: number;
	/** Higher = reached its current week more recently. */
	arrival: number;
	/** Order in which it reached the current quarter line (1 = first), or null. */
	lineOrder: number | null;
	rides: PlacedRide[];
	paths: Cell[];
	/** Back rows not bought yet (missing in matches from before they could be). */
	lockedRows?: number;
	/** Rating for a full park, added at the Grand Opening. */
	fullPark?: number;
	/** Won at auction, waiting for an Install action. */
	held: string[];
	/** Weeks left on a build that ran into the quarter line. */
	carry: { uid: string; weeks: number } | null;
	/** Rating from open rides plus shows. */
	rating: number;
	income: number;
	showsWon: string[];
}

export interface Lot {
	ride: string;
	hot: boolean;
	status: 'open' | 'sold' | 'dealer' | 'scrapped';
	winner?: string;
	price?: number;
}

export interface AuctionResult {
	ride: string;
	hot: boolean;
	bids: Record<string, number>;
	/** Empty, with a null bid, when the Dealer isn't playing. */
	dealerCards: number[];
	dealerBid: number | null;
	winner: string | null;
	price: number;
}

export interface AuctionState {
	/** Whose turn it is to nominate, going around the table. */
	scheduled: string;
	/** Who actually nominates (differs if the scheduled player can't afford a lot). */
	nominator: string;
	/** Lot being bid on, or null while waiting for a nomination. */
	lot: number | null;
	/** 0 is a pass. Other players' bids read HIDDEN until revealed. */
	bids: Record<string, number>;
}

/** Stands in for another player's committed bid. */
export const HIDDEN = -1;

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
	after: Record<string, { week: number; cash: number; rating: number; income: number }>;
}

export type Stage = 'play' | 'auction' | 'opening' | 'over';

export interface ParkState extends BaseGameState {
	stage: Stage;
	players: Record<string, PlayerState>;
	firstPlayer: string;
	/** Whether the Scrap Dealer bids. */
	dealer: boolean;
	/** 1 to 4. */
	quarter: number;
	/** New rides left to build. */
	supply: Record<string, number>;
	/** Lots of the next (or current) auction. */
	lots: Lot[];
	/** Used rides not revealed yet. Secret: empty for clients. */
	usedDeck: string[];
	/** Dealer cards left this auction. Secret: empty for clients. */
	dealerDeck: number[];
	auction: AuctionState | null;
	/** Results of the current or most recent auction, in order. */
	auctionResults: AuctionResult[];
	shows: string[];
	/** Grand Opening bids, once committed. Other players' read {} until revealed. */
	showBids: Record<string, Record<string, number>>;
	showResults: ShowResult[];
	counter: number;
	log: LogLine[];
	record: PlaytestEvent[];
}

export interface ParkGameOver {
	winner: string;
	ranking: string[];
}
