<script setup lang="ts">
import { computed } from 'vue';
import { RIDES } from '../data/gameConfig';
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
			{{ def.weeks }} wk · <span class="text-emerald-300">${{ def.income }} income</span> · <span class="text-amber-300">{{ def.rating }} rating</span>
		</span>
		<span v-if="def.quirk" class="block text-xs" :class="def.quirkInactive ? 'text-slate-500' : 'text-sky-300'">{{ def.quirk }}{{ def.quirkInactive ? ' (not in this version)' : '' }}</span>
	</span>
</template>
