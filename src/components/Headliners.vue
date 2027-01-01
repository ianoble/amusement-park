<script setup lang="ts">
import { computed, ref } from 'vue';
import { HEADLINER, HEADLINERS, type GuestType, type Headliner, type HeadlinerId } from '../data/gameConfig';
import { checkMove } from '../logic/game';
import { ridesWithSeats, seatsOn } from '../logic/guests';
import type { ParkState } from '../logic/types';
import GuestDots from './GuestDots.vue';
import JobCard from './JobCard.vue';

/** The Headliner cards on offer in winter. Some need a ride or guests chosen first. */
const props = defineProps<{ G: ParkState; me: string; myTurn: boolean }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();
const p = computed(() => props.G.players[props.me]);
const cards = computed(() => props.G.headliners.map((id) => HEADLINERS.find((j) => j.id === id)!));
const choosing = ref<HeadlinerId | null>(null);
const posters = ref<number[]>([]);
const needed = computed(() => Math.min(HEADLINER.posters, props.G.town.length));
const picks = computed<GuestType[]>(() => posters.value.map((i) => props.G.town[i]));
const needsRide = (id: HeadlinerId) => id === 'crew' || id === 'train';

/** Why the job can't be done at all, whatever is chosen. */
function blocked(j: Headliner): string | null {
	const sample = needsRide(j.id) ? ridesWithSeats(p.value)[0]?.uid : j.id === 'posters' ? props.G.town.slice(0, needed.value) : undefined;
	const ok = checkMove(props.G, props.me, 'headliner', [j.id, sample]);
	if (ok === true) return null;
	return needsRide(j.id) && !sample ? 'You need an open ride' : ok;
}
function start(j: Headliner) {
	if (needsRide(j.id) || j.id === 'posters') {
		choosing.value = choosing.value === j.id ? null : j.id;
		posters.value = [];
	} else emit('act', 'headliner', j.id);
}
function toggle(i: number) {
	posters.value = posters.value.includes(i) ? posters.value.filter((x) => x !== i) : [...posters.value, i].slice(-needed.value);
}
function done(id: HeadlinerId, choice: unknown) {
	choosing.value = null;
	emit('act', 'headliner', id, choice);
}
</script>

<template>
	<div class="space-y-2">
		<h3 class="text-sm font-semibold text-sky-200">Headliners</h3>
		<p class="text-xs text-slate-300">There's only one of each. Take one and nobody else can have it.</p>
		<p v-if="p.jobs.length" class="text-xs text-emerald-300">Yours: {{ p.jobs.map((id) => HEADLINERS.find((j) => j.id === id)!.name).join(', ') }}</p>
		<p v-if="!cards.length" class="text-sm text-slate-400">Every card has been taken.</p>
		<div class="grid grid-cols-3 gap-2">
			<JobCard
				v-for="j in cards"
				:id="j.id"
				:key="j.id"
				:data-guide="`headliner-${j.id}`"
				night
				:name="j.name"
				:weeks="j.weeks"
				:cost="j.cost"
				:text="j.text"
				:problem="myTurn ? blocked(j) : null"
				:action="needsRide(j.id) || j.id === 'posters' ? 'Choose' : 'Do it'"
				:label="`${needsRide(j.id) || j.id === 'posters' ? 'Choose for' : 'Book'}: ${j.name}`"
				:disabled="!myTurn || !!blocked(j)"
				:open="choosing === j.id"
				@choose="start(j)"
			/>
		</div>
		<div v-if="choosing && myTurn && G.headliners.includes(choosing)" class="flex flex-wrap items-center gap-1 rounded-lg border border-amber-300 bg-slate-950 p-2 text-sm">
			<p class="w-full font-semibold">{{ choosing === 'posters' ? `Pick ${needed} guests` : 'Pick a ride' }}</p>
			<template v-if="needsRide(choosing)">
				<button v-for="r in ridesWithSeats(p)" :key="r.uid" type="button" class="btn-quiet text-xs" @click="done(choosing!, r.uid)">{{ r.ride }} ({{ seatsOn(p, r) }} seat{{ seatsOn(p, r) === 1 ? '' : 's' }})</button>
			</template>
			<template v-else>
				<button v-for="(t, i) in G.town" :key="i" type="button" class="rounded-lg border p-1" :class="posters.includes(i) ? 'border-emerald-400 bg-emerald-950' : 'border-slate-700'" :aria-pressed="posters.includes(i)" :aria-label="`Take ${t}`" @click="toggle(i)"><GuestDots :guests="[t]" /></button>
				<button type="button" class="btn" :disabled="picks.length !== needed" @click="done('posters', picks)">Take {{ needed }}</button>
			</template>
		</div>
	</div>
</template>
