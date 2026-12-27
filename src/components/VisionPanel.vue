<script setup lang="ts">
import { computed, ref } from 'vue';
import ComplexityWheels from './ComplexityWheels.vue';
import ParkGrid from './ParkGrid.vue';
import { CONFIG, MAPS, MAX_COMPLEXITY, VISIONS, type MapId } from '../data/gameConfig';
import { actors } from '../logic/game';
import { startPark } from '../logic/park';
import type { ParkState, PlayerState } from '../logic/types';

/** Before the first turn: keep one of two secret visions, and pick a map if the game uses them. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();
const dealt = computed(() => props.G.players[props.me].visionsDealt);
const textOf = (name: string) => VISIONS.find((v) => v.name === name)?.text;
const map = ref<MapId>('Standard');
/** Each map as it looks before the first turn. */
const blank = (id: MapId): PlayerState => {
	const p = { ...props.G.players[props.me], id: `map-${id}`, map: id };
	startPark(p);
	return p;
};
const keep = (vision: string) => (props.G.chooseMaps ? emit('act', 'keepVision', vision, map.value) : emit('act', 'keepVision', vision));
</script>

<template>
	<section class="space-y-3 rounded-lg border border-fuchsia-600/60 bg-slate-900 p-4">
		<h2 class="text-lg font-bold text-fuchsia-200">{{ G.chooseMaps ? 'Choose your park map and secret vision' : 'Choose your secret vision' }}</h2>
		<template v-if="actors(G).includes(me)">
			<template v-if="G.chooseMaps">
				<p class="text-sm text-slate-300">The Ferris wheels show how much there is to learn: 1 is the simplest map, {{ MAX_COMPLEXITY }} the trickiest.</p>
				<div class="grid grid-cols-2 gap-2 lg:grid-cols-3">
					<button v-for="(m, id) in MAPS" :key="id" type="button" class="btn-quiet flex flex-col gap-1 p-3 text-left" :class="map === id && 'ring-2 ring-amber-300'" :aria-pressed="map === id" @click="map = id">
						<strong>{{ id }} <span class="font-normal text-slate-300">start with ${{ m.cash }}</span></strong>
						<ComplexityWheels :rating="m.complexity" />
						<ParkGrid class="max-w-64" :label="`${id} map`" :player="blank(id)" />
						<span class="text-xs text-slate-300">{{ m.text || 'No special rule. Best for a first game.' }}</span>
					</button>
				</div>
				<h3 class="font-semibold text-fuchsia-200">Then keep a vision to start on the {{ map }} map</h3>
			</template>
			<p class="text-sm text-slate-300">Achieve it on the morning of the Grand Opening for {{ CONFIG.visionRating }} rating. The other card goes back in the box.</p>
			<div class="grid gap-2 sm:grid-cols-2">
				<button v-for="v in dealt" :key="v" type="button" class="btn-quiet p-3 text-left" @click="keep(v)">
					<strong class="block">{{ v }}</strong><span class="text-sm text-slate-300">{{ textOf(v) }}</span>
				</button>
			</div>
		</template>
		<p v-else class="text-sm text-slate-300">You kept {{ G.players[me].vision }}. Waiting for {{ actors(G).map(nameOf).join(', ') }}.</p>
	</section>
</template>
