<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, toRef, watch } from 'vue';
import { loadSession, useGame, useTurnNotifications } from '@engine/client';
import { CONFIG, isRide, LATE_SEASON, NEW_RIDES, OLD_RIDE, RIDES, SCENERY, SEASONS, STALLS, VISIONS } from '../data/gameConfig';
import { actors, buildWeeks, checkMove, gameDef, gatesOpen, isCurrentRules, isWinter, mapPicker, maxOvertime, onSale, overLimit, quarterLine, ranking, season, secondAction } from '../logic/game';
import { styleOf } from '../logic/bot';
import { countGuests, listGuests, openSeats, previewDay, rehearsalRating } from '../logic/guests';
import { blockWarnings, cellKey, ferryRuns, lockedRows, mapOf, newCircles, overlappedRides, pathPiece, pieceCells, placedCells, previewPark, shapeCells, wornRide } from '../logic/park';
import { PLAYER_COLORS, type Cell, type ParkState, type Placement } from '../logic/types';
import { useMatchPlayers } from '../composables/useMatchPlayers';
import { useBotPlayers } from '../composables/useBotPlayers';
import Mascot from '../components/Mascot.vue';
import { PARKS, TYPE_HEX } from '../components/theme';
import ParkGrid from '../components/ParkGrid.vue';
import RideShape from '../components/RideShape.vue';
import RideStats from '../components/RideStats.vue';
import Tracks from '../components/Tracks.vue';
import NextAuction from '../components/NextAuction.vue';
import RivalPark from '../components/RivalPark.vue';
import Scoreboard from '../components/Scoreboard.vue';
import ShowsPanel from '../components/ShowsPanel.vue';
import AuctionPanel from '../components/AuctionPanel.vue';
import AuctionResults from '../components/AuctionResults.vue';
import GuestDots from '../components/GuestDots.vue';
import VisionPanel from '../components/VisionPanel.vue';
import VisionValue from '../components/VisionValue.vue';
import ReturnPanel from '../components/ReturnPanel.vue';
import GateOpening from '../components/GateOpening.vue';
import MorningPanel from '../components/MorningPanel.vue';
import OpeningScores from '../components/OpeningScores.vue';
import SeasonJobs from '../components/SeasonJobs.vue';
import Headliners from '../components/Headliners.vue';
import OpeningPanel from '../components/OpeningPanel.vue';
import GameOverPanel from '../components/GameOverPanel.vue';
import ParkLog from '../components/ParkLog.vue';
import type { LocalGame } from '../tutorial/localGame';

/** The tutorial passes in its own `local` game, and the squares where the piece in hand has to go. */
const props = defineProps<{ matchID: string; playerID: string; local?: LocalGame; target?: Cell[] }>();
const { isConnected, reconnecting, connect, disconnect, state, move } = props.local ?? useGame<ParkState>();
const { nameOf, seats } = props.local ?? useMatchPlayers(toRef(props, 'matchID'));
if (!props.local) useBotPlayers(toRef(props, 'matchID'), toRef(props, 'playerID'));
const { requestPermission, permission, supported } = useTurnNotifications({ displayName: gameDef.displayName, body: "It's your turn in Turnstile." });

const loaded = computed(() => !!state.value?.players && props.playerID in state.value.players);
const G = computed(() => state.value as ParkState);
const outdated = computed(() => loaded.value && !isCurrentRules(G.value));
/** Undefined until the first sync (the template only renders once loaded). */
const me = computed(() => G.value.players?.[props.playerID]);
/** Everyone else, in table order from my left. */
const opponents = computed(() => {
	const all = Object.values(G.value.players);
	const i = all.findIndex((p) => p.id === props.playerID);
	return [...all.slice(i + 1), ...all.slice(0, i)];
});
const acting = computed(() => (loaded.value ? actors(G.value) : []));
const myMove = computed(() => acting.value.includes(props.playerID));
/** Free to choose any action. */
const myTurn = computed(() => myMove.value && G.value.stage === 'play' && !overLimit(me.value) && !me.value.carry);
/** Bots are only marked by the name the lobby gives them. */
const botStyle = (s: string) => (/^Bot \d$/.test(nameOf(s)) ? styleOf(G.value, s) : null);
/** One action done this turn, with a different one still allowed. */
const second = computed(() => myTurn.value && secondAction(G.value, props.playerID));
const ACTION_DONE: Record<string, string> = { build: 'built', layPaths: 'laid paths', advertise: 'advertised', unlockRow: 'cleared a row', demolish: 'demolished', seasonJob: 'done a job', headliner: 'booked a Headliner', restoreOldRide: 'restored your old ride', tearDownOldRide: 'torn down your old ride' };
const used = (action: string) => second.value && G.value.acted!.action === action;
const waitingFor = computed(() => acting.value.map(nameOf).join(', '));

/** Nobody has a park to show until the maps are chosen. */
const choosingMaps = computed(() => G.value.stage === 'setup' && !!mapPicker(G.value));
const parkOf = (seat: string) => PARKS[seats.value[seat]?.color ?? PLAYER_COLORS[Number(seat)]];
const colorOf = (seat: string) => parkOf(seat).hex;

const status = computed(() => {
	if (!isConnected.value) return reconnecting.value ? 'Rejoining the game…' : 'Connecting to the game server…';
	if (!loaded.value) return 'Loading the game…';
	if (outdated.value) return 'This match used earlier rules.';
	switch (G.value.stage) {
		case 'over':
			return 'The game is over.';
		case 'setup':
			if (choosingMaps.value) return myMove.value ? 'Choose your park map.' : `Waiting for ${waitingFor.value} to choose a map.`;
			return myMove.value ? 'Choose your secret vision.' : `Waiting for ${waitingFor.value} to choose a vision.`;
		case 'morning':
			return myMove.value ? 'Grand Opening: seat your guests.' : `Grand Opening: waiting for ${waitingFor.value}.`;
		case 'wander':
			return myMove.value ? 'Grand Opening: choose where your waiting guest goes.' : `Grand Opening: waiting for ${waitingFor.value}.`;
		case 'opening':
			return myMove.value ? 'Grand Opening: bid on the shows.' : `Grand Opening: waiting for ${waitingFor.value}.`;
		case 'auction':
			if (!myMove.value) return `Auction: waiting for ${waitingFor.value}.`;
			return G.value.auction?.lot == null ? 'Auction: choose the next ride.' : 'Auction: make your bid.';
		default:
			if (!myMove.value) return `${waitingFor.value}'s turn.`;
			if (overLimit(me.value)) return 'Your line is too long.';
			if (second.value) return 'Your turn: 1 more action?';
			return me.value.carry ? 'Your turn: finish your ride.' : 'Your turn.';
	}
});

