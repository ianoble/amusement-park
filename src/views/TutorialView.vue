<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import Mascot from '../components/Mascot.vue';
import { PARKS } from '../components/theme';
import { useComputer } from '../composables/useComputer';
import { CHAPTER_1, type Placing } from '../tutorial/chapter1';
import { createLocalGame, RIVAL, YOU, type LocalGame } from '../tutorial/localGame';
import type { ParkState } from '../logic/types';
import GameView from './GameView.vue';

/** Learn to play: the real game screen against a scripted rival, with a guide who lights up one thing at a time. */
const RIVAL_DELAY_MS = 1600;
const GAP = 14;

const onComputer = useComputer();
const game = createLocalGame();
const view = ref<(Placing & { cancel: () => void }) | null>(null);
const at = ref(0);
const step = computed(() => CHAPTER_1[at.value]);
const G = computed(() => game.state.value as ParkState);
/** How many moves had been made when each step began, for going back. */
const marks: number[] = [];

const local: LocalGame = {
	state: game.state,
	seats: game.seats,
	nameOf: game.nameOf,
	isConnected: ref(true),
	reconnecting: ref(false),
	connect() {},
	disconnect() {},
	move: (name, ...args) => {
		if (step.value.play?.[1] !== name || game.play(YOU, name, ...args) !== true) nudge();
	},
};

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

/** The rival has finished the moves this step shows. */
const watched = ref(false);
const logFrom = ref(0);
const news = computed(() => (step.value.rival ? G.value.log.slice(logFrom.value).filter((l) => l.seat === RIVAL) : []));
const title = computed(() => (step.value.rival && watched.value ? step.value.rival.title : step.value.title));
const text = computed(() => {
	const t = step.value.rival && watched.value ? step.value.rival.text : step.value.text;
	return typeof t === 'string' ? t : t(G.value);
});
const last = computed(() => at.value === CHAPTER_1.length - 1);
const canNext = computed(() => !step.value.act && (!step.value.rival || watched.value));

let timer: ReturnType<typeof setTimeout> | undefined;
function enter(i: number) {
	clearTimeout(timer);
	at.value = i;
	marks[i] = game.moves();
	watched.value = false;
	logFrom.value = G.value.log.length;
	scrolled = false;
	const moves = [...(step.value.rival?.moves ?? [])];
	const playNext = () => {
		const m = moves.shift();
		if (!m) {
			watched.value = true;
			return;
		}
		game.play(...m);
		timer = setTimeout(playNext, RIVAL_DELAY_MS);
	};
	if (moves.length) timer = setTimeout(playNext, RIVAL_DELAY_MS);
}
/** The last step that isn't halfway through placing something. */
const backTo = computed(() => {
	for (let i = at.value - 1; i >= 0; i--) if (!CHAPTER_1[i].mid) return i;
	return null;
});
function back(to: number) {
	clearTimeout(timer);
	view.value?.cancel();
	game.rewind(marks[to]);
	enter(to);
}
function restart() {
	game.rewind(0);
	game.play(RIVAL, 'keepVision', 'End to End');
	enter(0);
}

// ---------------------------------------------------------------------------
// The light and the bubble
// ---------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };
const spot = shallowRef<Box | null>(null);
const bubble = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);
const place = ref({ x: 0, y: 0 });
const shaking = ref(false);
function nudge() {
	shaking.value = false;
	requestAnimationFrame(() => (shaking.value = true));
	// A stray click takes the keyboard away from the Next button.
	focusNext();
}

/** The first match that's on the screen: phones have their own copies of some parts. */
function lit(): HTMLElement | null {
	if (!step.value.target) return null;
	return [...document.querySelectorAll<HTMLElement>(step.value.target)].find((el) => el.getBoundingClientRect().width > 0) ?? null;
}

/** Beside the lit-up part if it fits, then under or over it, or else in the corner. */
function bubbleSpot(s: Box | null, w: number, h: number) {
	const [W, H] = [document.documentElement.clientWidth, window.innerHeight];
	if (!s) return { x: (W - w) / 2, y: (H - h) / 2 };
	const keepX = (x: number) => Math.max(GAP, Math.min(x, W - w - GAP));
	const keepY = (y: number) => Math.max(GAP, Math.min(y, H - h - GAP));
	if (s.x + s.w + GAP + w + GAP <= W) return { x: s.x + s.w + GAP, y: keepY(s.y) };
	if (s.x - GAP - w >= GAP) return { x: s.x - GAP - w, y: keepY(s.y) };
	if (s.y + s.h + GAP + h + GAP <= H) return { x: keepX(s.x), y: s.y + s.h + GAP };
	if (s.y - GAP - h >= GAP) return { x: keepX(s.x), y: s.y - GAP - h };
	return { x: W - w - GAP, y: H - h - GAP };
}

