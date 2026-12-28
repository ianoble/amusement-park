<script setup lang="ts">
import { computed, reactive } from 'vue';
import { CONFIG } from '../data/gameConfig';
import { actors, checkMove, qualifiedShows, showDef } from '../logic/game';
import type { ParkState } from '../logic/types';

/** Splitting cash among the shows, in secret. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();

const cash = computed(() => props.G.players[props.me].cash ?? 0);
const mine = computed(() => qualifiedShows(props.G, props.me));
const others = computed(() => Object.keys(props.G.players).filter((s) => s !== props.me));
/** Who else can bid on a show, in words. */
function rivals(show: string) {
	const names = others.value.filter((s) => qualifiedShows(props.G, s).includes(show)).map((s) => `${props.nameOf(s)} ($${props.G.players[s].cash})`);
	return names.length ? `Also qualified: ${names.join(', ')}.` : 'Nobody else qualifies.';
}
const split = reactive<Record<string, number>>(Object.fromEntries(props.G.shows.map((s) => [s, 0])));
const total = computed(() => Object.values(split).reduce((n, b) => n + (b || 0), 0));
const clean = computed(() => Object.fromEntries(Object.entries(split).map(([s, b]) => [s, b === ('' as unknown) ? 0 : b])));
const problem = computed(() => checkMove(props.G, props.me, 'commitShows', [clean.value]));
</script>

<template>
	<section class="space-y-3 rounded-lg border border-fuchsia-600/60 bg-slate-900 p-4">
		<h2 class="text-lg font-bold text-fuchsia-200">Night: the shows</h2>
		<p class="text-sm text-slate-300">Split your cash among the shows. Everyone can see how much you have, but not how you split it until all the bids are in. The highest bid wins {{ CONFIG.showRating }} rating, and everything bid is spent, win or lose.</p>
		<form v-if="actors(G).includes(me)" class="space-y-2" @submit.prevent="problem === true && emit('act', 'commitShows', clean)">
			<div v-for="s in G.shows" :key="s" class="flex items-center gap-3 rounded-lg border border-slate-700 bg-slate-950/40 p-3">
				<label :for="`show-${s}`" class="flex-1">
					<span class="font-semibold">{{ s }}</span>
					<span class="block text-xs text-slate-400">
						Needs {{ showDef(s).needed }} open {{ showDef(s).type }}.
						{{ G.players[me].jobs.includes('barge') ? 'Your Fireworks barge lets you bid.' : mine.includes(s) ? 'You qualify.' : "You don't qualify." }}
						{{ rivals(s) }}
					</span>
				</label>
				<span class="text-slate-400">$</span>
				<input :id="`show-${s}`" v-model.number="split[s]" type="number" inputmode="numeric" min="0" :max="cash" :disabled="!mine.includes(s)" class="w-20 rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-right disabled:opacity-40" />
			</div>
			<div class="flex flex-wrap items-center gap-3">
				<button type="submit" class="btn" :disabled="problem !== true">Commit ${{ total }}</button>
				<span class="text-sm text-slate-300">${{ cash - total }} left of ${{ cash }}</span>
				<span v-if="problem !== true" class="text-sm text-red-300">{{ problem }}</span>
			</div>
		</form>
		<p v-else class="text-sm text-slate-300">{{ mine.length ? 'Your bids are in.' : "Your park doesn't qualify for any show." }} Waiting for {{ actors(G).map(nameOf).join(', ') }}.</p>
	</section>
</template>
