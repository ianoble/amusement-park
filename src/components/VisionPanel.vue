<script setup lang="ts">
import { computed, ref } from 'vue';
import ComplexityWheels from './ComplexityWheels.vue';
import ParkGrid from './ParkGrid.vue';
import VisionValue from './VisionValue.vue';
import { MAPS, MAX_COMPLEXITY, VISIONS, type MapId } from '../data/gameConfig';
import { actors, mapOwner, mapPicker } from '../logic/game';
import { startPark } from '../logic/park';
import type { ParkState, PlayerState } from '../logic/types';

/** Before the first turn: keep one of two secret visions, and before that pick a map if the game uses them. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();
const dealt = computed(() => props.G.players[props.me].visionsDealt.flatMap((name) => VISIONS.find((v) => v.name === name) ?? []));
const map = ref<MapId>('Standard');
const picker = computed(() => mapPicker(props.G));
/** The rest of the queue, in the order they pick. */
const queue = computed(() => Object.values(props.G.players).filter((p) => !p.map).sort((a, b) => a.arrival - b.arrival).map((p) => props.nameOf(p.id)));
const taken = (id: MapId) => mapOwner(props.G, id);
/** Each map as it looks before the first turn. */
const blank = (id: MapId): PlayerState => {
	const p: PlayerState = { ...props.G.players[props.me], id: `map-${id}`, map: id, rides: [], paths: [], pathPieces: [], circles: [], circleRating: 0 };
	startPark(p);
	return p;
};
</script>

<template>
	<section v-if="picker" class="space-y-3 rounded-lg border border-fuchsia-600/60 bg-slate-900 p-4">
		<h2 class="text-lg font-bold text-fuchsia-200">{{ picker === me ? 'Choose your park map' : `${nameOf(picker)} is choosing a park map` }}</h2>
		<p class="text-sm text-slate-300">
			The last player in turn order picks first. Order: {{ queue.join(', ') }}. Anyone can take the standard map, but there is only one of each other map.
			The Ferris wheels show how much there is to learn: 1 is the simplest map, {{ MAX_COMPLEXITY }} the trickiest.
		</p>
		<button v-if="picker === me" type="button" class="btn w-full p-3 sm:w-auto" :disabled="taken(map) !== undefined" @click="emit('act', 'chooseMap', map)">Build on the {{ map }} map</button>
		<div class="grid grid-cols-2 gap-2 lg:grid-cols-3">
			<button v-for="(m, id) in MAPS" :key="id" type="button" class="btn-quiet flex flex-col gap-1 p-3 text-left" :class="picker === me && map === id && 'ring-2 ring-amber-300'" :aria-pressed="picker === me && map === id" :disabled="picker !== me || taken(id) !== undefined" @click="map = id">
				<strong>{{ id }} <span class="font-normal text-slate-300">start with ${{ m.cash }}</span></strong>
				<span v-if="taken(id) !== undefined" class="text-sm font-semibold text-amber-300">Taken by {{ taken(id) === me ? 'you' : nameOf(taken(id)!) }}</span>
				<ComplexityWheels :rating="m.complexity" />
				<ParkGrid class="max-w-64" :label="`${id} map`" :player="blank(id)" />
				<span class="text-xs text-slate-300">{{ m.text || 'No special rule. Best for a first game.' }}</span>
			</button>
		</div>
		<h3 class="font-semibold text-fuchsia-200">Your two visions (you keep one after the maps)</h3>
		<ul class="text-sm text-slate-300">
			<li v-for="v in dealt" :key="v.name"><strong>{{ v.name }}</strong> <VisionValue :vision="v" /> {{ v.text }}</li>
		</ul>
	</section>
	<section v-else class="space-y-3 rounded-lg border border-fuchsia-600/60 bg-slate-900 p-4">
		<h2 class="text-lg font-bold text-fuchsia-200">Choose your secret vision</h2>
		<template v-if="actors(G).includes(me)">
			<p class="text-sm text-slate-300">Achieve it on the morning of the Grand Opening to gain its rating. More Ferris wheels means it's harder, and scores more. The other card goes back in the box.</p>
			<div class="grid gap-2 sm:grid-cols-2">
				<button v-for="v in dealt" :key="v.name" type="button" class="btn-quiet p-3 text-left" @click="emit('act', 'keepVision', v.name)">
					<strong class="block">{{ v.name }}</strong><VisionValue class="text-sm" :vision="v" /><span class="block text-sm text-slate-300">{{ v.text }}</span>
				</button>
			</div>
		</template>
		<p v-else class="text-sm text-slate-300">You kept {{ G.players[me].vision }}. Waiting for {{ actors(G).map(nameOf).join(', ') }}.</p>
	</section>
</template>