let scrolled = false;
let frame = 0;
/** Follows the lit-up part as the page scrolls and changes, and notices when the step is done. */
function follow() {
	frame = requestAnimationFrame(follow);
	const ui = view.value;
	if (!ui) return;
	if (step.value.act && step.value.done?.(G.value, ui)) return enter(at.value + 1);
	const el = lit();
	if (el && !scrolled) {
		scrolled = true;
		el.scrollIntoView({ block: 'center', behavior: 'smooth' });
	}
	const r = el?.getBoundingClientRect();
	const next = r ? { x: r.x - 6, y: r.y - 6, w: r.width + 12, h: r.height + 12 } : null;
	if (JSON.stringify(next) !== JSON.stringify(spot.value)) spot.value = next;
	if (bubble.value) {
		const p = bubbleSpot(next, bubble.value.offsetWidth, bubble.value.offsetHeight);
		if (p.x !== place.value.x || p.y !== place.value.y) place.value = p;
	}
}

// Enter moves on from a step with nothing to do.
async function focusNext() {
	await nextTick();
	if (canNext.value) nextButton.value?.focus({ preventScroll: true });
}
watch([canNext, at], focusNext);

// ---------------------------------------------------------------------------
// Only the lit-up part can be clicked
// ---------------------------------------------------------------------------

function onClick(e: MouseEvent) {
	const el = e.target as Element;
	if (!onComputer.value || el.closest('[data-tutor], [data-leave]') || (step.value.act && (step.value.click ? el.closest(step.value.click) : lit()?.contains(el)))) return;
	e.preventDefault();
	e.stopPropagation();
	nudge();
}
function onKey(e: KeyboardEvent) {
	// The game's shortcuts: rotate, flip and cancel.
	const key = e.key.toLowerCase();
	if (['r', 'f', 'escape'].includes(key) && !(key === 'r' && step.value.rotate)) e.stopPropagation();
}

onMounted(() => {
	restart();
	document.addEventListener('click', onClick, true);
	document.addEventListener('keydown', onKey, true);
	follow();
	focusNext();
});
onUnmounted(() => {
	clearTimeout(timer);
	cancelAnimationFrame(frame);
	document.removeEventListener('click', onClick, true);
	document.removeEventListener('keydown', onKey, true);
	game.stop();
});
</script>

<template>
	<GameView ref="view" matchID="tutorial" :playerID="YOU" :local="local" :target="step.cells" />

	<template v-if="onComputer">
		<div class="pointer-events-none fixed z-40 rounded-xl" :class="spot ? 'ring-2 ring-amber-300' : 'inset-0 rounded-none bg-slate-950/75'" :style="spot ? { left: `${spot.x}px`, top: `${spot.y}px`, width: `${spot.w}px`, height: `${spot.h}px`, boxShadow: '0 0 0 200vmax rgb(2 6 23 / 0.75)' } : undefined" />
		<section
			ref="bubble"
			data-tutor
			class="fixed z-50 w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl border-2 border-slate-950 bg-[#fff3dc] p-4 text-slate-900 shadow-2xl"
			:class="shaking && 'shake'"
			:style="{ left: `${place.x}px`, top: `${place.y}px` }"
			aria-label="Tutorial"
			@animationend="shaking = false"
		>
			<div class="flex gap-3">
				<Mascot animal="bear" :token="PARKS.brown.hex" class="size-14 shrink-0" />
				<div role="status" class="min-w-0">
					<h2 class="leading-tight font-bold">{{ title }}</h2>
					<p class="mt-1 text-sm leading-snug">{{ text }}</p>
					<div v-if="news.length" class="mt-2 text-sm text-purple-900">
						<h3 class="font-semibold">Moonhop Park</h3>
						<ul class="list-disc space-y-0.5 pl-4">
							<li v-for="(l, i) in news" :key="i" class="first-letter:uppercase">{{ l.text }}</li>
						</ul>
					</div>
				</div>
			</div>
			<div class="mt-3 flex items-center gap-2">
				<span class="mr-auto text-xs text-slate-600">{{ at + 1 }} of {{ CHAPTER_1.length }}</span>
				<button v-if="backTo != null" type="button" class="cursor-pointer rounded-lg border border-slate-500 px-3 py-1.5 text-sm hover:bg-amber-100" @click="last ? restart() : back(backTo)">{{ last ? 'Start over' : 'Back' }}</button>
				<router-link v-if="last" to="/" class="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700">Back to the lobby</router-link>
				<button v-else-if="canNext" ref="nextButton" type="button" class="cursor-pointer rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700" @click="enter(at + 1)">{{ at ? 'Next' : "Let's go" }}</button>
				<span v-else class="text-sm font-semibold text-slate-700">{{ step.act ? 'Your move' : 'Watch…' }}</span>
			</div>
		</section>
	</template>
	<div v-else class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-center text-slate-100" data-tutor>
		<div class="max-w-sm space-y-4">
			<Mascot animal="bear" :token="PARKS.brown.hex" class="mx-auto size-20" />
			<h1 class="text-xl font-bold">The tutorial needs a computer</h1>
			<p class="text-slate-300">Open this page on a computer, in a wide window, to learn the game. You can still play on this screen.</p>
			<router-link to="/" class="btn inline-block">Back to the lobby</router-link>
		</div>
	</div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
	.shake {
		animation: shake 0.35s;
	}
}
@keyframes shake {
	25% {
		transform: translateX(-6px);
	}
	75% {
		transform: translateX(6px);
	}
}
</style>
