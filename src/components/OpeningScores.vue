<script setup lang="ts">
import type { ParkState, Score } from '../logic/types';

/** The day so far, part by part. */
defineProps<{ G: ParkState; order: string[]; nameOf: (s: string) => string; colorOf: (s: string) => string }>();
const PARTS: [keyof Score, string][] = [['start', 'Starting rating'], ['headliners', 'Headliners'], ['morning', 'Morning'], ['mascot', 'Mascot'], ['walkIns', 'Walk-ins'], ['wanderers', 'Wanderers'], ['shows', 'Shows'], ['vision', 'Vision']];
</script>

<template>
	<div class="overflow-x-auto">
		<table class="w-full text-sm">
			<thead class="text-xs text-slate-400"><tr><th class="py-1 text-left">Player</th><th v-for="s in order" :key="s" class="px-2 text-right" :style="{ color: colorOf(s) }">{{ nameOf(s) }}</th></tr></thead>
			<tbody>
				<tr v-for="[k, label] in PARTS" :key="k" class="border-t border-slate-800"><th class="py-1 text-left font-normal text-slate-300">{{ label }}</th><td v-for="s in order" :key="s" class="px-2 text-right tabular-nums">{{ G.players[s].score?.[k] ?? 0 }}</td></tr>
				<tr class="border-t-2 border-slate-600 text-base font-bold"><th class="py-1 text-left">Rating</th><td v-for="s in order" :key="s" class="px-2 text-right tabular-nums">{{ G.players[s].rating }}</td></tr>
			</tbody>
		</table>
	</div>
</template>
