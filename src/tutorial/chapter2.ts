import { CONFIG, RIDES } from '../data/gameConfig';
import { placedCells } from '../logic/park';
import type { ParkState, Placement } from '../logic/types';
import { CHAPTER_1 } from './chapter1';
import { RIVAL, YOU, type Play } from './localGame';
import { guide, me, playsOf, type Chapter } from './step';

const PRIZE = 'Antique Carousel';
const FIRST_LOT = 'Miniature Railway';
/** Enough to beat Moonhop Park and the Dealer. */
const SAFE_BID = 6;
const RIVAL_BIDS: Record<string, number> = { [FIRST_LOT]: 5, [PRIZE]: 5, 'Pirate Ship': 3, 'Swan Boats': 3 };
const SPOT: Placement = { row: 6, col: 5, rotation: 0, flipped: false };

const carousel = (G: ParkState) => me(G).rides.find((r) => r.ride === PRIZE);
const lastLot = (G: ParkState) => G.auctionResults[G.auctionResults.length - 1];

/** Moonhop Park picks the next ride still for sale, and bids as planned. */
function rivalAtAuction(G: ParkState): Play | null {
	const a = G.auction;
	if (!a) return null;
	if (a.lot == null) return a.nominator === RIVAL ? [RIVAL, 'nominate', G.lots.findIndex((l) => l.status === 'open')] : null;
	return a.bids[RIVAL] === undefined ? [RIVAL, 'bid', RIVAL_BIDS[G.lots[a.lot].ride]] : null;
}

