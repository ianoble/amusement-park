<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { CONFIG, RIDES } from '../data/gameConfig';
import { actors, checkMove } from '../logic/game';
import type { ParkState } from '../logic/types';
import RideShape from './RideShape.vue';
import RideStats from './RideStats.vue';

/** Nominating and hidden bidding. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();

const auction = computed(() => props.G.auction!);
const myMove = computed(() => actors(props.G).includes(props.me));
const lot = computed(() => (auction.value.lot == null ? null : props.G.lots[auction.value.lot]));
const cash = computed(() => props.G.players[props.me].cash ?? 0);
const nominating = computed(() => auction.value.nominator === props.me);
const others = computed(() => Object.keys(props.G.players).filter((s) => s !== props.me));
const list = (seats: string[]) => seats.map(props.nameOf).join(', ');
const decided = computed(() => others.value.filter((s) => auction.value.bids[s] !== undefined));

const amount = ref(0);
watch(
	() => [auction.value.lot, props.G.auctionResults.length],
	() => (amount.value = lot.value ? RIDES[lot.value.ride].minBid : 0),
	{ immediate: true },
);
const problem = computed(() => checkMove(props.G, props.me, 'bid', [amount.value]));

const heading = computed(() => {
	if (!lot.value) return nominating.value ? 'Choose a lot to auction' : `${props.nameOf(auction.value.nominator)} is choosing a lot`;
	return `Bidding on ${lot.value.ride}`;
});
</script>

<template>
	<section class="space-y-3 rounded-lg border border-amber-600/60 bg-slate-900 p-4">
		<h2 class="text-lg font-bold text-amber-200">{{ heading }}</h2>
		<ul class="grid gap-2 sm:grid-cols-2">
			<li
				v-for="(l, i) in G.lots"
				:key="i"
				class="flex items-center gap-3 rounded-lg border p-3"
				:class="[i === auction.lot ? 'border-amber-300 bg-amber-950/40' : 'border-slate-700 bg-slate-950/40', l.status !== 'open' && 'opacity-50']"
			>
				<span class="flex w-14 shrink-0 justify-center"><RideShape :ride="l.ride" /></span>
				<div class="min-w-0 flex-1">
					<RideStats :ride="l.ride" />
					<p class="text-xs text-slate-400">
						Minimum ${{ RIDES[l.ride].minBid }}<span v-if="l.hot" class="ml-1 font-semibold text-orange-400">Hot: Dealer flips {{ CONFIG.dealerCardsForHotLot }}</span>
					</p>
					<p v-if="l.status !== 'open'" class="text-xs font-semibold text-slate-300">
						{{ l.status === 'sold' ? `${nameOf(l.winner!)} won for $${l.price}` : l.status === 'dealer' ? 'Taken by the Dealer' : 'Scrapped' }}
					</p>
				</div>
				<button
					v-if="!lot && nominating && l.status === 'open'"
					type="button"
					class="btn"
					:disabled="checkMove(G, me, 'nominate', [i]) !== true"
					@click="emit('act', 'nominate', i)"
				>
					Nominate
				</button>
			</li>
		</ul>

		<template v-if="lot">
			<form v-if="myMove" class="flex flex-wrap items-center gap-2" @submit.prevent="problem === true && emit('act', 'bid', amount)">
				<label class="text-sm" for="bid">Your hidden bid (you have ${{ cash }})</label>
				<input id="bid" v-model.number="amount" type="number" inputmode="numeric" step="1" :min="RIDES[lot.ride].minBid" :max="cash" class="w-20 rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-right" />
				<button type="submit" class="btn" :disabled="problem !== true || !amount">Bid{{ amount ? ` $${amount}` : '' }}</button>
				<button v-if="!nominating" type="button" class="btn-quiet" @click="emit('act', 'bid', 0)">Pass</button>
				<p v-if="problem !== true" class="w-full text-sm text-red-300">{{ problem }}</p>
				<p v-if="nominating" class="w-full text-xs text-slate-400">You nominated this lot, so you must bid.</p>
				<p v-if="decided.length" class="w-full text-xs text-slate-400">Already decided: {{ list(decided) }}.</p>
			</form>
			<p v-else class="text-sm text-slate-300">
				{{ auction.bids[me] ? `You bid $${auction.bids[me]}.` : 'You passed.' }} Waiting for {{ list(others.filter((s) => !decided.includes(s))) }}.
			</p>
		</template>
	</section>
</template>