/** The longer version, for the bar across the top of a wide screen. */
const prompt = computed(() => {
	if (!myTurn.value) return status.value;
	if (second.value) return `You've ${ACTION_DONE[G.value.acted!.action]}. Do 1 more action of a different kind, or end your turn.`;
	return 'Your turn: do 1 or 2 different actions.';
});

// ---------------------------------------------------------------------------
// Placing pieces
// ---------------------------------------------------------------------------

type Mode = { kind: 'ride'; ride: string; held: boolean } | { kind: 'piece'; piece: string } | { kind: 'path' } | { kind: 'demolish' };
const mode = ref<Mode | null>(null);
/** Outline of the ride or path piece being placed. */
const shape = computed(() => (mode.value?.kind === 'ride' ? RIDES[mode.value.ride].shape : mode.value?.kind === 'piece' ? pathPiece(mode.value.piece)!.shape : null));
const rotation = ref(0);
const flipped = ref(false);
/** Weeks of Overtime for the build being placed, or the unfinished ride. */
const overtime = ref(0);
/** Square under the pointer, and the one clicked (which pins the piece until confirmed). */
const hovered = ref<Cell | null>(null);
const pinned = ref<Cell | null>(null);
const pathCells = ref<Cell[]>([]);

/** Below the desktop width, one tab shows at a time. */
const TABS = { park: 'Park', build: 'Build', rivals: 'Rivals', info: 'Info' } as const;
type Tab = keyof typeof TABS;
const tab = ref<Tab>('park');
const on = (...tabs: Tab[]) => (tabs.includes(tab.value) ? '' : 'max-lg:hidden');
const onPhone = () => window.matchMedia('(width < 64rem)').matches;
function openTab(next: Tab) {
	tab.value = next;
	window.scrollTo(0, 0);
}
// Each new step has its own panel at the top of the park tab.
watch([() => G.value?.stage, () => G.value?.auction?.lot, () => !!me.value?.carry || (loaded.value && myMove.value && overLimit(me.value))], () => onPhone() && openTab('park'), { flush: 'post' });

function start(next: Mode) {
	// The placement bar and the park are at the top of the park tab.
	if (onPhone()) openTab('park');
	else window.scrollTo({ top: 0, behavior: 'smooth' });
	mode.value = next;
	rotation.value = 0;
	flipped.value = false;
	overtime.value = 0;
	hovered.value = pinned.value = null;
	pathCells.value = [];
}
const cancel = () => (mode.value = null);

/** What the next preview day would pay with today's park and line. */
const preview = computed(() => previewDay(me.value).total);
const hasScenery = (name: string) => me.value.rides.some((r) => r.ride === name);
const myVision = computed(() => VISIONS.find((v) => v.name === me.value.vision));
const carried = computed(() => me.value.rides.find((o) => o.uid === me.value.carry?.uid));
watch(() => me.value?.carry?.uid, () => (overtime.value = 0));
// A finished move, or losing the turn, ends whatever was being placed.
watch([myTurn, () => me.value?.week, () => me.value?.paths.length], cancel);

const placement = computed<Placement | null>(() => {
	const at = pinned.value ?? hovered.value;
	if (!shape.value || !at) return null;
	const cells = shapeCells(shape.value, rotation.value, flipped.value);
	const h = Math.max(...cells.map(([r]) => r)) + 1;
	const w = Math.max(...cells.map(([, c]) => c)) + 1;
	// Keep the whole piece on the grid.
	return { row: Math.min(at[0], CONFIG.gridRows - h), col: Math.min(at[1], CONFIG.gridCols - w), rotation: rotation.value, flipped: flipped.value };
});

const pending = computed<{ name: string; args: unknown[]; cells: Cell[] } | null>(() => {
	if (mode.value?.kind === 'path') return { name: 'layPaths', args: [pathCells.value], cells: pathCells.value };
	if (mode.value?.kind === 'piece' && placement.value) return { name: 'layPiece', args: [mode.value.piece, placement.value], cells: pieceCells(mode.value.piece, placement.value) };
	if (mode.value?.kind === 'demolish') return { name: 'demolish', args: [pathCells.value], cells: pathCells.value };
	if (mode.value?.kind === 'ride' && placement.value) {
		return { name: mode.value.held ? 'install' : 'build', args: [mode.value.ride, placement.value, overtime.value], cells: placedCells(mode.value.ride, placement.value) };
	}
	return null;
});
const verdict = computed(() => (pending.value ? checkMove(G.value, props.playerID, pending.value.name, pending.value.args) : 'Choose where it goes'));
/** Overtime this build could use where it stands now. */
const overtimeLimit = computed(() => (mode.value?.kind === 'ride' ? (pending.value ? maxOvertime(me.value, mode.value.ride, pending.value.cells) : RIDES[mode.value.ride].weeks - 1) : 0));
watch(overtimeLimit, (max) => (overtime.value = Math.min(overtime.value, Math.max(0, max))));
const canConfirm = computed(() => verdict.value === true && (!shape.value || !!pinned.value));

