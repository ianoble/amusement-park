<script setup lang="ts">
import { CONFIG } from '../data/gameConfig';
import { ref, computed, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { saveSession, loadSession, clearSession } from "@engine/client";
import { gameDef, PLAYER_COLORS, type PlayerColor } from "../logic/index";
import { SERVER_URL } from "../config";
import Mascot from "../components/Mascot.vue";
import ParkEntrance from "../components/ParkEntrance.vue";
import ParkPicker from "../components/ParkPicker.vue";
import { freeColors, parkColors } from "../components/parkColors";
import { PARKS } from "../components/theme";
import { useComputer } from "../composables/useComputer";
import { useFinalScores } from "../composables/useFinalScores";
import { useAuth, authHeaders, syncSessionToServer, deleteServerSession, fetchServerSessions } from "../composables/useAuth";

const parkFor = (p: MatchPlayer, seats = hostedPlayers.value) => PARKS[parkColors(seats)[p.id]];

const POLL_INTERVAL = 3000;
/** Games still short of players after this long leave the open list. Their invite links keep working. */
const OPEN_FOR = 24 * 60 * 60 * 1000;

const router = useRouter();
/** The tutorial needs a big screen and a mouse. */
const onComputer = useComputer();

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

const { playerName, isLoggedIn, loginError, loading: authLoading, register, login, logout, expire } = useAuth();
const authMode = ref<"login" | "register">("login");
const authName = ref("");
const authPin = ref("");

async function handleAuth() {
	const ok = authMode.value === "register"
		? await register(authName.value, authPin.value)
		: await login(authName.value, authPin.value);
	if (ok) {
		authName.value = "";
		authPin.value = "";
		await restoreServerSessions();
		await refreshData();
	}
}

function handleLogout() {
	logout();
	myGames.value = [];
	openGames.value = [];
}

function signInAgain() {
	authName.value = expire();
	authMode.value = "login";
	myGames.value = [];
	openGames.value = [];
}

async function restoreServerSessions() {
	const sessions = await fetchServerSessions();
	if (!sessions) return signInAgain();
	for (const s of sessions) {
		if (s.gameName !== gameDef.id) continue;
		const existing = loadSession(gameDef.id, s.matchID);
		if (!existing) {
			saveSession(gameDef.id, s.matchID, {
				playerID: s.playerSeatID,
				credentials: s.credentials,
				playerName: s.playerName,
			});
		}
	}
}

// ---------------------------------------------------------------------------
// Match types
// ---------------------------------------------------------------------------

interface MatchPlayer {
	id: number;
	name?: string;
	data?: { color?: string };
}

interface MatchInfo {
	matchID: string;
	players: MatchPlayer[];
	gameover?: { winners?: string[]; ranking?: string[] } | null;
	createdAt: number;
	updatedAt: number;
}

interface MyGameInfo extends MatchInfo {
	myPlayerID: string;
	myName: string;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

type ViewMode = "browse" | "hosting";
const viewMode = ref<ViewMode>("browse");

const myGames = ref<MyGameInfo[]>([]);
const openGames = ref<MatchInfo[]>([]);
const { scores, load: loadScores } = useFinalScores();
const loading = ref(true);
const errorMsg = ref("");

const showCreateForm = ref(false);
const numPlayers = ref(gameDef.minPlayers);
const creating = ref(false);
const selectedColor = ref<PlayerColor>(PLAYER_COLORS[0]);

function buildDefaultSetupData(): Record<string, unknown> {
	const data: Record<string, unknown> = {};
	for (const opt of gameDef.setupOptions ?? []) {
		data[opt.id] = opt.default;
	}
	return data;
}
const setupData = ref<Record<string, unknown>>(buildDefaultSetupData());

const hostedMatchID = ref<string | null>(null);
const hostedPlayers = ref<MatchPlayer[]>([]);
const linkCopied = ref(false);

const joinModalMatchID = ref<string | null>(null);
const joinModalColor = ref<PlayerColor>(PLAYER_COLORS[0]);
function openJoinModal(game: MatchInfo) {
	joinModalMatchID.value = game.matchID;
	joinModalColor.value = freeColors(game.players)[0] ?? PLAYER_COLORS[0];
}
function closeJoinModal() {
	joinModalMatchID.value = null;
}
const joinModalAvailableColors = computed(() => {
	if (!joinModalMatchID.value) return [];
	const game = openGames.value.find((g) => g.matchID === joinModalMatchID.value);
	return freeColors(game?.players ?? []);
});

let pollTimer: ReturnType<typeof setInterval> | null = null;

// ---------------------------------------------------------------------------
// API helpers
// ---------------------------------------------------------------------------

async function fetchMatchList(): Promise<MatchInfo[]> {
	const res = await fetch(`${SERVER_URL}/games/${gameDef.id}`);
	if (!res.ok) return [];
	const data = await res.json();
	return (data.matches ?? []) as MatchInfo[];
}

async function fetchMatch(matchID: string): Promise<MatchInfo | null> {
	const res = await fetch(`${SERVER_URL}/games/${gameDef.id}/${matchID}`);
	if (!res.ok) return null;
	const data = (await res.json()) as MatchInfo;
	data.matchID = matchID;
	return data;
}

function getStoredSessions(): { matchID: string; playerID: string; playerName: string }[] {
	const sessions: { matchID: string; playerID: string; playerName: string }[] = [];
	const prefix = `bgf:session:${gameDef.id}:`;
	for (let i = 0; i < localStorage.length; i++) {
		const key = localStorage.key(i);
		if (key?.startsWith(prefix)) {
			const matchID = key.slice(prefix.length);
			const session = loadSession(gameDef.id, matchID);
			if (session) {
				sessions.push({
					matchID,
					playerID: session.playerID,
					playerName: session.playerName,
				});
			}
		}
	}
	return sessions;
}

// ---------------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------------

async function refreshData() {
	try {
		const allMatches = await fetchMatchList();
		const sessions = getStoredSessions();

		const myMatchIDs = new Set(sessions.map((s) => s.matchID));

		const myGamesList: MyGameInfo[] = [];
		for (const session of sessions) {
			const match = allMatches.find((m) => m.matchID === session.matchID);
			if (match) {
				myGamesList.push({
					...match,
					myPlayerID: session.playerID,
					myName: session.playerName,
				});
			}
		}
		myGames.value = myGamesList.sort((a, b) => b.updatedAt - a.updatedAt);
		loadScores(myGames.value.filter((g) => g.gameover).map((g) => g.matchID));

		openGames.value = allMatches
			.filter((m) => {
				if (myMatchIDs.has(m.matchID)) return false;
				if (m.gameover || Date.now() - m.createdAt > OPEN_FOR) return false;
				return m.players.some((p) => !p.name);
			})
			.sort((a, b) => b.createdAt - a.createdAt);
	} catch {
		errorMsg.value = "Could not connect to game server";
	} finally {
		loading.value = false;
	}
}

// ---------------------------------------------------------------------------
// Game creation
// ---------------------------------------------------------------------------

async function createMatch() {
	creating.value = true;
	errorMsg.value = "";

	try {
		const name = playerName.value.trim() || "Player";

		const createRes = await fetch(`${SERVER_URL}/games/${gameDef.id}/create`, {
			method: "POST",
			headers: { "Content-Type": "application/json", ...authHeaders() },
			body: JSON.stringify({
				numPlayers: numPlayers.value,
				setupData: setupData.value,
			}),
		});
		if (createRes.status === 403) return signInAgain();
		if (!createRes.ok) {
			const body = await createRes.text();
			let msg = "Server rejected match creation";
			try {
				const err = body ? JSON.parse(body) : null;
				if (err?.error) msg = err.error;
				else if (err?.message) msg = err.message;
			} catch {
				if (body) msg = body;
			}
			throw new Error(msg);
		}
		const { matchID } = (await createRes.json()) as { matchID: string };

		const joinRes = await fetch(`${SERVER_URL}/games/${gameDef.id}/${matchID}/join`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				playerID: "0",
				playerName: name,
				data: { color: selectedColor.value },
			}),
		});
		if (!joinRes.ok) throw new Error("Failed to claim host seat");
		const { playerCredentials } = (await joinRes.json()) as { playerCredentials: string };

		saveSession(gameDef.id, matchID, {
			playerID: "0",
			credentials: playerCredentials,
			playerName: name,
			playerColor: selectedColor.value,
		});
		await syncSessionToServer(gameDef.id, matchID, "0", playerCredentials, name);

		hostedMatchID.value = matchID;
		showCreateForm.value = false;
		setupData.value = buildDefaultSetupData();
		viewMode.value = "hosting";
		startHostPolling(matchID);
	} catch (e: unknown) {
		errorMsg.value = e instanceof Error ? e.message : "Failed to create match";
	} finally {
		creating.value = false;
	}
}

