<script setup lang="ts">
import { computed } from 'vue';
import { RIDES, STALL_CASH } from '../data/gameConfig';
import { TYPE_HEX } from './theme';

/** A ride's name, type and numbers in one compact block. */
const props = defineProps<{ ride: string }>();
const def = computed(() => RIDES[props.ride]);
</script>

<template>
	<span class="block min-w-0">
		<span class="flex flex-wrap items-baseline gap-x-2">
			<span class="font-semibold">{{ ride }}</span>
			<span class="text-xs font-medium" :style="{ color: TYPE_HEX[def.type] }">{{ def.type }}</span>
		</span>
		<span class="block text-xs text-slate-400">
			{{ def.weeks }} wk · <template v-if="def.type === 'Stall'"><span class="text-emerald-300">${{ STALL_CASH }} per open ride beside it</span></template><template v-else-if="def.type === 'Scenery'"><span v-if="def.rating" class="text-amber-300">{{ def.rating }} rating</span><span v-else class="text-emerald-300">${{ def.income }} each preview day</span></template><template v-else><span class="text-emerald-300">${{ def.income }} income</span> · <span class="text-amber-300">{{ def.rating }} rating</span> · {{ def.seats }} seat{{ def.seats === 1 ? '' : 's' }}</template>
		</span>
		<span v-if="def.quirk" class="block text-xs text-sky-300">{{ def.quirk }}</span>
	</span>
</template>
