import { CONFIG, HEADLINER, HEADLINERS, isRide, RIDES, type GuestType } from '../data/gameConfig';
import { ranking } from '../logic/game';
import { countGuests, listGuests, openSeats, suggestSeating, tally, type Seating } from '../logic/guests';
import { pieceCells, placedCells, refreshPark } from '../logic/park';
import type { Cell, ParkState, PlayerState } from '../logic/types';
import { pull, RIVAL, YOU } from './localGame';
import { guide, me, type Chapter } from './step';

const other = (G: ParkState) => G.players[RIVAL];
const PARADE = HEADLINERS.find((h) => h.id === 'parade')!;
/** You're the only one who qualifies for this one. */
const SURE_SHOW = 'Fireworks';
const CONTESTED = 'Character Parade';

/** [name, row, col, turns, and whether it was painted or finished this winter] */
type Built = [name: string, row: number, col: number, rotation?: number, extra?: 'painted' | 'new'];
function fill(p: PlayerState, paths: Cell[], rides: Built[]) {
	p.lockedRows = 0;
	p.renovating = true;
	p.paths = paths;
	p.rides = rides.map(([ride, row, col, rotation = 0, extra], i) => ({ uid: `s${p.id}-${i}`, ride, cells: placedCells(ride, { row, col, rotation, flipped: false }), built: true, open: false, rating: 0, income: 0, ...(extra === 'new' ? { debut: true } : {}) }));
	p.painted = p.rides.filter((_, i) => rides[i][4] === 'painted').map((r) => r.uid);
	refreshPark(p);
}

/** The same two parks, 5 weeks before the Grand Opening. */
function lastWeeks(G: ParkState) {
	const [you, rival] = [me(G), other(G)];
	G.stage = 'play';
	G.quarter = 4;
	you.map = rival.map = 'Standard';
	you.vision = 'Something for Everyone';
	rival.vision = 'End to End';
	you.week = 47;
	rival.week = CONFIG.weeks;
	rival.lineOrder = 1;
	you.cash = 14;
	rival.cash = 9;

	const straight = pieceCells('Straight', { row: 6, col: 4, rotation: 1, flipped: false });
	you.circles = ['2,0', '2,4', '0,4', '1,6', '9,9'];
	you.circleRating = 2;
	fill(
		you,
		[...straight, [8, 5], [8, 6], [8, 7], [7, 7], [7, 8], [7, 9], [6, 9], [5, 9], [6, 3], [5, 3], [4, 3], [3, 3], [3, 4], [3, 5], [3, 6], [2, 6]],
		[
			['Teacups', 6, 1, 0, 'painted'],
			['Gardens', 4, 4],
			['Antique Carousel', 6, 5],
			['Drop Tower', 4, 7],
			['Log Flume', 2, 0],
			['Kiddie Coaster', 0, 4],
			['Snack Stand', 3, 7],
			['Flower Bed', 9, 7],
		],
	);
	fill(
		rival,
		[[8, 3], [9, 3], [9, 4], [9, 5], [7, 2], [8, 2], [7, 1], [6, 1], [5, 1], [9, 6], [9, 7], [9, 8], [9, 9], [8, 9], [7, 9], [6, 9], [5, 9], [5, 8], [5, 7], [5, 6], [5, 5], [5, 4]],
		[
			['Kiddie Coaster', 7, 3, 0, 'painted'],
			['Teacups', 5, 2, 0, 'painted'],
			['Swan Boats', 5, 0, 1, 'painted'],
			['Drop Tower', 3, 6, 0, 'new'],
			['Pirate Ship', 3, 3, 0, 'painted'],
			['Observation Tower', 4, 8, 0, 'new'],
			['Snack Stand', 6, 6],
		],
	);
	for (const r of [...you.rides, ...rival.rides]) if (isRide(RIDES[r.ride].type) && !RIDES[r.ride].used) G.supply[r.ride]--;

	const guests: GuestType[] = [...G.bag, ...G.town, ...listGuests(you.line), ...listGuests(rival.line)];
	you.line = tally(pull<GuestType>(guests, ['Family', 'Family', 'Family', 'Thrill', 'Thrill', 'Water', 'Charm', 'Charm', 'Charm']));
	rival.line = tally(pull<GuestType>(guests, ['Family', 'Family', 'Thrill', 'Thrill', 'Water']));
	G.town = pull<GuestType>(guests, ['Water', 'Thrill', 'Charm', 'Family', 'Water']);
	G.bag = guests;

	G.lots = [];
	G.seasonJobs = [];
	G.jobDeck = [];
	const deck = HEADLINERS.map((h) => h.id);
	G.headliners = pull(deck, ['posters', 'parade', 'tickets']);
	G.headlinerDeck = deck;
	G.log = [{ seat: null, text: 'Winter begins.' }];
}

/** How many guests have a seat. */
const seated = (seating: unknown) => Object.values((seating ?? {}) as Seating).flat().length;
const SEATS = 8;
const points = (n: number) => `${n} rating`;