// ---------------------------------------------------------------------------
// Join an open game
// ---------------------------------------------------------------------------

async function joinGame(matchID: string, color?: PlayerColor) {
	errorMsg.value = "";
	closeJoinModal();

	try {
		const name = playerName.value.trim() || "Player";
		const colorToUse = color ?? joinModalColor.value;

		const match = await fetchMatch(matchID);
		if (!match) throw new Error("Match not found");

		const openSeat = match.players.find((p) => !p.name);
		if (!openSeat) throw new Error("No open seats");
		const seatID = String(openSeat.id);

		const joinRes = await fetch(`${SERVER_URL}/games/${gameDef.id}/${matchID}/join`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				playerID: seatID,
				playerName: name,
				data: { color: colorToUse },
			}),
		});
		if (!joinRes.ok) throw new Error("Failed to claim seat");
		const { playerCredentials } = (await joinRes.json()) as { playerCredentials: string };

		saveSession(gameDef.id, matchID, {
			playerID: seatID,
			credentials: playerCredentials,
			playerName: name,
			playerColor: colorToUse,
		});
		await syncSessionToServer(gameDef.id, matchID, seatID, playerCredentials, name);

		router.push(`/game/${matchID}/${seatID}`);
	} catch (e: unknown) {
		errorMsg.value = e instanceof Error ? e.message : "Failed to join game";
	}
}

