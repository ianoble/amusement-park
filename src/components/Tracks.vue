<script setup lang="ts">
import { computed } from 'vue';
import { CONFIG, SEASONS } from '../data/gameConfig';
import type { ParkState } from '../logic/types';
import Mascot from './Mascot.vue';
import type { Park } from './theme';

/** The shared calendar: one line of weeks, with a token for each park. */
const props = defineProps<{ G: ParkState; nameOf: (s: string) => string; parkOf: (s: string) => Park; acting: string[] }>();
const weeks = Array.from({ length: CONFIG.weeks }, (_, i) => i + 1);
/** Season colors, as on the printed calendar board. */
const SEASON_BG = ['#2f6b46', '#8a6a12', '#8a4316', '#2b5a86'];
/** Week 0 has its own space before the first week. */
const SPACES = CONFIG.weeks + 1;
const middle = (week: number) => ((week + 0.5) / SPACES) * 100;
const NEAR = window.matchMedia('(width < 64rem)').matches ? 4 : 1;
/** Tokens too close to sit side by side are stacked, with the one that goes first on top. */
const tokens = computed(() => {
	const sorted = Object.values(props.G.players).sort((a, b) => a.week - b.week || a.arrival - b.arrival);
	let level = 0;
	return sorted.map((p, i) => {
		level = i && p.week - sorted[i - 1].week < NEAR ? level + 1 : 0;
		return { p, level };
	});
});
/** Always room for the tallest stack, so the screen doesn't jump. */
const height = computed(() => tokens.value.length - 1);
</script>

<template>
	<section class="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2" aria-label="Calendar">
		<div class="relative" :style="{ paddingTop: `${1.75 + height * 0.75}rem` }">
			<span
				v-for="{ p, level } in tokens"
				:key="p.id"
				class="absolute size-7 -translate-x-1/2 rounded-full transition-all duration-500"
				:class="acting.includes(p.id) && 'ring-2 ring-white'"
				:style="{ left: `${middle(p.week)}%`, top: `${(height - level) * 0.75}rem`, zIndex: level }"
				role="img"
				:aria-label="`${nameOf(p.id)} is on week ${p.week} of ${CONFIG.weeks}`"
				:title="`${nameOf(p.id)}: week ${p.week}`"
				><Mascot :animal="parkOf(p.id).mascot" :token="parkOf(p.id).hex" class="size-full"
			/></span>
			<div class="grid h-5 overflow-hidden rounded text-center text-[10px] leading-5 text-white/80 tabular-nums" :style="{ gridTemplateColumns: `repeat(${SPACES}, minmax(0, 1fr))` }" aria-hidden="true">
				<span class="bg-slate-700" />
				<span v-for="w in weeks" :key="w" class="border-l" :class="w % CONFIG.quarterLength === 1 ? 'border-l-2 border-amber-300' : 'border-slate-950/50'" :style="{ background: SEASON_BG[Math.floor((w - 1) / CONFIG.quarterLength)] }"><span class="max-xl:hidden">{{ w }}</span></span>
			</div>
			<!-- What an unfinished ride still needs. -->
			<template v-for="{ p } in tokens" :key="`c${p.id}`">
				<span v-if="p.carry" class="absolute bottom-0 h-1 rounded" :style="{ left: `${((p.week + 1) / SPACES) * 100}%`, width: `${(p.carry.weeks / SPACES) * 100}%`, background: parkOf(p.id).hex }" :title="`${nameOf(p.id)} needs ${p.carry.weeks} more to finish a ride`" />
			</template>
		</div>
		<div class="mt-1 grid text-xs text-slate-400" :style="{ paddingLeft: `${100 / SPACES}%`, gridTemplateColumns: `repeat(${SEASONS.length}, 1fr)` }"><span v-for="(s, i) in SEASONS" :key="s">{{ s }}<span class="max-lg:hidden"> ends on week {{ (i + 1) * CONFIG.quarterLength }}</span></span></div>
	</section>
</template>
