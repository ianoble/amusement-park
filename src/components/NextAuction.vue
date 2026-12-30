<script setup lang="ts">
import { quarterLine } from '../logic/game';
import type { ParkState } from '../logic/types';
import UsedRideCard from './UsedRideCard.vue';

/** The used rides coming up for auction, so everyone can plan around them. */
defineProps<{ G: ParkState; wide: boolean }>();
</script>

<template>
	<section class="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
		<div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
			<h2 class="text-sm font-semibold text-slate-300">Next auction</h2>
			<p class="text-xs text-slate-300">Week {{ quarterLine(G) }}</p>
		</div>
		<div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))] gap-3" :class="wide && (G.lots.length % 3 ? 'min-[106rem]:grid-cols-4' : 'min-[106rem]:grid-cols-3')">
			<UsedRideCard v-for="(l, i) in G.lots" :key="i" :lot="l" />
		</div>
	</section>
</template>
