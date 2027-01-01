<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { isRide, CONFIG, RIDES, SEASON_JOB, SEASON_JOBS, type GuestType, type SeasonJobId } from '../data/gameConfig';
import { checkMove, jobCash } from '../logic/game';
import { listGuests } from '../logic/guests';
import type { ParkState } from '../logic/types';
import GuestDots from './GuestDots.vue';
import JobCard from './JobCard.vue';

/** The job cards on offer. Some need a ride or guests chosen first. */
const props = defineProps<{ G: ParkState; me: string; myTurn: boolean }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();
const p = computed(() => props.G.players[props.me]);
const jobs = computed(() => props.G.seasonJobs.map((id) => SEASON_JOBS.find((j) => j.id === id)!));
const line = computed(() => listGuests(p.value.line));
const done = computed(() => p.value.jobCards?.length ?? 0);
const CHOOSES: SeasonJobId[] = ['late', 'paint', 'radio', 'balloons'];

/** Which card is being filled in, by its place in the row. */
const open = ref<number | null>(null);
const give = ref<number[]>([]);
const take = ref<number[]>([]);
const clear = () => {
	open.value = null;
	give.value = [];
	take.value = [];
};
watch([() => props.G.seasonJobs.join(), () => props.myTurn], clear);

const can = (id: SeasonJobId, choice?: unknown) => checkMove(props.G, props.me, 'seasonJob', [id, choice]);
const rides = (id: SeasonJobId) => p.value.rides.filter((r) => can(id, r.uid) === true);
/** Why the job can't be done at all, whatever is chosen. */
function blocked(id: SeasonJobId): string | null {
	const ride = p.value.rides.find((r) => r.open && isRide(RIDES[r.ride].type))?.uid;
	const sample = id === 'radio' ? props.G.town[0] : id === 'balloons' ? { give: line.value.slice(0, 1), take: props.G.town.slice(0, 1) } : (rides(id)[0]?.uid ?? ride);
	const ok = can(id, sample);
	if (ok === true) return null;
	if ((id === 'late' || id === 'paint') && !ride) return 'You need an open ride';
	return id === 'paint' && sample && p.value.painted?.includes(sample as string) ? 'All your open rides are painted' : ok;
}
/** What it pays right now. */
const pays = (id: SeasonJobId) => (id === 'trip' || id === 'clean' ? jobCash(p.value, id) : null);
/** The card being filled in. */
const chosen = computed(() => (open.value == null ? null : jobs.value[open.value]));
function act(id: SeasonJobId, choice?: unknown) {
	clear();
	emit('act', 'seasonJob', id, choice ?? null);
}
function start(id: SeasonJobId, i: number) {
	if (!CHOOSES.includes(id)) return act(id);
	const again = open.value === i;
	clear();
	if (!again) open.value = i;
}
const toggle = (list: number[], i: number) => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i].slice(-SEASON_JOB.swap));
const swap = computed(() => ({ give: give.value.map((i): GuestType => line.value[i]), take: take.value.map((i): GuestType => props.G.town[i]) }));
</script>

<template>
	<div class="space-y-2">
		<h3 class="flex items-baseline justify-between text-sm font-semibold text-teal-200">Jobs<span class="text-xs font-normal text-slate-300">You've done {{ done }} of {{ CONFIG.jobsPerSeason }} this season</span></h3>
		<div class="grid grid-cols-3 gap-2">
			<JobCard
				v-for="(j, i) in jobs"
				:id="j.id"
				:key="i"
				:data-guide="`job-${j.id}`"
				:name="j.name"
				:weeks="j.weeks"
				:text="j.text"
				:pays="pays(j.id)"
				:problem="myTurn && done < CONFIG.jobsPerSeason ? blocked(j.id) : null"
				:action="CHOOSES.includes(j.id) ? 'Choose' : 'Do it'"
				:label="`${CHOOSES.includes(j.id) ? 'Choose for' : 'Do job'}: ${j.name}`"
				:disabled="!myTurn || !!blocked(j.id)"
				:open="open === i"
				@choose="start(j.id, i)"
			/>
		</div>
		<div v-if="chosen" data-guide="job-choice" class="rounded-lg border border-amber-300 bg-slate-950 p-2 text-sm">
			<p class="mb-1 font-semibold">{{ chosen.name }}: {{ chosen.id === 'balloons' ? 'swap guests' : chosen.id === 'radio' ? 'pick a guest' : 'pick a ride' }}</p>
			<div v-if="chosen.id === 'late' || chosen.id === 'paint'" class="flex flex-wrap gap-1">
				<button v-for="r in rides(chosen.id)" :key="r.uid" type="button" class="btn-quiet text-xs" @click="act(chosen!.id, r.uid)">{{ r.ride }}{{ chosen.id === 'late' ? ` ($${jobCash(p, 'late', r.uid)})` : '' }}</button>
			</div>
			<div v-else-if="chosen.id === 'radio'" class="flex flex-wrap gap-1">
				<button v-for="(t, n) in G.town" :key="n" type="button" class="rounded-lg border border-slate-600 p-1 hover:border-white" :aria-label="`Invite ${t}`" @click="act('radio', t)"><GuestDots :guests="[t]" :size="26" /></button>
			</div>
			<div v-else-if="chosen.id === 'balloons'" class="space-y-1">
				<div v-for="side in [{ label: 'From your line', guests: line, picked: give, set: (n: number) => (give = toggle(give, n)) }, { label: 'From the town', guests: G.town, picked: take, set: (n: number) => (take = toggle(take, n)) }]" :key="side.label" class="flex flex-wrap items-center gap-1">
					<span class="w-24 text-xs text-slate-400">{{ side.label }}</span>
					<button v-for="(t, n) in side.guests" :key="n" type="button" class="rounded-lg border p-1" :class="side.picked.includes(n) ? 'border-emerald-400 bg-emerald-950' : 'border-slate-700'" :aria-pressed="side.picked.includes(n)" :aria-label="`${side.label}: ${t}`" @click="side.set(n)"><GuestDots :guests="[t]" /></button>
				</div>
				<button type="button" class="btn" :disabled="can('balloons', swap) !== true" @click="act('balloons', swap)">Swap {{ give.length || '' }}</button>
				<span class="ml-2 text-xs text-slate-400">Pick the same number from each</span>
			</div>
		</div>
	</div>
</template>
