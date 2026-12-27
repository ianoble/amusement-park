<script setup lang="ts">
import type { AuctionResult } from '../logic/types';

/** What happened to each lot: bids, Dealer cards and winner. Newest first. */
defineProps<{ results: AuctionResult[]; nameOf: (s: string) => string; colorOf: (s: string) => string }>();
</script>

<template>
	<ol class="space-y-2">
		<li v-for="(r, i) in [...results].reverse()" :key="results.length - i" class="rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-sm" :class="i === 0 ? '' : 'opacity-70'">
			<p class="font-semibold">
				{{ r.ride }}:
				<span v-if="r.winner" :style="{ color: colorOf(r.winner) }">{{ nameOf(r.winner) }} won for ${{ r.price }}</span>
				<span v-else class="text-slate-300">{{ r.dealerBid == null ? 'nobody wanted it' : 'the Dealer won' }}</span>
			</p>
			<p class="text-xs text-slate-400">
				<template v-for="(b, s) in r.bids" :key="s">{{ nameOf(String(s)) }} <span class="mr-3">{{ b ? `$${b}` : 'passed' }}</span></template><template v-if="r.dealerBid != null">Dealer ${{ r.dealerBid }} (flipped {{ r.dealerCards.map((c) => `+${c}`).join(', ') }})</template>
			</p>
		</li>
	</ol>
</template>
