import { CONFIG, RIDES } from '../data/gameConfig';
import { previewDay } from '../logic/guests';
import { pieceCells, placedCells } from '../logic/park';
import type { Cell, ParkState, Placement } from '../logic/types';
import { RIVAL, YOU, type Play } from './localGame';

/** What the player is in the middle of on the game screen. */
export interface Placing {
	mode: { kind: string; ride?: string; piece?: string } | null;
	rotation: number;
	pinned: Cell | null;
}

export interface Step {
	title: string;
	text: string | ((G: ParkState) => string);
	/** What to light up. Nothing means a bubble in the middle. */
	target?: string;
	/** The player clicks the lit-up part, until `done`. Otherwise there's a Next button. */
	act?: boolean;
	/** The only part of it that can be clicked, if that isn't all of it. */
	click?: string;
	done?: (G: ParkState, ui: Placing) => boolean;
	/** The move this step waits for. The player may choose something else of the same kind if the lit-up part offers it. */
	play?: Play;
	/** Where the piece has to go. */
	cells?: Cell[];
	/** In the middle of placing something, so Back skips it. */
	mid?: boolean;
	rotate?: boolean;
	/** The rival's moves, played while the player watches. The Next button comes after the last one. */
	rival?: Play[];
}

const guide = (name: string) => `[data-guide="${name}"]`;
const me = (G: ParkState) => G.players[YOU];

const TEACUPS: Placement = { row: 6, col: 1, rotation: 0, flipped: false };
const STRAIGHT: Placement = { row: 6, col: 4, rotation: 1, flipped: false };
const teacupCells = placedCells('Teacups', TEACUPS);
const pathCells = pieceCells('Straight', STRAIGHT);
const teacups = (G: ParkState) => me(G).rides.find((r) => r.ride === 'Teacups');