// ---------------------------------------------------------------------------
// Abandon a game (only when not all seats are filled)
// ---------------------------------------------------------------------------

async function abandonGame(matchID: string) {
	errorMsg.value = "";
	const session = loadSession(gameDef.id, matchID);
	if (!session) return;

	try {
		const res = await fetch(`${SERVER_URL}/games/${gameDef.id}/${matchID}/leave`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				playerID: session.playerID,
				credentials: session.credentials,
			}),
		});
		if (!res.ok) throw new Error("Server rejected leave request");

		const botCredsKey = `bgf:bots:${gameDef.id}:${matchID}`;
		const botCreds = JSON.parse(localStorage.getItem(botCredsKey) || "{}");
		const botPlayerIDs = Object.keys(botCreds);
		if (botPlayerIDs.length > 0) {
			for (const botPid of botPlayerIDs) {
				try {
					await fetch(`${SERVER_URL}/games/${gameDef.id}/${matchID}/leave`, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ playerID: botPid, credentials: botCreds[botPid] }),
					});
				} catch { /* best effort */ }
			}
			localStorage.removeItem(botCredsKey);
		}
	} catch {
		// Even if the server call fails, clean up locally
	}

	clearSession(gameDef.id, matchID);
	await deleteServerSession(gameDef.id, matchID);
	await refreshData();
}

async function abandonHostedGame() {
	if (!hostedMatchID.value) return;
	await abandonGame(hostedMatchID.value);
	backToBrowse();
}

// ---------------------------------------------------------------------------
// Hosting / waiting room
// ---------------------------------------------------------------------------

function startHostPolling(matchID: string) {
	stopPolling();
	pollHostedMatch(matchID);
	pollTimer = setInterval(() => pollHostedMatch(matchID), 2000);
}

async function pollHostedMatch(matchID: string) {
	const match = await fetchMatch(matchID);
	if (!match) return;
	hostedPlayers.value = match.players;
}

const allSeatsFilled = computed(() => hostedPlayers.value.length > 0 && hostedPlayers.value.every((p) => p.name));

const filledCount = computed(() => hostedPlayers.value.filter((p) => p.name).length);

const fillingBots = ref(false);

