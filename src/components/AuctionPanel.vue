<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RIDES } from '../data/gameConfig';
import { actors, checkMove } from '../logic/game';
import type { ParkState } from '../logic/types';
import UsedRideCard from './UsedRideCard.vue';

/** Nominating and hidden bidding. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();

const auction = computed(() => props.G.auction!);
const myMove = computed(() => actors(props.G).includes(props.me));
const lot = computed(() => (auction.value.lot == null ? null : props.G.lots[auction.value.lot]));
/** Sold rides move to the results. Phones list these by name only during bidding, so the bid stays on screen. */
const toCome = computed(() => props.G.lots.map((l, i) => ({ lot: l, i })).filter(({ lot: l, i }) => l.status === 'open' && i !== auction.value.lot));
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
	if (!lot.value) return nominating.value ? 'Choose the next ride to auction' : `${props.nameOf(auction.value.nominator)} is choosing the next ride to auction`;
	return `Bidding on ${lot.value.ride}`;
});
</script>

<template>
	<section class="space-y-3 rounded-lg border border-amber-600/60 bg-slate-900 p-4 max-lg:p-3">
		<h2 class="text-lg font-bold text-amber-200">{{ heading }}</h2>

		<!-- The ride being sold, with the bid right beside it. -->
		<div v-if="lot" class="flex items-center gap-x-5 gap-y-3 max-sm:flex-col max-sm:items-stretch">
			<UsedRideCard :lot="lot" current class="sm:w-60 sm:shrink-0" />
			<form v-if="myMove" data-guide="bid" class="flex min-w-0 flex-1 flex-wrap items-center gap-2" @submit.prevent="problem === true && emit('act', 'bid', amount)">
				<label class="w-full" for="bid">Hidden bid (you have ${{ cash }})</label>
				<input id="bid" v-model.number="amount" type="number" inputmode="numeric" step="1" :min="RIDES[lot.ride].minBid" :max="cash" class="w-16 rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-right max-lg:text-base" />
				<button type="submit" class="btn" :disabled="problem !== true || !amount">Bid{{ amount ? ` $${amount}` : '' }}</button>
				<button type="button" class="btn-quiet" @click="emit('act', 'bid', 0)">Pass</button>
				<p v-if="problem !== true" class="w-full text-sm text-red-300">{{ problem }}</p>
				<p v-if="decided.length" class="w-full text-sm text-slate-300">Already decided: {{ list(decided) }}.</p>
			</form>
			<p v-else class="min-w-0 flex-1 text-slate-300">
				{{ auction.bids[me] ? `You bid $${auction.bids[me]}.` : 'You passed.' }} Waiting for {{ list(others.filter((s) => !decided.includes(s))) }}.
			</p>
		</div>

		<h3 v-if="lot && toCome.length" class="border-t border-slate-700 pt-3 text-sm font-semibold text-slate-300 max-lg:hidden">Still to come</h3>
		<div v-if="toCome.length" class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,12.5rem),1fr))] gap-3" :class="lot && 'max-lg:hidden'">
			<UsedRideCard v-for="t in toCome" :key="t.i" :data-guide="`lot-${t.lot.ride}`" :lot="t.lot">
				<div v-if="!lot && nominating" class="p-2.5 pt-0">
					<button type="button" class="btn w-full" :disabled="checkMove(G, me, 'nominate', [t.i]) !== true" @click="emit('act', 'nominate', t.i)">Auction this</button>
				</div>
			</UsedRideCard>
		</div>
		<p v-if="lot && toCome.length" class="text-sm text-slate-300 lg:hidden">Still to come: {{ toCome.map((t) => t.lot.ride).join(', ') }}.</p>
	</section>
</template>