/** Build your park: a first ride, a path, the calendar, a job and some guests. */
export const CHAPTER_1: Step[] = [
	{ title: 'Welcome to Turnstile!', text: "You have one year to build an amusement park, and one day to open it. I'll walk you through your first few turns." },
	{
		title: 'Pick a secret goal',
		text: 'This is your vision. Meet it by the Grand Opening for extra rating. Either one is fine for now.',
		target: guide('vision'),
		act: true,
		play: [YOU, 'keepVision', 'Something for Everyone'],
		done: (G) => G.stage === 'play',
	},
	{ title: 'This is your park', text: 'Guests come in through the gate at the bottom. The dark rows at the back are locked until you pay to clear them.', target: guide('park') },
	{ title: 'Money, rating and guests', text: 'Money builds rides. Guests in your line will fill them. But the highest rating at the end wins the game.', target: guide('glance') },
	{ title: 'Time is your other budget', text: `The year has ${CONFIG.weeks} weeks, and everything you do uses some up. Your bear shows which week you're on.`, target: guide('calendar') },
	{
		title: 'Build your first ride',
		text: `Let's start with the Teacups. They cost $${RIDES.Teacups.cost} and take ${RIDES.Teacups.weeks} weeks. Click them.`,
		target: guide('ride-Teacups'),
		act: true,
		done: (_, ui) => ui.mode?.ride === 'Teacups',
	},
	{
		title: 'Choose the spot',
		text: 'Click the glowing squares. Family rides gain 1 rating beside Security, so this is a good place.',
		target: guide('grid'),
		act: true,
		mid: true,
		cells: teacupCells,
		done: (_, ui) => !!ui.pinned,
	},
	{ title: 'Build it!', text: 'This bar always tells you what will happen before you commit.', target: guide('placing'), act: true, click: guide('confirm'), mid: true, play: [YOU, 'build', 'Teacups', TEACUPS, 0], done: (G) => !!teacups(G) },
	{ title: "It's built, but closed", text: 'Nobody can reach it yet. Rides only open when a path connects them to the gate.', target: guide('grid') },
	{
		title: 'Lay a path',
		text: 'On your turn you can do 1 or 2 different actions, so you have time for a path. Take the Straight piece.',
		target: guide('piece-Straight'),
		act: true,
		done: (_, ui) => ui.mode?.piece === 'Straight',
	},
	{ title: 'Turn it', text: 'It needs to run up from the gate. Click Rotate, or press R.', target: guide('rotate'), act: true, mid: true, rotate: true, done: (_, ui) => ui.rotation === STRAIGHT.rotation },
	{ title: 'Connect it to the gate', text: 'Click the glowing squares.', target: guide('grid'), act: true, mid: true, cells: pathCells, done: (_, ui) => !!ui.pinned },
	{ title: 'Lay the path', text: 'Paths are free, but each one takes a week.', target: guide('placing'), act: true, click: guide('confirm'), mid: true, play: [YOU, 'layPiece', 'Straight', STRAIGHT], done: (G) => me(G).paths.length > 0 },
	{ title: 'The Teacups are open!', text: (G) => `Your rating is now ${me(G).rating}: ${RIDES.Teacups.rating} for the ride, and ${me(G).rating - RIDES.Teacups.rating} for building it beside Security.`, target: guide('park') },
	{
		title: 'Who goes next?',
		text: (G) => `Whoever is furthest back on the calendar. You're on week ${me(G).week}, so Moonhop Park gets to catch up. Watch the rabbit.`,
		target: guide('calendar'),
		rival: [
			[RIVAL, 'build', 'Kiddie Coaster', { row: 7, col: 3, rotation: 0, flipped: false }, 0],
			[RIVAL, 'layPiece', 'Bend', { row: 8, col: 3, rotation: 2, flipped: true }],
			[RIVAL, 'seasonJob', 'trip', null],
		],
	},
	{
		title: 'Your turn again',
		text: (G) => `They're on week ${G.players[RIVAL].week} now, and you're back on week ${me(G).week}. You keep taking turns until you pass them. Big builds are great, but they let your rivals do more.`,
		target: guide('calendar'),
	},
	{
		title: 'Do a job',
		text: "Jobs cost time but no money, so there's always something useful to do. Click Choose on Paint a ride.",
		target: guide('job-paint'),
		act: true,
		done: () => !!document.querySelector(guide('job-choice')),
	},
	{ title: 'Paint the Teacups', text: 'A fresh coat of paint is worth 2 rating, and every job pays at least $1.', target: guide('job-choice'), act: true, mid: true, play: [YOU, 'seasonJob', 'paint', 'r3'], done: (G) => !!me(G).painted?.length },
	{
		title: 'Bring in some guests',
		text: `You're still behind, so go again. Advertising takes ${CONFIG.advertiseWeeks} weeks. Pick any guest from the town, and 1 more joins from the bag. Guests like rides of their own color best.`,
		target: guide('advertise'),
		act: true,
		play: [YOU, 'advertise', 'Family'],
		done: (G) => G.acted?.action === 'advertise',
	},
	{ title: 'End your turn', text: "You've passed Moonhop Park, so they go next. You could do 1 more action of a different kind first, but let's stop here.", target: guide('end-turn'), act: true, play: [YOU, 'pass'], done: (G) => !G.acted },
	{ title: 'Preview day', text: (G) => `When everyone reaches week ${CONFIG.quarterLength}, spring ends and your guests try out your rides. Right now you'd earn $${previewDay(me(G)).total}: $${RIDES.Teacups.income} from the Teacups, plus $${previewDay(me(G)).total - RIDES.Teacups.income} because a Family guest is on a Family ride.`, target: guide('preview') },
	{ title: 'Then comes the auction', text: 'After spring, summer and autumn, you bid against each other for used rides like these. They come in odd shapes, but they can be real bargains.', target: guide('auction') },
	{ title: "You've got the basics!", text: 'Build rides, connect them to the gate and fill your line with guests. After winter, the gates open, your guests take their seats, and the highest rating wins. Have fun!' },
];