/** The end of a season: resting, preview day, the auction, and placing the ride you won. */
export const CHAPTER_2: Chapter = {
	name: 'The auction',
	// Chapter 1, then the rest of spring up to the last week.
	before: [
		...CHAPTER_1.before,
		...playsOf(CHAPTER_1.steps),
		[RIVAL, 'advertise', 'Family'],
		[RIVAL, 'pass'],
		[YOU, 'build', 'Gardens', { row: 8, col: 5, rotation: 0, flipped: false }, 0],
		[YOU, 'seasonJob', 'clean', null],
		[RIVAL, 'build', 'Teacups', { row: 5, col: 2, rotation: 0, flipped: false }, 0],
		[RIVAL, 'layPaths', [[7, 2], [8, 2]]],
		[RIVAL, 'pass'],
		[YOU, 'advertise', 'Charm'],
		[YOU, 'seasonJob', 'radio', 'Water'],
		[RIVAL, 'rest'],
	],
	steps: [
		{ title: 'Spring is nearly over', text: "You've been busy! Since last time you built the Gardens, which give a lot of rating, and brought in more guests.", target: guide('park') },
		{
			title: 'Rest to the end',
			text: `Moonhop Park is already on week ${CONFIG.quarterLength}. Nothing can run past the end of a season: a longer build costs $${CONFIG.overtimeCost} Overtime for each week past the line. You have 1 week left, so rest. You earn $${CONFIG.restCash} for each week you skip.`,
			target: guide('rest'),
			act: true,
			play: [YOU, 'rest'],
			done: (G) => G.stage === 'auction',
		},
		{
			title: "It's preview day!",
			text: (G) => `Your guests tried out your rides, and you earned $${G.previews[YOU].total}: ${G.previews[YOU].rides.map((r) => `$${r.paid} from the ${r.ride}`).join(' and ')}. Everyone stays in line, ready for next time.`,
			target: guide('glance'),
		},
		{ title: 'The auction', text: `These ${CONFIG.lotsPerAuction[2]} used rides are for sale. Players take turns choosing the next one to sell, starting with the lowest rating. That's Moonhop Park.`, target: guide('auction-now') },
		{
			title: 'Everyone bids at once',
			text: 'Moonhop Park chooses a ride. Then you both make a hidden bid, and the highest one wins.',
			target: guide('auction-now'),
			rival: [
				[RIVAL, 'nominate', 3],
				[RIVAL, 'bid', RIVAL_BIDS[FIRST_LOT]],
			],
		},
		{
			title: 'Let this one go',
			text: `The ${FIRST_LOT} takes up a lot of room, and there's something better for your park. Click Pass.`,
			target: guide('bid'),
			act: true,
			play: [YOU, 'bid', 0],
			accepts: (amount) => amount === 0,
			done: (G) => G.auctionResults.length === 1,
		},
		{
			title: 'The Dealer got it',
			text: (G) => `Moonhop Park bid $${lastLot(G).bids[RIVAL]}, but the Scrap Dealer had $${lastLot(G).dealerBid}. In a 2-player game, the Dealer bids the minimum plus a card. This ride was hot, so it flipped ${CONFIG.dealerCardsForHotLot} cards and used the higher one.`,
			target: guide('results'),
		},
		{
			title: 'Now you choose',
			text: `The ${PRIZE} gives ${RIDES[PRIZE].rating} rating, and 1 more beside your Gardens. Click Auction this.`,
			target: guide(`lot-${PRIZE}`),
			act: true,
			play: [YOU, 'nominate', 2],
			done: (G) => G.auction?.lot != null,
		},
		{
			title: 'Make your bid',
			text: `Only the winner pays. You really want this one, so bid at least $${SAFE_BID}. Change the number, then click Bid.`,
			target: guide('bid'),
			act: true,
			mid: true,
			reply: rivalAtAuction,
			play: [YOU, 'bid', SAFE_BID],
			accepts: (amount) => Number(amount) >= SAFE_BID,
			done: (G) => G.auctionResults.length === 2,
		},
		{ title: "It's yours!", text: (G) => `You paid $${lastLot(G).price}. Moonhop Park bid $${lastLot(G).bids[RIVAL]} and the Dealer bid $${lastLot(G).dealerBid}. If you tie with the Dealer, you win.`, target: guide('results') },
		{
			title: 'Two more to go',
			text: 'These are up to you. Bid what you think they are worth, or pass and save your money for summer.',
			target: guide('auction-now'),
			act: true,
			reply: rivalAtAuction,
			free: [
				[YOU, 'bid', 0],
				[YOU, 'nominate', 1],
				[YOU, 'bid', 0],
			],
			done: (G) => G.stage === 'play',
		},
		{ title: 'The auction is over', text: (G) => `Here's how each ride went. You have $${me(G).cash} left to build with.`, target: guide('results') },
		{ title: 'Summer begins', text: 'Summer brings more to build: the Ferris Wheel, the Zip Line and your own scenery. New jobs and used rides come up too.', target: guide('ride-lot') },
		{
			title: `Place your ${PRIZE}`,
			text: `It's already paid for, and it only takes ${RIDES[PRIZE].weeks} week to set up. Click it.`,
			target: guide(`held-${PRIZE}`),
			act: true,
			done: (_, ui) => ui.mode?.ride === PRIZE,
		},
		{ title: 'The perfect spot', text: 'Click the glowing squares. Here it touches your path, your Gardens, the Restrooms and the Fountain Plaza.', target: guide('grid'), act: true, mid: true, cells: placedCells(PRIZE, SPOT), done: (_, ui) => !!ui.pinned },
		{ title: 'Place it', text: 'The bar shows what you gain before you commit.', target: guide('placing'), act: true, click: guide('confirm'), mid: true, play: [YOU, 'install', PRIZE, SPOT, 0], done: (G) => !!carousel(G) },
		{
			title: 'Open right away!',
			text: (G) => `It gives ${carousel(G)!.rating} rating: ${RIDES[PRIZE].rating}, plus 1 beside the Gardens and 1 beside the Fountain Plaza. And it earns $1 more on preview days beside the Restrooms.`,
			target: guide('park'),
		},
		{ title: "That's a full season!", text: "Summer and autumn work the same way: build, preview day, auction. Winter is different: it ends with your Grand Opening. That's next!" },
	],
};
