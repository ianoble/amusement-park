<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { CONFIG } from '../data/gameConfig';
import { ranking } from '../logic/game';
import type { ParkState } from '../logic/types';

/** Reveals the shows one at a time, then the final standings. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string; colorOf: (s: string) => string }>();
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
</script>

<template>
	<div class="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
		<div role="dialog" aria-modal="true" aria-label="Final results" class="w-full max-w-lg space-y-4 rounded-xl border border-amber-500/60 bg-slate-950 p-5">
			<h2 class="text-xl font-bold text-amber-200">{{ done ? (order[0] === me ? 'You win!' : `${nameOf(order[0])} wins`) : 'The Grand Opening' }}</h2>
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
			<table v-if="done" class="w-full text-sm">
				<thead class="text-left text-xs text-slate-400"><tr><th class="py-1">Player</th><th class="text-right">Rides</th><th class="text-right">Shows</th><th class="text-right">Full park</th><th class="text-right">Rating</th></tr></thead>
				<tbody>
					<tr v-for="s in order" :key="s" class="border-t border-slate-800">
						<td class="py-1.5 font-semibold" :style="{ color: colorOf(s) }">{{ nameOf(s) }}</td>
						<td class="text-right tabular-nums">{{ G.players[s].rating - G.players[s].showsWon.length * CONFIG.showRating - (G.players[s].fullPark ?? 0) }}</td>
						<td class="text-right tabular-nums">{{ G.players[s].showsWon.length * CONFIG.showRating }}</td>
						<td class="text-right tabular-nums">{{ G.players[s].fullPark ?? 0 }}</td>
						<td class="text-right text-base font-bold tabular-nums">{{ G.players[s].rating }}</td>
					</tr>
				</tbody>
			</table>
			<div v-if="done" class="flex flex-wrap gap-2">
				<button type="button" class="btn" @click="emit('download')">Download playtest log</button>
				<button type="button" class="btn-quiet" @click="emit('close')">View the parks</button>
			</div>
		</div>
	</div>
</template>