function signed(n: number, unit: (n: string) => string) {
	return n ? unit(`${n > 0 ? '+' : '−'}${Math.abs(n)}`) : null;
}
/** What confirming would do, in words. */
const outcome = computed(() => {
	if (verdict.value !== true || !pending.value || !mode.value) return null;
	const ride = mode.value.kind === 'ride' ? mode.value.ride : undefined;
	const after = previewPark(me.value, { ride, cells: pending.value.cells, demolish: mode.value.kind === 'demolish' });
	const gains = [signed(after.rating - me.value.rating, (n) => `${n} rating`), signed(previewDay(after).total - preview.value, (n) => `$${n.replace(/^[+−]/, '')} ${n.startsWith('+') ? 'more' : 'less'} on a preview day`)].filter(Boolean).join(', ');
	if (mode.value.kind === 'demolish') return `No refund. ${gains ? `Changes: ${gains}.` : 'No change to rating or preview days.'}`;
	if (!ride) {
		const special = [after.linked && !me.value.linked && 'Joins both gates', mode.value.kind !== 'demolish' && ferryRuns(after) && !ferryRuns(me.value) && 'Starts the ferry'].find((x) => x);
		return special ? `${special}${gains ? `: ${gains}` : ''}.` : gains ? `Opens rides: ${gains}.` : mode.value.kind === 'piece' ? 'It fits here.' : null;
	}
	const cells = pending.value.cells;
	const circles = newCircles(me.value, cells).flatMap((c) => [c.cash && `$${c.cash}`, c.guests && `${c.guests} guest${c.guests > 1 ? 's' : ''}`, c.rating && `${c.rating} rating`, c.skip && `${c.skip} week off`]).filter(Boolean);
	const weeks = buildWeeks(me.value, ride, cells) - overtime.value;
	const over = me.value.week + weeks - quarterLine(G.value);
	const when = over <= 0 ? ` Takes ${weeks} wk.` : isWinter(G.value) ? ' It would not finish before the Grand Opening, so it would stay shut.' : ` It would need ${over} more wk next season.`;
	return (replacing.value ? `Replaces ${replacing.value.ride}. ` : '') + (after.rides[after.rides.length - 1].open ? `Open: ${gains || 'no change'}.` : 'Closed until a path connects it to the gate.') + (circles.length ? ` Bonus: ${circles.join(', ')}.` : '') + when;
});

/** The ride this placement would replace. */
const replacing = computed(() => (verdict.value === true && mode.value?.kind === 'ride' && pending.value ? overlappedRides(me.value, mode.value.ride, pending.value.cells)[0] : undefined));

/** Things this placement would block, shown before it's confirmed. */
const warnings = computed(() => (verdict.value === true && mode.value?.kind === 'ride' && pending.value ? blockWarnings(me.value, { ride: mode.value.ride, cells: pending.value.cells }) : []));

