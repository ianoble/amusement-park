<script setup lang="ts">
import type { PlayerColor } from '../logic/types';
import Mascot from './Mascot.vue';
import { PARKS } from './theme';

/** Choose a park: its color, mascot, name and slogan. They all play the same. */
defineProps<{ parks: PlayerColor[] }>();
const picked = defineModel<PlayerColor>({ required: true });
</script>

<template>
	<div class="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2" role="group" aria-label="Choose your park">
		<button
			v-for="c in parks"
			:key="c"
			type="button"
			class="flex items-center gap-1.5 rounded-lg border-2 bg-slate-900 p-1.5 sm:gap-2 sm:p-2 text-left transition-colors"
			:class="picked === c ? 'border-white' : 'border-slate-700 hover:border-slate-500'"
			:aria-pressed="picked === c"
			@click="picked = c"
		>
			<Mascot :animal="PARKS[c].mascot" :token="PARKS[c].hex" class="size-8 shrink-0 sm:size-10" />
			<span class="min-w-0 leading-tight">
				<span class="block text-[13px] font-semibold sm:text-sm" :style="{ color: PARKS[c].hex }">{{ PARKS[c].name }}</span>
				<span class="block text-xs text-slate-400">{{ PARKS[c].slogan }}</span>
			</span>
		</button>
	</div>
</template>