/** First lobby colour no seat has taken yet (bots get one so colours never clash). */
function nextFreeColor(players: MatchPlayer[], alsoTaken: string[]): PlayerColor | undefined {
	return freeColors(players).find((c) => !alsoTaken.includes(c));
}

function saveBotCredentials(mID: string, playerID: string, credentials: string) {
	const key = `bgf:bots:${gameDef.id}:${mID}`;
	const existing = JSON.parse(localStorage.getItem(key) || "{}");
	existing[playerID] = credentials;
	localStorage.setItem(key, JSON.stringify(existing));
}

async function fillWithBots() {
	if (!hostedMatchID.value) return;
	fillingBots.value = true;
	errorMsg.value = "";

	try {
		// Ask the server: right after creating a game, the seats aren't loaded here yet.
		const match = await fetchMatch(hostedMatchID.value);
		if (!match) throw new Error("Match not found");
		hostedPlayers.value = match.players;
		const emptySeats = hostedPlayers.value.filter((p) => !p.name);
		const usedColors: string[] = [];
		for (let i = 0; i < emptySeats.length; i++) {
			const seatID = String(emptySeats[i].id);
			const botName = `Bot ${emptySeats[i].id}`;
			const color = nextFreeColor(hostedPlayers.value, usedColors);
			if (color) usedColors.push(color);
			const res = await fetch(`${SERVER_URL}/games/${gameDef.id}/${hostedMatchID.value}/join`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ playerID: seatID, playerName: botName, data: { color } }),
			});
			if (!res.ok) throw new Error(`Failed to seat ${botName}`);
			const { playerCredentials } = (await res.json()) as { playerCredentials: string };
			saveBotCredentials(hostedMatchID.value, seatID, playerCredentials);
		}
		await pollHostedMatch(hostedMatchID.value);
	} catch (e: unknown) {
		errorMsg.value = e instanceof Error ? e.message : "Failed to fill bots";
	} finally {
		fillingBots.value = false;
	}
}

async function fillBotsForGame(matchID: string) {
	errorMsg.value = "";
	try {
		const match = await fetchMatch(matchID);
		if (!match) throw new Error("Match not found");

		const emptySeats = match.players.filter((p) => !p.name);
		const usedColors: string[] = [];
		for (const seat of emptySeats) {
			const seatID = String(seat.id);
			const color = nextFreeColor(match.players, usedColors);
			if (color) usedColors.push(color);
			const res = await fetch(`${SERVER_URL}/games/${gameDef.id}/${matchID}/join`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ playerID: seatID, playerName: `Bot ${seatID}`, data: { color } }),
			});
			if (!res.ok) throw new Error(`Failed to seat Bot ${seatID}`);
			const { playerCredentials } = (await res.json()) as { playerCredentials: string };
			saveBotCredentials(matchID, seatID, playerCredentials);
		}
		await refreshData();
	} catch (e: unknown) {
		errorMsg.value = e instanceof Error ? e.message : "Failed to add bots";
	}
}

function inviteLink(): string {
	if (!hostedMatchID.value) return "";
	return `${window.location.origin}/join/${hostedMatchID.value}`;
}

async function copyLink() {
	try {
		await navigator.clipboard.writeText(inviteLink());
		linkCopied.value = true;
		setTimeout(() => {
			linkCopied.value = false;
		}, 2000);
	} catch {
		errorMsg.value = "Clipboard access denied";
	}
}

function startGame() {
	if (!hostedMatchID.value) return;
	stopPolling();
	router.push(`/game/${hostedMatchID.value}/0`);
}

function backToBrowse() {
	stopPolling();
	viewMode.value = "browse";
	hostedMatchID.value = null;
	hostedPlayers.value = [];
	refreshData();
}

// ---------------------------------------------------------------------------
// Computed helpers
// ---------------------------------------------------------------------------

function seatSummary(players: MatchPlayer[]): string {
	const filled = players.filter((p) => p.name).length;
	return `${filled}/${players.length}`;
}

function matchStatus(match: MatchInfo): "waiting" | "playing" | "finished" {
	if (match.gameover) return "finished";
	if (match.players.every((p) => p.name)) return "playing";
	return "waiting";
}