function pick(r: number, c: number) {
	if (!mode.value) return;
	if (shape.value && props.target) {
		// Anywhere on the marked squares will do.
		const rows = props.target.map((x) => x[0]);
		const cols = props.target.map((x) => x[1]);
		const [top, left] = [Math.min(...rows), Math.min(...cols)];
		if (r >= top && r <= Math.max(...rows) && c >= left && c <= Math.max(...cols)) pinned.value = [top, left];
	} else if (shape.value) pinned.value = [r, c];
	else if (mode.value) {
		const demolishing = mode.value.kind === 'demolish';
		const rideAt = (cell: Cell) => [...me.value.rides, ...me.value.pathPieces].find((o) => o.cells.some((x) => cellKey(...x) === cellKey(...cell)));
		if (demolishing) {
			// A stall or path piece is picked whole, and replaces whatever was picked before.
			const hit = rideAt([r, c]);
			const chosen = pathCells.value[0] && rideAt(pathCells.value[0]);
			if (hit) {
				if (checkMove(G.value, props.playerID, 'demolish', [hit.cells]) === true) pathCells.value = hit === chosen ? [] : hit.cells.map(([a, b]): Cell => [a, b]);
				return;
			}
			if (chosen) pathCells.value = [];
		}
		const i = pathCells.value.findIndex(([pr, pc]) => pr === r && pc === c);
		if (i >= 0) pathCells.value.splice(i, 1);
		else if (pathCells.value.length < (demolishing ? CONFIG.demolishLoose : CONFIG.loosePerAction) && checkMove(G.value, props.playerID, demolishing ? 'demolish' : 'layPaths', [[...pathCells.value, [r, c]]]) === true) pathCells.value.push([r, c]);
	}
}
function confirm() {
	if (!canConfirm.value || !pending.value) return;
	move(pending.value.name, ...pending.value.args);
}
function onKey(e: KeyboardEvent) {
	if (!mode.value || viewing.value != null || (e.target as HTMLElement).tagName === 'INPUT') return;
	if (e.key === 'Escape') cancel();
	else if (shape.value && e.key.toLowerCase() === 'r') rotation.value = (rotation.value + 1) % 4;
	else if (shape.value && e.key.toLowerCase() === 'f') flipped.value = !flipped.value;
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

const resultsDismissed = ref(0);
const showLastAuction = computed(() => G.value.stage !== 'auction' && G.value.auctionResults.length > 0 && resultsDismissed.value !== G.value.quarter);
const resultsClosed = ref(false);

/** The gates swing open once per match on this device, not again after a reload. */
const gatesKey = `amusement-park:gates:${props.matchID}:${props.playerID}`;
const gatesSeen = ref(!props.local && !!localStorage.getItem(gatesKey));
const showGates = computed(() => !gatesSeen.value && gatesOpen(G.value) && G.value.stage !== 'over');
function closeGates() {
	gatesSeen.value = true;
	if (!props.local) localStorage.setItem(gatesKey, '1');
}
// The tutorial can go back to before the gates opened.
watch(() => !!props.local && !gatesOpen(G.value), (shut) => shut && (gatesSeen.value = false));

/** The rival whose park is open for a look. */
const viewing = ref<string | null>(null);

function downloadLog() {
	const data = { game: gameDef.id, match: props.matchID, players: Object.fromEntries(Object.keys(G.value.players).map((s) => [s, nameOf(s)])), events: G.value.record };
	const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
	const a = document.createElement('a');
	a.href = url;
	a.download = `turnstile-${props.matchID}.json`;
	a.click();
	URL.revokeObjectURL(url);
}

defineExpose({ mode, rotation, pinned, cancel });

onMounted(() => {
	const session = loadSession(gameDef.id, props.matchID);
	connect(gameDef.id, props.matchID, props.playerID, session?.playerID === props.playerID ? session.credentials : undefined);
	window.addEventListener('keydown', onKey);
});
onUnmounted(() => {
	disconnect();
	window.removeEventListener('keydown', onKey);
});
</script>

<template>
	<div class="min-h-screen bg-slate-950 text-slate-100">
		<header class="z-30 flex flex-wrap items-center gap-3 border-b border-slate-800 bg-slate-950 px-4 py-2 max-lg:px-3 lg:sticky lg:top-0 lg:h-14 lg:flex-nowrap">
			<h1 class="text-lg font-bold" :class="loaded && 'max-lg:hidden'">{{ gameDef.displayName }}</h1>
			<span v-if="loaded" class="text-sm whitespace-nowrap text-slate-400 max-lg:flex-1">{{ ['play', 'auction'].includes(G.stage) ? `${season(G)}, season ${G.quarter} of ${SEASONS.length}` : G.stage === 'setup' ? 'Setup' : 'Grand Opening' }}</span>
			<div class="flex min-h-10 flex-1 items-center justify-center gap-3 rounded-lg border px-3" :class="[loaded && !outdated && 'max-lg:hidden', myMove ? 'border-emerald-500 bg-emerald-950 font-semibold text-emerald-200' : 'border-slate-700 bg-slate-900 text-slate-300']">
				<p role="status">{{ prompt }}</p>
				<button v-if="second" type="button" class="btn shrink-0" data-guide="end-turn" @click="move('pass')">End turn</button>
			</div>
			<button v-if="!local && supported && permission !== 'granted' && loaded" type="button" class="btn-quiet" @click="requestPermission">Notify me<span class="max-lg:hidden"> on my turn</span></button>
			<router-link to="/" class="text-sm text-slate-400 hover:text-slate-200" data-leave>Lobby</router-link>
		</header>

		<div v-if="!loaded" class="flex min-h-[60vh] items-center justify-center text-slate-400">{{ status }}</div>

		<div v-else-if="outdated" class="mx-auto max-w-md space-y-3 p-8 text-center">
			<p>This match was started before the rules changed, so it can't be continued. Start a new one from the lobby.</p>
			<router-link to="/" class="btn inline-block">Back to the lobby</router-link>
		</div>

		<main v-else class="p-4 max-lg:p-2 max-lg:pb-28">
			<GateOpening data-guide="gates" v-if="showGates" :G="G" :me="playerID" :name-of="nameOf" :park-of="parkOf" @done="closeGates" />
			<RivalPark v-if="viewing != null" v-model="viewing" :G="G" :me="playerID" :name-of="nameOf" :park-of="parkOf" :style-for="botStyle" />
			<div class="flex flex-col gap-4 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)_21rem] lg:grid-rows-[auto_auto_1fr] lg:items-start xl:grid-cols-[17rem_minmax(0,1fr)_24rem]" :class="G.stage === 'play' && 'min-[106rem]:grid-cols-[18rem_minmax(0,1fr)_25rem_21rem]'">
			<!-- Always in view on a wide screen. On a phone these belong to the tabs. -->
			<aside class="max-lg:contents lg:sticky lg:top-[4.5rem] lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:max-h-[calc(100vh-5.5rem)] lg:space-y-3 lg:overflow-y-auto" aria-label="At a glance">
				<section class="rounded-lg border border-slate-800 bg-slate-900/60 p-3 max-lg:hidden" data-guide="glance">
					<h2 class="mb-2 flex items-center gap-2 text-lg leading-none font-bold" :style="{ color: colorOf(playerID) }"><Mascot :animal="parkOf(playerID).mascot" :token="colorOf(playerID)" class="size-9 shrink-0" />{{ parkOf(playerID).name }}</h2>
					<dl class="grid grid-cols-3 gap-2 text-center">
						<div class="rounded-lg bg-slate-800 py-1.5"><dt class="text-xs text-slate-400">Cash</dt><dd class="text-xl font-bold text-emerald-300 tabular-nums">{{ choosingMaps ? '–' : `$${me.cash}` }}</dd></div>
						<div class="rounded-lg bg-slate-800 py-1.5"><dt class="text-xs text-slate-400">Rating</dt><dd class="text-xl font-bold text-amber-300 tabular-nums">{{ me.rating }}</dd></div>
						<div class="rounded-lg bg-slate-800 py-1.5"><dt class="text-xs text-slate-400">Seats</dt><dd class="text-xl font-bold tabular-nums">{{ openSeats(me) }}</dd></div>
					</dl>
					<p v-if="['play', 'auction'].includes(G.stage) && !isWinter(G)" class="mt-2 flex justify-between text-sm text-slate-300" data-guide="preview">Next preview day <strong class="text-emerald-300">${{ preview }}</strong></p>
					<div v-if="G.stage !== 'over'" class="mt-2 text-sm text-slate-300">
						<p class="flex justify-between">Guests in line <strong>{{ countGuests(me.line) }}/{{ CONFIG.lineLimit }}</strong></p>
						<GuestDots class="mt-1" :guests="listGuests(me.line)" />
					</div>
					<p v-if="myVision" class="mt-2 border-t border-slate-800 pt-2 text-sm leading-snug"><strong class="text-fuchsia-200">{{ myVision.name }}</strong> <VisionValue class="text-xs" :vision="myVision" /><span class="block text-xs text-slate-300">{{ myVision.text }}</span></p>
				</section>
				<Scoreboard :class="on('rivals')" :G="G" :me="playerID" :name-of="nameOf" :park-of="parkOf" :acting="acting" :can-look="!choosingMaps" @look="viewing = $event" />
				<ShowsPanel :class="on('info')" :G="G" :name-of="nameOf" :park-of="parkOf" />
			</aside>

			<Tracks data-guide="calendar" class="lg:col-start-2 lg:col-end-4 lg:row-start-1" :class="[on('rivals'), G.stage === 'play' && 'min-[106rem]:col-end-5']" :G="G" :name-of="nameOf" :park-of="parkOf" :acting="acting" />

			<!-- During an auction on a wide screen, the park sits beside the bidding and stays in view. -->
			<div class="max-lg:contents lg:col-start-2 lg:row-start-2 lg:min-w-0 lg:space-y-4" :class="G.stage === 'auction' && 'min-[106rem]:grid min-[106rem]:grid-cols-2 min-[106rem]:items-start min-[106rem]:gap-4 min-[106rem]:space-y-0'">

			<VisionPanel data-guide="vision" :class="on('park')" v-if="G.stage === 'setup'" :G="G" :me="playerID" :name-of="nameOf" @act="move" />
			<ReturnPanel :class="on('park')" v-if="G.stage === 'play' && myMove && overLimit(me)" :key="G.counter" :G="G" :me="playerID" @act="move" />
			<section v-else-if="G.stage === 'play' && myMove && me.carry" :class="on('park')" class="space-y-3 rounded-lg border border-amber-600/60 bg-slate-900 p-4">
				<h2 class="text-lg font-bold text-amber-200">Finish your {{ carried?.ride }}</h2>
				<p class="text-sm text-slate-300">It has {{ me.carry.weeks }} wk left. Finishing it is your whole first turn this season.</p>
				<div class="flex flex-wrap items-center gap-2">
					<template v-if="me.carry.weeks > 1">
						<span class="text-sm">Overtime, ${{ CONFIG.overtimeCost }} a week</span>
						<button type="button" class="btn-quiet" aria-label="Less Overtime" :disabled="!overtime" @click="overtime--">−</button>
						<span class="w-6 text-center font-bold tabular-nums">{{ overtime }}</span>
						<button type="button" class="btn-quiet" aria-label="More Overtime" :disabled="checkMove(G, playerID, 'finishBuild', [overtime + 1]) !== true" @click="overtime++">+</button>
					</template>
					<button type="button" class="btn" @click="move('finishBuild', overtime)">Finish in {{ me.carry.weeks - overtime }} wk{{ overtime ? ` for $${overtime * CONFIG.overtimeCost}` : '' }}</button>
				</div>
			</section>
			<MorningPanel data-guide="morning" :class="on('park')" v-if="G.stage === 'morning'" :G="G" :me="playerID" :name-of="nameOf" @act="move" />
			<section v-if="G.stage === 'wander' && myMove" :class="on('park')" class="space-y-3 rounded-lg border border-amber-600/60 bg-slate-900 p-4">
				<h2 class="text-lg font-bold text-amber-200">Afternoon: a guest is leaving</h2>
				<p class="text-sm text-slate-300">You have {{ countGuests(me.line) }} waiting. Which rival gets the next one, and {{ CONFIG.wandererRating }} rating?</p>
				<div class="flex flex-wrap gap-2"><button v-for="o in opponents.filter((x) => checkMove(G, playerID, 'sendGuest', [x.id]) === true)" :key="o.id" type="button" class="btn" @click="move('sendGuest', o.id)">{{ nameOf(o.id) }} ({{ o.rating }} rating)</button></div>
			</section>
			<section v-if="['morning', 'wander', 'opening'].includes(G.stage)" data-guide="day" :class="on('park')" class="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
				<h2 class="mb-1 text-sm font-semibold text-slate-300">The day so far</h2>
				<OpeningScores :G="G" :order="Object.keys(G.players)" :name-of="nameOf" :color-of="colorOf" />
			</section>
			<AuctionPanel data-guide="auction-now" :class="on('park')" v-if="G.stage === 'auction' && G.auction" :G="G" :me="playerID" :name-of="nameOf" @act="move" />
			<OpeningPanel data-guide="shows" :class="on('park')" v-if="G.stage === 'opening'" :G="G" :me="playerID" :name-of="nameOf" @act="move" />

				<section data-guide="park" class="rounded-lg border border-slate-800 bg-slate-900/60 p-3 max-lg:flex max-lg:flex-col max-lg:p-2" :class="[on('park'), G.stage === 'auction' && 'min-[106rem]:sticky min-[106rem]:top-[4.5rem]']">
					<div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 lg:hidden">
						<h2 class="flex items-center gap-1.5 leading-none font-bold lg:hidden" :style="{ color: colorOf(playerID) }"><Mascot :animal="parkOf(playerID).mascot" :token="colorOf(playerID)" class="size-7" />{{ parkOf(playerID).name }}</h2>
						<span v-if="G.stage === 'play'" class="text-sm lg:hidden">Week <strong>{{ me.week }}</strong></span>
						<span v-if="!choosingMaps" class="text-sm lg:hidden">Cash <strong class="text-emerald-300">${{ me.cash }}</strong></span>
						<span class="text-sm lg:hidden">Rating <strong class="text-amber-300">{{ me.rating }}</strong></span>
						<span v-if="['play', 'auction'].includes(G.stage) && !isWinter(G)" class="text-sm lg:hidden">Next preview day <strong>${{ preview }}</strong></span>
						<span class="text-sm lg:hidden">Seats <strong>{{ openSeats(me) }}</strong></span>
					</div>

					<div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm lg:hidden" :class="mode && 'max-lg:hidden'">
						<span v-if="G.stage !== 'over'">Line {{ countGuests(me.line) }}/{{ CONFIG.lineLimit }} <GuestDots :guests="listGuests(me.line)" /></span>
						<span v-if="myVision" class="text-fuchsia-200">Vision: <strong>{{ myVision.name }}</strong> <VisionValue class="text-xs" :vision="myVision" /> <span class="text-xs text-slate-400">{{ myVision.text }}</span></span>
					</div>

					<!-- Below the park on phones, so it can grow without moving the park. -->
					<div v-if="mode" data-guide="placing" class="sticky top-[4.5rem] z-10 mb-2 flex min-h-12 max-lg:top-auto max-lg:bottom-24 max-lg:order-last max-lg:mt-2 max-lg:mb-0 flex-wrap items-center gap-2 rounded-lg bg-slate-800 p-2 shadow-lg">
						<template v-if="mode.kind === 'ride' || mode.kind === 'piece'">
							<strong class="text-sm">{{ mode.kind === 'ride' ? mode.ride : `${mode.piece} path` }}</strong>
							<button type="button" class="btn-quiet" data-guide="rotate" @click="rotation = (rotation + 1) % 4">Rotate<span class="max-lg:hidden"> (R)</span></button>
							<button type="button" class="btn-quiet" @click="flipped = !flipped">Flip<span class="max-lg:hidden"> (F)</span></button>
							<span v-if="overtimeLimit > 0" class="flex items-center gap-1 text-sm">
								Overtime
								<button type="button" class="btn-quiet" aria-label="Less Overtime" :disabled="!overtime" @click="overtime--">−</button>
								<span class="w-4 text-center font-bold tabular-nums">{{ overtime }}</span>
								<button type="button" class="btn-quiet" aria-label="More Overtime" :disabled="overtime >= overtimeLimit" @click="overtime++">+</button>
							</span>
						</template>
						<strong v-else-if="mode.kind === 'demolish'" class="text-sm">Demolish</strong>
						<strong v-else class="text-sm">Loose squares: {{ pathCells.length }} of {{ CONFIG.loosePerAction }}</strong>
						<button type="button" class="btn" data-guide="confirm" :disabled="!canConfirm" @click="confirm">{{ mode.kind === 'path' || mode.kind === 'piece' ? 'Lay paths' : mode.kind === 'demolish' ? 'Demolish' : (replacing ? `Replace ${replacing.ride}` : mode.held ? 'Place it' : 'Build') + (RIDES[mode.ride].cost + overtime ? ` for $${RIDES[mode.ride].cost + overtime * CONFIG.overtimeCost}` : '') }}</button>
						<button type="button" class="btn-quiet" @click="cancel">Cancel</button>
						<p class="w-full text-sm" :class="pending && verdict !== true && (shape || pathCells.length) ? 'text-red-300' : 'text-slate-300'" role="status">
							{{ outcome ?? (mode.kind === 'path' ? `Click 1 or ${CONFIG.loosePerAction} squares.` : mode.kind === 'demolish' ? `Click one stall, piece of scenery or path piece, or up to ${CONFIG.demolishLoose} loose squares.` : pending && verdict !== true ? verdict : 'Click a square to place it.') }}
						</p>
						<ul v-if="warnings.length" class="w-full text-sm text-amber-300" role="status">
							<li v-for="w in warnings" :key="w">⚠ {{ w }}</li>
						</ul>
					</div>

					<p v-if="G.stage !== 'setup' && mapOf(me).text" class="mb-2 text-xs text-slate-300" :class="mode && 'max-lg:hidden'"><strong class="text-sky-200">{{ me.map }}.</strong> {{ mapOf(me).text }}</p>
					<ParkGrid
						v-if="!choosingMaps"
						data-guide="grid"
						:target="target"
						class="mx-auto w-full max-w-[min(100%,max(24rem,calc((100vh-14rem)*0.95)))]"
						label="Your park"
						:player="me"
						:interactive="!!mode"
						:ghost="pending?.cells"
						:ghost-ok="verdict === true"
						:ghost-color="mode?.kind === 'ride' ? TYPE_HEX[RIDES[mode.ride].type] : mode?.kind === 'demolish' ? '#ef4444' : '#d6c39a'"
						@hover="(r, c) => (hovered = [r, c])"
						@pick="pick"
					/>
				</section>

			</div>

			<!-- Under the park, and under the actions too when they sit beside it. -->
			<NextAuction data-guide="auction" v-if="(G.stage === 'play' || G.stage === 'setup') && G.lots.length" class="lg:col-start-2 lg:row-start-3" :class="[on('info'), G.stage === 'play' && 'min-[106rem]:col-end-4']" :G="G" :wide="G.stage === 'play'" />

				<!-- Two columns when there's room: what you can do, then what's for sale and the news. -->
				<div class="max-lg:contents lg:col-start-3 lg:row-span-2 lg:row-start-2 lg:space-y-4" :class="G.stage === 'play' && 'min-[106rem]:contents min-[106rem]:space-y-0'">
				<div v-if="G.stage === 'play'" class="max-lg:contents lg:space-y-4 min-[106rem]:col-start-3 min-[106rem]:row-start-2">
					<section v-if="G.stage === 'play'" class="space-y-3 rounded-lg border bg-slate-900/60 p-3 max-lg:p-2" :class="[myTurn ? 'border-emerald-600/70' : 'border-slate-800', on(...(mode ? [] : (['park'] as const)), ...(me.held.length || isWinter(G) || second ? (['build'] as const) : []))]">
						<p v-if="second" class="rounded-lg border border-amber-500/70 bg-amber-950 p-2 text-sm lg:hidden" role="status">You've <strong>{{ ACTION_DONE[G.acted!.action] }}</strong>. Do 1 more action of a different kind, or end your turn.</p>
						<SeasonJobs :class="on('park')" v-if="!isWinter(G)" :G="G" :me="playerID" :my-turn="myTurn" @act="move" />
						<p v-if="isWinter(G)" :class="on('park', 'build')" class="rounded-lg border border-sky-700 p-2 text-sm"><strong class="text-sky-200">Big Debut.</strong> Rides you finish in winter give double rating. New rides can also replace old ones, just like rides you won.</p>
						<Headliners data-guide="headliners" :class="on('park')" v-if="isWinter(G)" :G="G" :me="playerID" :my-turn="myTurn" @act="move" />
						<div v-if="myTurn" class="grid grid-cols-3 gap-2" :class="on('park')">
							<div class="col-span-3 rounded-lg border border-slate-600 px-3 py-2 text-sm">
								<strong class="mr-2 lg:block">Lay paths</strong>
								<span class="text-xs text-slate-400">{{ CONFIG.pathWeeks }} wk<span class="max-lg:hidden">. Take 1 piece, or lay 1 or {{ CONFIG.loosePerAction }} loose squares</span></span>
								<div class="mt-1 grid grid-cols-4 gap-2">
									<button v-for="(x, i) in G.pathShop" :key="i" type="button" :data-guide="`piece-${x}`" class="flex min-h-16 flex-col items-center justify-between gap-1 rounded-lg border border-slate-600 p-2 text-xs hover:border-white disabled:opacity-40" :class="mode?.kind === 'piece' && mode.piece === x && 'ring-2 ring-amber-300'" :disabled="used('layPaths')" @click="start({ kind: 'piece', piece: x })"><RideShape :ride="x" :cell="11" />{{ x }}</button>
									<button type="button" class="flex min-h-16 flex-col items-center justify-end rounded-lg border border-slate-600 p-2 text-xs hover:border-white disabled:opacity-40" :class="mode?.kind === 'path' && 'ring-2 ring-amber-300'" :disabled="used('layPaths')" @click="start({ kind: 'path' })">Loose squares</button>
								</div>
							</div>
							<button type="button" class="btn-quiet text-left" :disabled="checkMove(G, playerID, 'unlockRow', []) !== true" @click="move('unlockRow')">
								<strong class="block">Clear a row</strong><span class="text-xs text-slate-400">{{ lockedRows(me) ? `${CONFIG.unlockRowWeeks} wk, $${CONFIG.unlockRowCost}, ${lockedRows(me)} left` : 'All cleared' }}</span>
							</button>
							<button type="button" class="btn-quiet col-span-2 text-left" :class="mode?.kind === 'demolish' && 'ring-2 ring-amber-300'" :disabled="used('demolish') || !me.paths.length && !me.rides.some((r) => !isRide(RIDES[r.ride].type))" @click="start({ kind: 'demolish' })">
								<strong class="block">Demolish</strong><span class="text-xs text-slate-400">{{ CONFIG.demolishWeeks }} wk<span class="max-lg:hidden">, 1 stall or scenery, 1 path piece or {{ CONFIG.demolishLoose }} loose squares</span></span>
							</button>
							<div v-if="wornRide(me)" class="col-span-3 rounded-lg border border-sky-700 px-3 py-2 text-sm">
								<strong class="block">{{ OLD_RIDE.worn }}</strong>
								<span class="text-xs text-slate-400">Choose one, once. Or leave it running as it is</span>
								<div class="mt-1 grid grid-cols-2 gap-2">
									<button type="button" class="btn-quiet text-left" :disabled="checkMove(G, playerID, 'restoreOldRide', []) !== true" @click="move('restoreOldRide')">
										<strong class="block">Restore it</strong><span class="text-xs text-slate-400">{{ OLD_RIDE.restoreWeeks }} wk, ${{ OLD_RIDE.restoreCost }}. {{ RIDES[OLD_RIDE.restored].seats }} seats, {{ RIDES[OLD_RIDE.restored].rating }} rating, and it counts as a used ride</span>
									</button>
									<button type="button" class="btn-quiet text-left" :disabled="checkMove(G, playerID, 'tearDownOldRide', []) !== true" @click="move('tearDownOldRide')">
										<strong class="block">Tear it down</strong><span class="text-xs text-slate-400">{{ OLD_RIDE.tearDownWeeks }} wk. Clears the land</span>
									</button>
								</div>
							</div>
							<div class="col-span-3 rounded-lg border border-slate-600 px-3 py-2 text-sm">
								<strong class="mr-2 lg:block">Advertise</strong>
								<span v-if="isWinter(G)" class="text-xs text-slate-400">Not in winter</span>
								<template v-else>
									<span class="text-xs text-slate-400">{{ CONFIG.advertiseWeeks }} wk<span class="max-lg:hidden">. Pick a guest from the town, and draw 1 from the bag</span></span>
									<div class="mt-1 flex w-fit flex-wrap gap-1" data-guide="advertise">
										<button v-for="(t, i) in G.town" :key="i" type="button" class="rounded-lg border border-slate-600 p-1 hover:border-white disabled:opacity-40" :aria-label="`Advertise for ${t}`" :disabled="checkMove(G, playerID, 'advertise', [t]) !== true" @click="move('advertise', t)"><GuestDots :guests="[t]" :size="26" /></button>
									</div>
								</template>
							</div>
							<button type="button" class="btn-quiet col-span-3 text-left" data-guide="rest" @click="move('rest')">
								<strong class="block">Rest until week {{ quarterLine(G) }}</strong><span class="text-xs text-slate-400">{{ isWinter(G) ? `Dress Rehearsal: gives ${rehearsalRating(me, quarterLine(G) - me.week)} rating` : `Earns $${(quarterLine(G) - me.week) * CONFIG.restCash}` }}</span>
							</button>
						</div>
						<div v-if="me.held.length" :class="on('park', 'build')">
							<h3 class="mb-1 text-xs font-semibold text-amber-200">Won rides to place</h3>
							<p class="mb-1 text-xs text-slate-400">On empty land, or over 1 of your rides to replace it.</p>
							<button v-for="(r, i) in me.held" :key="i" type="button" :data-guide="`held-${r}`" class="ride-row" :class="mode?.kind === 'ride' && mode.ride === r && 'ring-2 ring-amber-300'" :disabled="!myTurn || used('build')" @click="start({ kind: 'ride', ride: r, held: true })">
								<span class="flex w-14 shrink-0 justify-center"><RideShape :ride="r" :cell="6" /></span><RideStats :ride="r" />
							</button>
						</div>
					</section>

				</div>
				<div class="max-lg:contents lg:space-y-4" :class="G.stage === 'play' && 'min-[106rem]:col-start-4 min-[106rem]:row-span-2 min-[106rem]:row-start-2'">
					<section v-if="G.stage === 'play'" data-guide="ride-lot" class="rounded-lg border border-slate-800 bg-slate-900/60 p-3 max-lg:p-2" :class="on('build')">
						<h2 class="mb-1 text-sm font-semibold text-slate-300">Ride Lot</h2>
							<button
								v-for="r in [...NEW_RIDES.filter((x) => onSale(G!, x.name)), ...STALLS]"
								:key="r.name"
								:data-guide="`ride-${r.name}`"
								type="button"
								class="ride-row"
								:class="mode?.kind === 'ride' && mode.ride === r.name && 'ring-2 ring-amber-300'"
								:disabled="!myTurn || used('build') || G.supply[r.name] === 0 || r.cost > (me.cash ?? 0)"
								@click="start({ kind: 'ride', ride: r.name, held: false })"
							>
								<span class="flex w-14 shrink-0 justify-center"><RideShape :ride="r.name" :cell="6" /></span>
								<RideStats :ride="r.name" class="flex-1" />
								<span class="text-right"><strong class="block text-emerald-300">${{ r.cost }}</strong><span class="text-xs text-slate-400">{{ RIDES[r.name].type === 'Stall' ? 'No limit' : G.supply[r.name] ? `${G.supply[r.name]} left` : 'Sold out' }}</span></span>
							</button>
						<p v-if="G.quarter < LATE_SEASON" class="mt-2 text-xs text-slate-400">Arriving in {{ SEASONS[LATE_SEASON - 1].toLowerCase() }}: {{ NEW_RIDES.filter((r) => r.arrives).map((r) => r.name).join(', ') }} and your scenery.</p>
						<template v-else>
						<h2 class="mt-3 text-sm font-semibold text-slate-300">Your scenery</h2>
						<p class="mb-1 text-xs text-slate-400">Never needs a path. 1 of each for your park</p>
							<button
								v-for="s in SCENERY"
								:key="s.name"
								type="button"
								class="ride-row"
								:class="mode?.kind === 'ride' && mode.ride === s.name && 'ring-2 ring-amber-300'"
								:disabled="!myTurn || used('build') || hasScenery(s.name) || s.cost > (me.cash ?? 0)"
								@click="start({ kind: 'ride', ride: s.name, held: false })"
							>
								<span class="flex w-14 shrink-0 justify-center"><RideShape :ride="s.name" :cell="6" /></span>
								<RideStats :ride="s.name" class="flex-1" />
								<span class="text-right"><strong class="block text-emerald-300">${{ s.cost }}</strong><span v-if="hasScenery(s.name)" class="text-xs text-slate-400">Built</span></span>
							</button>
						</template>
					</section>

					<section v-if="G.stage === 'play' || G.stage === 'setup'" class="rounded-lg border border-slate-800 bg-slate-900/60 p-3" :class="on('info')">
						<h2 class="mb-1 text-sm font-semibold text-slate-300">Town</h2>
						<p class="flex flex-wrap items-center gap-2 text-sm"><GuestDots :guests="G.town" /><span class="text-xs text-slate-400">{{ G.bagLeft }} more in the bag</span></p>
					</section>

					<section v-if="showLastAuction && G.stage === 'play'" data-guide="results" :class="on('info')" class="space-y-2 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
						<div class="flex items-center justify-between">
							<h2 class="text-sm font-semibold text-slate-300">Last auction</h2>
							<button type="button" class="btn-quiet" @click="resultsDismissed = G.quarter">Hide</button>
						</div>
						<AuctionResults :results="G.auctionResults" :name-of="nameOf" :color-of="colorOf" />
					</section>

					<!-- Beside the auction, or under the park on a phone, so the park stays close to the bidding. -->
					<section v-if="G.stage === 'auction' && G.auctionResults.length" data-guide="results" :class="on('park')" class="space-y-2 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
						<h2 class="text-sm font-semibold text-slate-300">Results so far</h2>
						<AuctionResults :results="G.auctionResults" :name-of="nameOf" :color-of="colorOf" />
					</section>

					<ParkLog :class="on('info')" :lines="G.log" :name-of="nameOf" :color-of="colorOf" />
					<button v-if="G.stage === 'over'" type="button" class="btn" @click="downloadLog">Download playtest log</button>
				</div>
				</div>
			</div>

			<GameOverPanel v-if="G.stage === 'over' && !resultsClosed" :buttons="!local" :G="G" :me="playerID" :name-of="nameOf" :color-of="colorOf" @download="downloadLog" @close="resultsClosed = true" />
			<section v-else-if="G.stage === 'over'" class="mt-4 rounded-lg border border-slate-800 bg-slate-900/60 p-3"><h2 class="mb-1 text-sm font-semibold text-slate-300">Final scores</h2><OpeningScores :G="G" :order="ranking(G)" :name-of="nameOf" :color-of="colorOf" /></section>
		</main>

		<nav v-if="loaded && !outdated" class="fixed inset-x-0 bottom-0 z-20 border-t border-slate-700 bg-slate-950 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Game sections">
			<div class="flex items-center justify-center gap-3 px-3 pt-1.5">
				<p class="truncate text-center text-sm" :class="myMove ? 'font-semibold text-emerald-300' : 'text-slate-400'" role="status">{{ status }}</p>
				<button v-if="second" type="button" class="btn shrink-0" @click="move('pass')">End turn</button>
			</div>
			<div class="grid grid-cols-4">
				<button v-for="(name, id) in TABS" :key="id" type="button" class="flex min-h-12 items-center justify-center gap-1.5 border-t-2 text-sm" :class="tab === id ? 'border-amber-300 font-semibold text-amber-200' : 'border-transparent text-slate-300'" :aria-current="tab === id ? 'page' : undefined" @click="openTab(id)">
					{{ name }}<span v-if="id === 'park' && myMove && tab !== 'park'" class="size-2 rounded-full bg-emerald-400" aria-label="Waiting for you"></span>
				</button>
			</div>
		</nav>
	</div>
</template>

<style scoped>
.ride-row {
	display: flex;
	width: 100%;
	align-items: center;
	gap: 0.6rem;
	border-radius: 0.5rem;
	padding: 0.35rem 0.4rem;
	text-align: left;
	font-size: 0.875rem;
	cursor: pointer;
}
.ride-row:hover:not(:disabled) {
	background: #1e293b;
}
.ride-row:disabled {
	opacity: 0.45;
	cursor: not-allowed;
}
</style>
