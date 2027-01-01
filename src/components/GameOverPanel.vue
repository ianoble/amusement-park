<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { CONFIG } from '../data/gameConfig';
import { ranking, winners } from '../logic/game';
import type { ParkState } from '../logic/types';
import OpeningScores from './OpeningScores.vue';

/** Reveals the shows one at a time, then the visions and final scores. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string; colorOf: (s: string) => string; buttons: boolean }>();
const emit = defineEmits<{ download: []; close: [] }>();

const REVEAL_MS = 1300;
const revealed = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
	timer = setInterval(() => {
		if (++revealed.value > props.G.showResults.length) clearInterval(timer);
	}, REVEAL_MS);
});
onUnmounted(() => clearInterval(timer));

const done = computed(() => revealed.value > props.G.showResults.length);
const order = computed(() => ranking(props.G));
const won = computed(() => winners(props.G));
</script>

<template>
	<div class="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
		<div role="dialog" data-guide="final" aria-modal="true" aria-label="Final results" class="w-full max-w-lg space-y-4 rounded-xl border border-amber-500/60 bg-slate-950 p-5">
			<h2 class="text-xl font-bold text-amber-200">{{ done ? (won.length > 1 ? `${won.map(nameOf).join(' and ')} share the victory` : won[0] === me ? 'You win!' : `${nameOf(won[0])} wins`) : 'The Grand Opening' }}</h2>
			<ul class="space-y-2" aria-live="polite">
				<li v-for="(r, i) in G.showResults" :key="r.show" class="rounded-lg border border-slate-700 px-3 py-2 text-sm">
					<p class="font-semibold">{{ r.show }}</p>
					<p v-if="i < revealed" class="text-slate-300">
						<template v-for="(b, s) in r.bids" :key="s">{{ nameOf(String(s)) }} <span class="mr-3">${{ b }}</span></template>
						<strong v-if="r.winner" :style="{ color: colorOf(r.winner) }">{{ nameOf(r.winner) }} +{{ CONFIG.showRating }} rating</strong>
						<span v-else>no winner</span>
					</p>
					<p v-else class="text-slate-500">Bids hidden</p>
				</li>
			</ul>
			<ul v-if="done" class="space-y-1 text-sm">
				<li v-for="s in order" :key="s"><strong :style="{ color: colorOf(s) }">{{ nameOf(s) }}</strong> revealed {{ G.players[s].vision }}: <strong v-if="G.players[s].visionMet" class="text-emerald-300">+{{ G.players[s].score!.vision }} rating</strong><span v-else class="text-slate-400">not achieved</span></li>
			</ul>
			<OpeningScores v-if="done" :G="G" :order="order" :name-of="nameOf" :color-of="colorOf" />
			<div v-if="done && buttons" class="flex flex-wrap gap-2">
				<button type="button" class="btn" @click="emit('download')">Download playtest log</button>
				<button type="button" class="btn-quiet" @click="emit('close')">View the parks</button>
			</div>
		</div>
	</div>
</template>