/** Everyone in a finished game, winner first. */
function results(game: MatchInfo) {
	const { ranking = [], winners = [] } = game.gameover ?? {};
	return [...game.players]
		.sort((a, b) => ranking.indexOf(String(a.id)) - ranking.indexOf(String(b.id)))
		.map((p) => ({ p, won: winners.includes(String(p.id)), score: scores.value[game.matchID]?.[p.id] }));
}

// ---------------------------------------------------------------------------
// Polling & lifecycle
// ---------------------------------------------------------------------------

function stopPolling() {
	if (pollTimer) {
		clearInterval(pollTimer);
		pollTimer = null;
	}
}

function startBrowsePolling() {
	stopPolling();
	pollTimer = setInterval(refreshData, POLL_INTERVAL);
}

onMounted(async () => {
	if (isLoggedIn.value) {
		await restoreServerSessions();
	}
	await refreshData();
	startBrowsePolling();
});

onUnmounted(stopPolling);
</script>

<template>
	<div class="min-h-screen bg-slate-950 text-slate-100">
		<ParkEntrance :title="gameDef.displayName">
			<span v-if="isLoggedIn" class="text-sm text-slate-200 sm:mr-auto">Signed in as <strong class="text-white">{{ playerName }}</strong></span>
			<!-- Temporary, until the rules have a home of their own. -->
			<a href="https://claude.ai/artifact/X4udxwJEpGeySviH91qgtL" target="_blank" rel="noopener" class="btn-quiet bg-slate-950/60">Rules</a>
			<router-link v-if="onComputer" to="/learn" class="btn">Learn to play</router-link>
			<button v-if="isLoggedIn" type="button" class="btn-quiet bg-slate-950/60" @click="handleLogout">Sign Out</button>
		</ParkEntrance>

		<!-- Main content -->
		<main class="mx-auto max-w-5xl px-4 pt-4 pb-12 sm:px-6">
			<p class="mx-auto mb-6 max-w-2xl text-center text-balance text-slate-300">{{ gameDef.description }}</p>

			<!-- Auth gate -->
			<template v-if="!isLoggedIn">
				<div class="panel mx-auto max-w-sm space-y-5 p-6">
					<div class="text-center">
						<h2 class="text-xl font-bold text-amber-200">{{ authMode === 'login' ? 'Sign In' : 'Create Account' }}</h2>
						<p class="mt-1 text-sm text-slate-400">
							{{ authMode === 'login' ? 'Sign in to create and rejoin games from any device.' : 'Pick a name and a PIN to get started.' }}
						</p>
					</div>

					<div class="space-y-3">
						<div>
							<label class="block text-sm font-medium text-slate-400 mb-1">Name</label>
							<input
								v-model="authName"
								placeholder="Your display name"
								maxlength="24"
								class="field"
								@keyup.enter="handleAuth"
							/>
						</div>
						<div>
							<label class="block text-sm font-medium text-slate-400 mb-1">PIN</label>
							<input
								v-model="authPin"
								type="password"
								placeholder="4-8 characters"
								maxlength="8"
								class="field"
								@keyup.enter="handleAuth"
							/>
						</div>
					</div>

					<p v-if="loginError" class="text-sm text-red-400 text-center">{{ loginError }}</p>

					<button
						class="btn w-full py-3 text-base"
						:disabled="authLoading || !authName.trim() || authPin.length < 4"
						@click="handleAuth"
					>
						{{ authLoading ? 'Please wait...' : (authMode === 'login' ? 'Sign In' : 'Create Account') }}
					</button>

					<p class="text-center text-sm text-slate-400">
						<template v-if="authMode === 'login'">
							Don't have an account?
							<button class="text-link" @click="authMode = 'register'; loginError = ''">Create one</button>
						</template>
						<template v-else>
							Already have an account?
							<button class="text-link" @click="authMode = 'login'; loginError = ''">Sign in</button>
						</template>
					</p>
				</div>
			</template>

			<!-- Logged-in content -->
			<template v-else>
			<!-- Error banner -->
			<div
				v-if="errorMsg"
				class="mb-6 p-3 bg-red-900/30 border border-red-800 rounded-lg text-sm text-red-400 flex items-center justify-between"
			>
				<span>{{ errorMsg }}</span>
				<button class="text-red-400 hover:text-red-300 ml-4" @click="errorMsg = ''">Dismiss</button>
			</div>

			<!-- Loading -->
			<div v-if="loading" class="text-center py-16">
				<p class="text-slate-400">Connecting to server...</p>
			</div>

			<!-- BROWSE MODE -->
			<template v-else-if="viewMode === 'browse'">
				<!-- Create game button -->
				<div class="mb-8 flex justify-center">
					<button
						v-if="!showCreateForm"
						class="btn px-8 py-3 text-lg"
						@click="showCreateForm = true"
					>
						Create New Game
					</button>

					<!-- Create form (inline) -->
					<div v-else class="panel w-full max-w-md space-y-4 p-5">
						<h3 class="text-lg font-bold text-amber-200">New Game</h3>

						<div class="space-y-2">
							<label class="block text-sm text-slate-400">Number of Players</label>
							<div class="flex items-center gap-3">
								<button
									class="w-9 h-9 rounded-lg bg-slate-700 border border-slate-600 text-lg font-bold hover:bg-slate-600 transition-colors disabled:opacity-40"
									:disabled="numPlayers <= gameDef.minPlayers"
									@click="numPlayers--"
								>
									-
								</button>
								<span class="text-xl font-bold w-6 text-center">{{ numPlayers }}</span>
								<button
									class="w-9 h-9 rounded-lg bg-slate-700 border border-slate-600 text-lg font-bold hover:bg-slate-600 transition-colors disabled:opacity-40"
								:disabled="numPlayers >= gameDef.maxPlayers"
								@click="numPlayers++"
							>
								+
							</button>
							<span class="text-sm text-slate-400 ml-1">({{ gameDef.minPlayers }}&ndash;{{ CONFIG.bestUpTo }}, or {{ gameDef.maxPlayers }} to experiment)</span>
							</div>
							<p v-if="numPlayers > CONFIG.bestUpTo" class="text-sm text-amber-300">Experimental. With {{ numPlayers }} players the waits are longer, and it's harder to catch up.</p>
						</div>

						<!-- Setup options (driven by gameDef.setupOptions) -->
						<template v-if="gameDef.setupOptions?.length">
							<div v-for="opt in gameDef.setupOptions" :key="opt.id" class="space-y-1">
								<label v-if="opt.type === 'boolean'" class="flex items-center gap-3 cursor-pointer select-none">
									<button
										type="button"
										role="switch"
										:aria-checked="!!setupData[opt.id]"
										class="relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 focus:ring-offset-slate-900"
										:class="setupData[opt.id] ? 'bg-amber-500' : 'bg-slate-600'"
										@click="setupData[opt.id] = !setupData[opt.id]"
									>
										<span
											class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform"
											:class="setupData[opt.id] ? 'translate-x-5' : 'translate-x-0'"
										/>
									</button>
									<span class="text-sm font-medium">{{ opt.label }}</span>
								</label>
								<p v-if="opt.description" class="text-xs text-slate-400 ml-14">{{ opt.description }}</p>
							</div>
						</template>

						<!-- Your color (when creating) -->
						<div class="space-y-2">
							<p class="text-sm text-slate-400">Your park</p>
							<ParkPicker v-model="selectedColor" :parks="PLAYER_COLORS" />
						</div>

						<div class="flex gap-2">
							<button
								class="btn px-5 py-2.5"
								:disabled="creating"
								@click="createMatch"
							>
								{{ creating ? "Creating..." : "Create" }}
							</button>
							<button
								class="btn-quiet px-5 py-2.5"
								@click="showCreateForm = false"
							>
								Cancel
							</button>
						</div>
					</div>
				</div>

				<!-- Two-column layout -->
				<div class="grid md:grid-cols-2 gap-8">
					<!-- Your Games -->
					<section>
						<h2 class="mb-3 text-lg font-bold text-amber-200">Your Games</h2>

						<div v-if="myGames.length === 0" class="rounded-xl border border-dashed border-slate-700 p-6 text-center">
							<p class="text-sm text-slate-400">No active games yet. Create or join one!</p>
						</div>

						<div v-else class="space-y-3">
							<div v-for="game in myGames" :key="game.matchID" class="panel overflow-hidden">
								<div class="p-4">
									<div class="flex items-center gap-2 mb-1">
										<span
											class="inline-block w-2 h-2 rounded-full"
											:class="{
												'bg-yellow-400': matchStatus(game) === 'waiting',
												'bg-green-400': matchStatus(game) === 'playing',
												'bg-slate-500': matchStatus(game) === 'finished',
											}"
										/>
										<span class="text-sm font-medium capitalize">{{ matchStatus(game) }}</span>
										<span class="ml-auto text-xs text-slate-400">{{ seatSummary(game.players) }} players</span>
									</div>
									<ol v-if="game.gameover" class="mt-2 space-y-1 text-sm text-slate-300">
										<li v-for="{ p, won, score } in results(game)" :key="p.id" class="flex items-center gap-2" :class="won && 'font-semibold text-amber-200'">
											<Mascot :animal="parkFor(p, game.players).mascot" :token="parkFor(p, game.players).hex" class="size-7 shrink-0" />
											<span class="min-w-0 truncate">{{ p.name }}</span>
											<span v-if="won" class="rounded-full bg-amber-300 px-2 py-0.5 text-xs font-bold text-slate-900">Winner</span>
											<span class="ml-auto tabular-nums"><span class="sr-only">Final rating: </span>{{ score ?? '–' }}</span>
										</li>
									</ol>
									<ul v-else class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-300">
										<li v-for="p in game.players" :key="p.id" class="flex items-center gap-1.5">
											<template v-if="p.name"><Mascot :animal="parkFor(p, game.players).mascot" :token="parkFor(p, game.players).hex" class="size-7 shrink-0" />{{ p.name }}</template>
											<span v-else class="size-7 rounded-full border-2 border-dashed border-slate-600" role="img" aria-label="Empty seat" />
										</li>
									</ul>
								</div>
								<div class="stub flex divide-x divide-slate-700">
									<button
										class="flex-1 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-slate-800 transition-colors"
										@click="router.push(`/game/${game.matchID}/${game.myPlayerID}`)"
									>
										{{ game.gameover ? 'See results' : 'Resume' }}
									</button>
									<button
										v-if="matchStatus(game) === 'waiting' && game.myPlayerID === '0'"
										class="flex-1 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
										@click="fillBotsForGame(game.matchID)"
									>
										Add Bots
									</button>
									<button
										v-if="game.myPlayerID === '0'"
										class="flex-1 px-3 py-2 text-xs font-medium text-red-400/70 hover:bg-red-900/20 hover:text-red-400 transition-colors"
										@click="abandonGame(game.matchID)"
									>
										Abandon
									</button>
								</div>
							</div>
						</div>
					</section>

					<!-- Open Games -->
					<section>
						<h2 class="mb-3 text-lg font-bold text-amber-200">Open Games</h2>

						<div v-if="openGames.length === 0" class="rounded-xl border border-dashed border-slate-700 p-6 text-center">
							<p class="text-sm text-slate-400">No open games right now.</p>
						</div>

						<div v-else class="space-y-3">
							<div v-for="game in openGames" :key="game.matchID" class="panel p-4">
								<div class="flex items-center justify-between gap-3">
									<div>
										<p class="text-sm font-medium">{{ seatSummary(game.players) }} players</p>
										<ul class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-300">
											<li v-for="p in game.players" :key="p.id" class="flex items-center gap-1.5">
												<template v-if="p.name"><Mascot :animal="parkFor(p, game.players).mascot" :token="parkFor(p, game.players).hex" class="size-7 shrink-0" />{{ p.name }}</template>
												<span v-else class="size-7 rounded-full border-2 border-dashed border-slate-600" role="img" aria-label="Empty seat" />
											</li>
										</ul>
									</div>
								<button
									class="btn px-4 py-2"
									@click="openJoinModal(game)"
								>
									Join
								</button>
								</div>
							</div>
						</div>
					</section>
				</div>
			</template>

			<!-- HOSTING MODE (waiting room) -->
			<template v-else-if="viewMode === 'hosting'">
				<button class="mb-4 cursor-pointer text-sm text-slate-400 hover:text-slate-200" @click="backToBrowse">&larr; Back to lobby</button>

				<div class="max-w-md mx-auto space-y-6">
					<div class="panel p-5 space-y-4">
						<div class="flex items-center gap-2">
							<span class="inline-block w-2 h-2 rounded-full bg-green-400" />
							<h3 class="text-lg font-bold text-amber-200">Game Created</h3>
						</div>

						<div class="space-y-1">
							<label class="block text-xs text-slate-400">Invite Link</label>
							<div class="flex gap-2">
								<code class="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-amber-200 truncate">
									{{ inviteLink() }}
								</code>
								<button
									class="btn-quiet shrink-0"
									@click="copyLink"
								>
									{{ linkCopied ? "Copied!" : "Copy" }}
								</button>
							</div>
						</div>
					</div>

					<div class="panel p-5 space-y-3">
						<div class="flex items-center justify-between">
							<span class="text-sm font-medium text-slate-400">Players</span>
							<span class="text-sm text-slate-400">{{ filledCount }} / {{ hostedPlayers.length }}</span>
						</div>
						<ul class="space-y-2">
							<li v-for="p in hostedPlayers" :key="p.id" class="flex items-center gap-3 rounded-lg bg-slate-950 px-3 py-2">
								<Mascot v-if="p.name" :animal="parkFor(p).mascot" :token="parkFor(p).hex" class="size-7 shrink-0" />
								<span v-else class="size-7 shrink-0 rounded-full border-2 border-dashed border-slate-600" />
								<span class="text-sm" :class="p.name ? 'text-white' : 'text-slate-400'">
									{{ p.name || "Waiting..." }}
								</span>
								<span v-if="p.name" class="text-xs text-slate-400">{{ parkFor(p).name }}</span>
								<span v-if="p.id === 0" class="ml-auto text-xs text-slate-400">Host</span>
							</li>
						</ul>
					</div>

					<button
						class="btn w-full py-3 text-base"
						:disabled="!allSeatsFilled"
						@click="startGame"
					>
						{{ allSeatsFilled ? "Start Game" : `Waiting for players (${filledCount}/${hostedPlayers.length})...` }}
					</button>

					<div v-if="!allSeatsFilled" class="flex gap-2">
						<button
							class="btn-quiet flex-1 py-2.5"
							:disabled="fillingBots"
							@click="fillWithBots"
						>
							{{ fillingBots ? "Adding..." : "Fill with Bots" }}
						</button>
						<button
							class="btn-quiet flex-1 py-2.5 hover:border-red-800 hover:bg-red-900/40 hover:text-red-300"
							@click="abandonHostedGame"
						>
							Abandon Game
						</button>
					</div>
				</div>
			</template>
			</template>
		</main>

		<!-- Join game: pick color -->
		<Teleport to="body">
			<div
				v-if="joinModalMatchID"
				class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
				@click.self="closeJoinModal"
			>
				<div class="panel p-6 shadow-xl max-w-md w-full max-h-[90dvh] overflow-y-auto space-y-4">
					<h3 class="text-lg font-bold text-amber-200">Pick your park</h3>
					<ParkPicker v-model="joinModalColor" :parks="joinModalAvailableColors" />
					<div class="flex gap-2 pt-2">
						<button
							class="btn flex-1 py-2.5"
							@click="joinModalMatchID && joinGame(joinModalMatchID, joinModalColor)"
						>
							Join game
						</button>
						<button
							class="btn-quiet px-4 py-2.5"
							@click="closeJoinModal"
						>
							Cancel
						</button>
					</div>
				</div>
			</div>
		</Teleport>
	</div>
</template>

<style scoped>
/* The tear-off end of a ticket: a dashed line with a notch at each side. */
.stub {
	position: relative;
	border-top: 2px dashed var(--color-slate-700);
}
.stub::before,
.stub::after {
	content: '';
	position: absolute;
	z-index: 1;
	top: calc(-0.5rem - 1px);
	width: 1rem;
	height: 1rem;
	border: 1px solid var(--color-slate-700);
	border-radius: 50%;
	background: var(--color-slate-950);
	pointer-events: none;
}
.stub::before {
	left: -0.55rem;
}
.stub::after {
	right: -0.55rem;
}
</style>
