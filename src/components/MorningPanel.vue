<script setup lang="ts">
import { computed, ref } from 'vue';
import { CONFIG, GUEST_TYPES, HEADLINER, RIDES, VISIONS, type GuestType } from '../data/gameConfig';
import { actors, checkMove } from '../logic/game';
import { listGuests, mascotScore, meetsVision, morningScore, ridesWithSeats, seatsOn, suggestSeating, tally, type Seating } from '../logic/guests';
import type { ParkState } from '../logic/types';
import GuestDots from './GuestDots.vue';
import { TYPE_HEX } from './theme';

/** Opening morning: choose who rides what. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();

const p = computed(() => props.G.players[props.me]);
const players = computed(() => Object.keys(props.G.players).length);
const rides = computed(() => ridesWithSeats(p.value));
const seating = ref<Seating>({});
const color = ref<GuestType | null>(null);

const waiting = computed(() => {
	const used = tally(Object.values(seating.value).flat());
	return Object.fromEntries(GUEST_TYPES.map((t) => [t, p.value.line[t] - used[t]])) as Record<GuestType, number>;
});
const on = (uid: string) => seating.value[uid] ?? [];
/** The color picked, as long as anyone of it is left. */
const next = computed(() => (color.value && waiting.value[color.value] ? color.value : (GUEST_TYPES.find((t) => waiting.value[t]) ?? null)));

function add(uid: string) {
	if (next.value) seating.value = { ...seating.value, [uid]: [...on(uid), next.value] };
}
function remove(uid: string, i: number) {
	seating.value = { ...seating.value, [uid]: on(uid).filter((_, j) => j !== i) };
}
const totals = computed(() => {
	const all = rides.value.map((r) => morningScore(p.value, r, on(r.uid), players.value));
	return { rating: all.reduce((n, s) => n + s.rating, 0), cash: all.reduce((n, s) => n + s.cash, 0) };
});
const mascot = computed(() => mascotScore(p.value, seating.value));
const stallCash = computed(() => p.value.rides.filter((r) => RIDES[r.ride].type === 'Stall').reduce((n, r) => n + r.income, 0));
const festival = computed(() => (p.value.jobs.includes('food') ? Math.min(HEADLINER.foodMax, HEADLINER.food * p.value.rides.filter((r) => r.open && RIDES[r.ride].type === 'Stall').length) : 0));
const vision = computed(() => VISIONS.find((v) => v.name === p.value.vision));
const left = computed(() => listGuests(waiting.value));
const freeSeat = computed(() => rides.value.some((r) => on(r.uid).length < seatsOn(p.value, r)));
</script>

<template>
	<section class="space-y-3 rounded-lg border border-amber-500/60 bg-slate-900 p-4">
		<h2 class="text-lg font-bold text-amber-200">Morning: open the gates</h2>
		<template v-if="actors(G).includes(me)">
			<p class="text-sm text-slate-300">A guest on their own color scores 1 rating. On another color they pay ${{ CONFIG.wrongColorCash[players] }}. Filling a 2-seat ride scores 1 more, and a 3-seat ride 2 more. Pick a color, then click empty seats. Your mascot goes to its best square, and scores {{ CONFIG.mascotRating * (p.jobs.includes('band') ? HEADLINER.band : 1) }} for each ride beside it with a guest.</p>
			<div class="flex flex-wrap items-center gap-2">
				<button v-for="t in GUEST_TYPES" :key="t" type="button" class="flex items-center gap-2 rounded-lg border px-2 py-1 text-sm disabled:opacity-40" :class="next === t ? 'border-white bg-slate-800' : 'border-slate-700'" :disabled="!waiting[t]" :aria-pressed="next === t" @click="color = t">
					<GuestDots :guests="[t]" /> {{ t }} <strong>{{ waiting[t] }}</strong>
				</button>
				<button type="button" class="btn-quiet" @click="seating = suggestSeating(p, players)">Suggest seats</button>
				<button type="button" class="btn-quiet" @click="seating = {}">Clear</button>
			</div>
			<ul class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
				<li v-for="r in rides" :key="r.uid" class="rounded-lg border border-slate-700 bg-slate-950/40 p-2 text-sm">
					<div class="mb-1 flex items-baseline justify-between gap-2">
						<span><strong>{{ r.ride }}</strong> <span class="text-xs" :style="{ color: TYPE_HEX[RIDES[r.ride].type] }">{{ RIDES[r.ride].type }}</span></span>
						<span class="text-xs text-amber-300">+{{ morningScore(p, r, on(r.uid), players).rating }}<span v-if="morningScore(p, r, on(r.uid), players).cash" class="ml-1 text-emerald-300">${{ morningScore(p, r, on(r.uid), players).cash }}</span></span>
					</div>
					<div class="flex flex-wrap items-center gap-1">
						<button v-for="(t, i) in on(r.uid)" :key="i" type="button" :aria-label="`Take ${t} off ${r.ride}`" @click="remove(r.uid, i)"><GuestDots :guests="[t]" :size="28" /></button>
						<button v-for="i in seatsOn(p, r) - on(r.uid).length" :key="`s${i}`" type="button" :disabled="!next" :aria-label="`Seat a guest on ${r.ride}`" @click="add(r.uid)"><GuestDots :guests="[]" :empty="1" :size="28" /></button>
						<span v-if="RIDES[r.ride].anyGuest" class="ml-1 text-xs text-sky-300">Any color scores</span>
						<span v-if="p.crewed === r.uid" class="ml-1 text-xs text-sky-300">TV crew: +1 each</span>
						<span v-if="p.extraSeat === r.uid" class="ml-1 text-xs text-sky-300">Extra seat</span>
					</div>
				</li>
			</ul>
			<div class="flex flex-wrap items-center gap-3">
				<button type="button" class="btn" :disabled="checkMove(G, me, 'seatGuests', [seating]) !== true" @click="emit('act', 'seatGuests', seating)">Seat these guests</button>
				<span class="text-sm">This morning: <strong class="text-amber-300">+{{ totals.rating + mascot + festival }} rating</strong>, <strong class="text-emerald-300">${{ totals.cash + stallCash }}</strong><span v-if="stallCash" class="text-slate-400"> (${{ stallCash }} from stalls)</span><span v-if="festival" class="text-slate-400"> ({{ festival }} from the Food festival)</span><span v-if="mascot" class="text-slate-400"> ({{ mascot }} from your mascot)</span></span>
			</div>
			<p v-if="vision" class="text-sm" :class="meetsVision(p, vision.name, seating) ? 'text-emerald-300' : 'text-slate-300'">{{ vision.name }} ({{ vision.text }}): {{ meetsVision(p, vision.name, seating) ? 'achieved' : 'not yet' }}</p>
			<p v-if="left.length" class="text-sm text-slate-300">{{ freeSeat ? 'You still have empty seats.' : '' }} {{ p.jobs.includes('performers') ? `Street performers send up to ${HEADLINER.performers} waiting guests home happy for 1 rating each. The rest` : 'Guests without a seat' }} will leave for a rival this afternoon.</p>
		</template>
		<p v-else class="text-sm text-slate-300">Your guests are seated. Waiting for {{ actors(G).map(nameOf).join(', ') }}.</p>
	</section>
</template>
