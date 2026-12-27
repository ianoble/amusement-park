<script setup lang="ts">
import { computed, ref } from 'vue';
import { CONFIG, type GuestType } from '../data/gameConfig';
import { overLimit } from '../logic/game';
import { listGuests } from '../logic/guests';
import type { ParkState } from '../logic/types';
import GuestDots from './GuestDots.vue';

/** The line is too long: choose who goes back in the bag. */
const props = defineProps<{ G: ParkState; me: string }>();
const emit = defineEmits<{ act: [name: string, ...args: unknown[]] }>();
const guests = computed(() => listGuests(props.G.players[props.me].line));
const over = computed(() => overLimit(props.G.players[props.me]));
const picked = ref<number[]>([]);
function toggle(i: number) {
	if (picked.value.includes(i)) picked.value = picked.value.filter((x) => x !== i);
	else picked.value = [...picked.value, i].slice(-over.value);
}
const back = computed<GuestType[]>(() => picked.value.map((i) => guests.value[i]));
</script>

<template>
	<section class="space-y-3 rounded-lg border border-amber-600/60 bg-slate-900 p-4">
		<h2 class="text-lg font-bold text-amber-200">Your line is too long</h2>
		<p class="text-sm text-slate-300">It holds {{ CONFIG.lineLimit }} guests. Choose {{ over }} to put back in the bag.</p>
		<div class="flex flex-wrap gap-2">
			<button v-for="(t, i) in guests" :key="i" type="button" class="rounded-lg border p-1.5" :class="picked.includes(i) ? 'border-red-400 bg-red-950/60' : 'border-slate-700'" :aria-pressed="picked.includes(i)" :aria-label="`Put back ${t}`" @click="toggle(i)"><GuestDots :guests="[t]" :size="26" /></button>
		</div>
		<button type="button" class="btn" :disabled="back.length !== over" @click="emit('act', 'returnGuests', back)">Put back</button>
	</section>
</template>