/** The end of winter, then the whole Grand Opening. */
export const CHAPTER_3: Chapter = {
	name: 'Grand Opening',
	scene: lastWeeks,
	before: [],
	steps: [
		{ title: "It's almost time!", text: (G) => `It's winter, and the Grand Opening is ${CONFIG.weeks - me(G).week} weeks away. Look how your park has grown!`, target: guide('park') },
		{ title: 'Winter is different', text: 'There are no jobs, ads or auctions now. Instead you can book Headliners to get ready for the big day. And any ride you finish in winter gives double rating.', target: guide('headliners') },
		{
			title: 'Book a Headliner',
			text: `The ${PARADE.name} costs $${PARADE.cost} and ${PARADE.weeks} weeks, and gives ${HEADLINER.parade} rating when the gates open. Book it.`,
			target: guide('headliner-parade'),
			act: true,
			play: [YOU, 'headliner', 'parade', null],
			done: (G) => me(G).jobs.includes('parade'),
		},
		{
			title: 'Dress Rehearsal',
			text: (G) => `You have ${CONFIG.weeks - me(G).week} weeks left. In winter, resting lets you test your rides: 1 rating a week, up to ${CONFIG.rehearsalMax}. Rest, and get ready to open the gates!`,
			target: guide('rest'),
			act: true,
			play: [YOU, 'rest'],
			done: (G) => G.stage === 'morning',
		},
		// The gates fill the whole screen, in front of this bubble.
		{ title: 'The gates are opening!', text: 'Let the guests in.', target: guide('gates'), act: true, mid: true, done: () => !document.querySelector(guide('gates')) },
		{
			title: 'Morning: your guests ride',
			text: (G) => `A guest on their own color scores ${CONFIG.ownColorRating} rating. On another color they pay you $${CONFIG.wrongColorCash[2]} instead. Filling a 2-seat ride scores ${CONFIG.fullSeatRating} more. You have ${countGuests(me(G).line)} guests and ${openSeats(me(G))} seats.`,
			target: guide('morning'),
		},
		{
			title: 'No seat? They wait',
			text: (G) => `${countGuests(me(G).line)} guests, ${openSeats(me(G))} seats: ${countGuests(me(G).line) - openSeats(me(G))} guest has to miss the morning. You choose who. They score nothing and stay in your line. At the end of the afternoon they give up and go to a rival with an empty seat, who gets ${points(CONFIG.wandererRating)}. If no rival has one, they go home.`,
			target: guide('morning'),
		},
		{
			title: 'Fill every seat',
			text: `Pick a color, then click empty seats. Or click Suggest seats and let the game do it. When all ${SEATS} are full, click Seat these guests.`,
			target: guide('morning'),
			act: true,
			reply: (G) => (G.stage === 'morning' && !other(G).seated ? [RIVAL, 'seatGuests', suggestSeating(other(G), 2)] : null),
			play: [YOU, 'seatGuests', { 's0-0': ['Family'], 's0-1': ['Charm'], 's0-2': ['Charm'], 's0-3': ['Thrill'], 's0-4': ['Water', 'Thrill'], 's0-5': ['Family', 'Family'] }],
			accepts: (seating) => seated(seating) === SEATS,
			done: (G) => G.stage === 'opening',
		},
		{
			title: 'What a morning!',
			text: (G) => `Your guests scored ${points(me(G).score!.morning)}. ${me(G).visionMet ? "You met your secret vision too, but that's revealed at the very end." : "You didn't meet your vision this time. It needed a guest of every color on a ride of their own color."}`,
			target: guide('day'),
		},
		{
			title: 'Afternoon: walk-ins',
			text: (G) => `Every seat is empty again, and ${CONFIG.walkIns[2]} new guests walk in. Each wants a ride of their own color. If both parks have room, they pick the lower rating. You got ${me(G).score!.walkIns / CONFIG.walkInRating}, worth ${CONFIG.walkInRating} rating each.`,
			target: guide('day'),
		},
		{
			title: 'One got away',
			text: (G) => `Remember the guest who missed the morning? They got tired of waiting in your line and left for an empty seat at Moonhop Park. That's ${points(other(G).score!.wanderers)} for Moonhop Park. It pays to have a seat for everyone!`,
			target: guide('day'),
		},
		{
			title: 'Night: the shows',
			text: `Now spend the rest of your money. Each show is worth ${CONFIG.showRating} rating to the highest bid. Bids are hidden, and the money is gone even if you lose. You can only bid on shows that fit your park.`,
			target: guide('shows'),
		},
		{
			title: 'Split your money',
			text: (G) => `Only you can bid on the ${SURE_SHOW}, so $1 wins it. Put the rest on the ${CONTESTED}, where Moonhop Park can spend up to $${other(G).cash}. Then click Commit.`,
			target: guide('shows'),
			act: true,
			reply: (G) => (G.stage === 'opening' && !(RIVAL in G.showBids) ? [RIVAL, 'commitShows', { 'Stunt Show': 1, [CONTESTED]: other(G).cash! - 2 }] : null),
			play: [YOU, 'commitShows', { [SURE_SHOW]: 1, [CONTESTED]: 10 }],
			accepts: (split) => ((split as Record<string, number>)[SURE_SHOW] ?? 0) >= 1,
			done: (G) => G.stage === 'over',
		},
		{ title: 'The big reveal', text: 'First the shows, one at a time. Then everyone turns over their secret vision, and the ratings are final.', target: guide('final') },
		{
			title: "You're ready to open your own park!",
			text: (G) => `${ranking(G)[0] === YOU ? 'You won' : 'Moonhop Park won this time'}, ${G.players[ranking(G)[0]].rating} to ${G.players[ranking(G)[1]].rating}. That's everything you need to know. Start a game from the lobby, and fill the empty seats with bots if you're on your own.`,
		},
	],
};
