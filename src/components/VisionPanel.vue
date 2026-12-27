<script setup lang="ts">
import { computed } from 'vue';
import { CONFIG, VISIONS } from '../data/gameConfig';
import { actors } from '../logic/game';
import type { ParkState } from '../logic/types';

/** Before the first turn: keep one of two secret visions. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();
const dealt = computed(() => props.G.players[props.me].visionsDealt);
const textOf = (name: string) => VISIONS.find((v) => v.name === name)?.text;
</script>

<template>
	<section class="space-y-3 rounded-lg border border-fuchsia-600/60 bg-slate-900 p-4">
		<h2 class="text-lg font-bold text-fuchsia-200">Choose your secret vision</h2>
		<template v-if="actors(G).includes(me)">
			<p class="text-sm text-slate-300">Achieve it on the morning of the Grand Opening for {{ CONFIG.visionRating }} rating. The other card goes back in the box.</p>
			<div class="grid gap-2 sm:grid-cols-2">
				<button v-for="v in dealt" :key="v" type="button" class="btn-quiet p-3 text-left" @click="emit('act', 'keepVision', v)">
					<strong class="block">{{ v }}</strong><span class="text-sm text-slate-300">{{ textOf(v) }}</span>
				</button>
			</div>
		</template>
		<p v-else class="text-sm text-slate-300">You kept {{ G.players[me].vision }}. Waiting for {{ actors(G).map(nameOf).join(', ') }}.</p>
	</section>
</template>
