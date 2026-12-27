<script setup lang="ts">
import { computed, ref } from 'vue';
import { JOBS, POSTER_GUESTS, type GuestType, type Job, type JobId } from '../data/gameConfig';
import { checkMove } from '../logic/game';
import { ridesWithSeats, seatsOn } from '../logic/guests';
import type { ParkState } from '../logic/types';
import GuestDots from './GuestDots.vue';

/** One-off winter jobs. Some need a ride or guests chosen first. */
const props = defineProps<{ G: ParkState; me: string; myTurn: boolean }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();
const p = computed(() => props.G.players[props.me]);
const choosing = ref<JobId | null>(null);
const posters = ref<number[]>([]);
const needed = computed(() => Math.min(POSTER_GUESTS, props.G.town.length));
const picks = computed<GuestType[]>(() => posters.value.map((i) => props.G.town[i]));
const needsRide = (id: JobId) => id === 'staff' || id === 'test';

/** Why the job can't be done at all, whatever is chosen. */
function blocked(j: Job): string | null {
	const sample = needsRide(j.id) ? ridesWithSeats(p.value)[0]?.uid : j.id === 'posters' ? props.G.town.slice(0, needed.value) : undefined;
	const ok = checkMove(props.G, props.me, 'winterJob', [j.id, sample]);
	if (ok === true) return null;
	return needsRide(j.id) && !sample ? 'You need an open ride' : ok;
}
function start(j: Job) {
	if (needsRide(j.id) || j.id === 'posters') {
		choosing.value = choosing.value === j.id ? null : j.id;
		posters.value = [];
	} else emit('act', 'winterJob', j.id);
}
function toggle(i: number) {
	posters.value = posters.value.includes(i) ? posters.value.filter((x) => x !== i) : [...posters.value, i].slice(-needed.value);
}
function done(id: JobId, choice: unknown) {
	choosing.value = null;
	emit('act', 'winterJob', id, choice);
}
</script>

<template>
	<div class="space-y-2">
		<h3 class="text-xs font-semibold text-sky-200">Winter jobs, once each</h3>
		<div v-for="j in JOBS" :key="j.id" class="rounded-lg border border-slate-700 p-2 text-sm">
			<div class="flex items-start gap-2">
				<div class="flex-1"><strong :class="p.jobs.includes(j.id) && 'text-slate-500 line-through'">{{ j.name }}</strong><span class="ml-2 text-xs text-slate-400">{{ j.weeks }} wk, {{ j.cost ? `$${j.cost}` : 'free' }}</span><span class="block text-xs text-slate-300">{{ j.text }}.</span>
					<span v-if="myTurn && !p.jobs.includes(j.id) && blocked(j)" class="block text-xs text-red-300">{{ blocked(j) }}</span>
				</div>
				<span v-if="p.jobs.includes(j.id)" class="text-xs text-emerald-300">Done</span>
				<button v-else type="button" class="btn-quiet" :disabled="!myTurn || !!blocked(j)" @click="start(j)">{{ needsRide(j.id) || j.id === 'posters' ? 'Choose' : 'Do it' }}</button>
			</div>
			<div v-if="choosing === j.id && needsRide(j.id)" class="mt-2 flex flex-wrap gap-1">
				<button v-for="r in ridesWithSeats(p)" :key="r.uid" type="button" class="btn-quiet text-xs" @click="done(j.id, r.uid)">{{ r.ride }} ({{ seatsOn(p, r) }} seat{{ seatsOn(p, r) === 1 ? '' : 's' }})</button>
			</div>
			<div v-if="choosing === j.id && j.id === 'posters'" class="mt-2 flex flex-wrap items-center gap-1">
				<button v-for="(t, i) in G.town" :key="i" type="button" class="rounded-lg border p-1" :class="posters.includes(i) ? 'border-emerald-400 bg-emerald-950' : 'border-slate-700'" :aria-pressed="posters.includes(i)" :aria-label="`Take ${t}`" @click="toggle(i)"><GuestDots :guests="[t]" /></button>
				<button type="button" class="btn" :disabled="picks.length !== needed" @click="done('posters', picks)">Take {{ needed }}</button>
			</div>
		</div>
	</div>
</template>
