<script setup lang="ts">
import { computed } from 'vue';
import { CONFIG, SEASONS } from '../data/gameConfig';
import type { ParkState } from '../logic/types';
import Mascot from './Mascot.vue';
import type { Park } from './theme';

/** The shared calendar and rating track. */
const props = defineProps<{ G: ParkState; nameOf: (s: string) => string; colorOf: (s: string) => string; parkOf: (s: string) => Park; acting: string[] }>();
const players = computed(() => Object.values(props.G.players));
const weeks = Array.from({ length: CONFIG.weeks }, (_, i) => i + 1);
const quarters = CONFIG.weeks / CONFIG.quarterLength;
const maxRating = computed(() => Math.max(30, ...players.value.map((p) => Math.ceil(p.rating / 10) * 10)));
</script>

<template>
	<section class="space-y-4 rounded-lg border border-slate-800 bg-slate-900/60 p-3" aria-label="Tracks">
		<div>
			<h2 class="mb-1 text-sm font-semibold text-slate-300">Calendar</h2>
			<div class="space-y-1">
				<div v-for="p in players" :key="p.id" class="flex items-center gap-2">
					<span class="flex w-20 shrink-0 items-center gap-1 text-xs sm:w-28" :class="acting.includes(p.id) ? 'font-bold text-white' : 'text-slate-400'"><Mascot :animal="parkOf(p.id).mascot" :token="parkOf(p.id).hex" class="size-5 shrink-0" /><span class="truncate">{{ nameOf(p.id) }}</span></span>
					<div class="grid h-5 flex-1" :style="{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }" role="img" :aria-label="`${nameOf(p.id)} is at week ${p.week} of ${CONFIG.weeks}`">
						<span
							v-for="w in weeks"
							:key="w"
							class="border-r"
							:class="w % CONFIG.quarterLength === 0 ? 'border-r-2 border-amber-300' : 'border-slate-950'"
							:style="{ background: w <= p.week ? colorOf(p.id) : p.carry && w <= p.week + p.carry.weeks ? colorOf(p.id) + '55' : '#1e293b' }"
						/>
					</div>
					<span class="w-16 shrink-0 text-right text-xs tabular-nums text-slate-300">week {{ p.week }}</span>
				</div>
			</div>
			<div class="mt-1 flex gap-2 text-[11px] text-slate-500">
				<span class="w-20 shrink-0 sm:w-28" />
				<div class="grid flex-1 text-right" :style="{ gridTemplateColumns: `repeat(${quarters}, 1fr)` }"><span v-for="q in quarters" :key="q">{{ SEASONS[q - 1] }} {{ q * CONFIG.quarterLength }}</span></div>
				<span class="w-16 shrink-0" />
			</div>
		</div>
		<div>
			<h2 class="mb-1 text-sm font-semibold text-slate-300">Rating</h2>
			<div v-for="p in players" :key="p.id" class="mb-1 flex items-center gap-2">
				<span class="w-20 shrink-0 truncate text-xs text-slate-400 sm:w-28">{{ nameOf(p.id) }}</span>
				<div class="h-3 flex-1 overflow-hidden rounded bg-slate-800"><div class="h-full rounded transition-all duration-500" :style="{ width: `${(p.rating / maxRating) * 100}%`, background: colorOf(p.id) }" /></div>
				<span class="w-16 shrink-0 text-right text-sm font-bold tabular-nums">{{ p.rating }}</span>
			</div>
		</div>
	</section>
</template>
