<script setup lang="ts">
import { computed } from 'vue';
import { IconEye } from '@tabler/icons-vue';
import type { ParkState } from '../logic/types';
import Mascot from './Mascot.vue';
import type { Park } from './theme';

/** Every park's rating and week at a glance. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string; parkOf: (s: string) => Park; acting: string[]; canLook: boolean }>();
defineEmits<{ look: [seat: string] }>();
const players = computed(() => Object.values(props.G.players));
</script>

<template>
	<section class="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
		<h2 class="mb-1 flex justify-between text-sm font-semibold text-slate-300">Parks<span class="text-xs font-normal text-slate-400">Rating</span></h2>
		<ul class="space-y-0.5">
			<li v-for="p in players" :key="p.id" class="flex items-center gap-2 rounded-lg border px-1.5 py-0.5" :class="acting.includes(p.id) ? 'border-slate-500 bg-slate-800' : 'border-transparent'">
				<Mascot :animal="parkOf(p.id).mascot" :token="parkOf(p.id).hex" class="size-7 shrink-0" />
				<span class="min-w-0 flex-1 leading-tight">
					<span class="block truncate text-sm font-semibold">{{ p.id === me ? 'You' : nameOf(p.id) }}</span>
					<span class="block text-xs text-slate-400">{{ acting.includes(p.id) ? 'To play, week' : 'Week' }} {{ p.week }}</span>
				</span>
				<button v-if="p.id !== me && canLook" type="button" class="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700 hover:text-white max-lg:size-11" :aria-label="`Look at ${nameOf(p.id)}'s park`" title="Look at this park" @click="$emit('look', p.id)"><IconEye class="size-5" aria-hidden="true" /></button>
				<span :key="p.rating" class="score relative flex size-9 shrink-0 items-center justify-center" role="img" :aria-label="`${p.rating} rating`">
					<svg viewBox="0 0 24 24" class="absolute inset-0 text-amber-400" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z" /></svg>
					<strong class="relative text-sm text-slate-950 tabular-nums">{{ p.rating }}</strong>
				</span>
			</li>
		</ul>
	</section>
</template>

<style scoped>
/* A changed rating pops. */
@media (prefers-reduced-motion: no-preference) {
	.score {
		animation: pop 0.45s ease-out;
	}
}
@keyframes pop {
	40% {
		transform: scale(1.35);
	}
}
</style>
