<script setup lang="ts">
import { computed } from 'vue';
import { CONFIG, RIDES } from '../data/gameConfig';
import type { Lot } from '../logic/types';
import RideShape from './RideShape.vue';
import { TYPE_HEX } from './theme';

/** A used ride as a card, for planning and for bidding. The slot goes at the bottom. */
const props = defineProps<{ lot: Lot; current?: boolean }>();
const def = computed(() => RIDES[props.lot.ride]);
const squares = computed(() => def.value.shape.join('').split('X').length - 1);
/** One scale for nearly every ride. Only very long ones shrink to fit. */
const cell = computed(() => Math.min(16, 80 / def.value.shape[0].length, 64 / def.value.shape.length));
const stats = computed(() => [
	{ name: 'Build', value: `${def.value.weeks} wk` },
	{ name: 'Income', value: `$${def.value.income}` },
	{ name: 'Rating', value: def.value.rating },
	{ name: 'Seats', value: def.value.seats },
]);
</script>

<template>
	<article class="flex flex-col overflow-hidden rounded-xl border-2 bg-[#fff3dc] text-slate-900 shadow-lg shadow-black/40" :class="current ? 'border-amber-300 ring-2 ring-amber-300' : 'border-slate-950'">
		<div class="flex items-center gap-2 px-2.5 py-1.5" :style="{ background: TYPE_HEX[def.type] }">
			<h3 class="min-w-0 flex-1 leading-tight font-bold" :class="def.type === 'Thrill' && 'text-white'">{{ lot.ride }}<span class="block text-xs font-semibold">{{ def.type }}</span></h3>
			<span class="shrink-0 rounded-full bg-slate-900 px-2 py-0.5 text-xs font-bold text-amber-200">Bid ${{ def.minBid }}+</span>
		</div>
		<div class="flex items-start gap-2.5 p-2.5">
			<div class="flex w-[5.5rem] shrink-0 flex-col items-center gap-1.5 rounded-lg bg-emerald-950 px-1 py-2 text-xs text-slate-200">
				<span class="flex h-16 items-center"><RideShape :ride="lot.ride" :cell="cell" /></span>
				{{ squares }} square{{ squares === 1 ? '' : 's' }}
			</div>
			<dl class="min-w-0 flex-1 text-sm">
				<div v-for="s in stats" :key="s.name" class="flex justify-between gap-2 border-b border-slate-900/15 py-0.5 last:border-0">
					<dt>{{ s.name }}</dt>
					<dd class="font-bold tabular-nums">{{ s.value }}</dd>
				</div>
			</dl>
		</div>
		<p v-if="def.quirk" class="mx-2.5 mb-2.5 rounded-lg bg-sky-900 px-2 py-1 text-sm text-white">{{ def.quirk }}</p>
		<div class="mt-auto">
			<p v-if="lot.hot" class="bg-orange-900 px-2.5 py-1 text-xs font-semibold text-orange-100">Hot: the Dealer flips {{ CONFIG.dealerCardsForHotLot }} cards</p>
			<slot />
		</div>
	</article>
</template>
