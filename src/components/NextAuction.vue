<script setup lang="ts">
import { CONFIG, RIDES } from '../data/gameConfig';
import { quarterLine } from '../logic/game';
import type { ParkState } from '../logic/types';
import RideShape from './RideShape.vue';
import { TYPE_HEX } from './theme';

/** The used rides coming up for auction, as cards, so everyone can plan around them. */
defineProps<{ G: ParkState; wide: boolean }>();
const squares = (ride: string) => RIDES[ride].shape.join('').split('X').length - 1;
/** One scale for nearly every ride. Only very long ones shrink to fit. */
const cell = (ride: string) => Math.min(16, 80 / RIDES[ride].shape[0].length, 64 / RIDES[ride].shape.length);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
</script>

<template>
	<section class="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
		<div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
			<h2 class="text-sm font-semibold text-slate-300">Next auction</h2>
			<p class="text-xs text-slate-300">Week {{ quarterLine(G) }}</p>
		</div>
		<ul class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))] gap-3" :class="wide && (G.lots.length % 3 ? 'min-[106rem]:grid-cols-4' : 'min-[106rem]:grid-cols-3')">
			<li v-for="(l, i) in G.lots" :key="i" class="flex flex-col overflow-hidden rounded-xl border-2 border-slate-950 bg-[#fff3dc] text-slate-900 shadow-lg shadow-black/40">
				<div class="flex items-center gap-2 px-2.5 py-1.5" :style="{ background: TYPE_HEX[RIDES[l.ride].type] }">
					<h3 class="min-w-0 flex-1 leading-tight font-bold" :class="RIDES[l.ride].type === 'Thrill' && 'text-white'">{{ l.ride }}<span class="block text-xs font-semibold">{{ RIDES[l.ride].type }}</span></h3>
					<span class="shrink-0 rounded-full bg-slate-900 px-2 py-0.5 text-xs font-bold text-amber-200">Bid ${{ RIDES[l.ride].minBid }}+</span>
				</div>
				<div class="flex items-start gap-2.5 p-2.5">
					<div class="flex w-[5.5rem] shrink-0 flex-col items-center gap-1.5 rounded-lg bg-emerald-950 px-1 py-2 text-xs text-slate-200">
						<span class="flex h-16 items-center"><RideShape :ride="l.ride" :cell="cell(l.ride)" /></span>
						{{ plural(squares(l.ride), 'square') }}
					</div>
					<dl class="min-w-0 flex-1 text-sm">
						<div v-for="[name, value] in [['Build', `${RIDES[l.ride].weeks} wk`], ['Income', `$${RIDES[l.ride].income}`], ['Rating', RIDES[l.ride].rating], ['Seats', RIDES[l.ride].seats]]" :key="name" class="flex justify-between gap-2 border-b border-slate-900/15 py-0.5 last:border-0">
							<dt>{{ name }}</dt>
							<dd class="font-bold tabular-nums">{{ value }}</dd>
						</div>
					</dl>
				</div>
				<p v-if="RIDES[l.ride].quirk" class="mx-2.5 mb-2.5 rounded-lg bg-sky-900 px-2 py-1 text-sm text-white">{{ RIDES[l.ride].quirk }}</p>
				<p v-if="l.hot" class="mt-auto bg-orange-900 px-2.5 py-1 text-xs font-semibold text-orange-100">Hot: the Dealer flips {{ CONFIG.dealerCardsForHotLot }} cards</p>
			</li>
		</ul>
	</section>
</template>
