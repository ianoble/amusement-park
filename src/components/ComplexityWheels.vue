<script setup lang="ts">
import { MAX_COMPLEXITY } from '../data/gameConfig';

/** How tricky a map or vision is, as a row of small Ferris wheels. */
const { max = MAX_COMPLEXITY, label = 'Complexity' } = defineProps<{ rating: number; max?: number; label?: string }>();
const SPOKES = [0, 45, 90, 135];
</script>

<template>
	<span class="inline-flex gap-0.5 align-middle" role="img" :aria-label="`${label} ${rating} of ${max}`" :title="`${label} ${rating} of ${max}`">
		<svg v-for="i in max" :key="i" viewBox="-10 -10 20 20" width="16" height="16" fill="none" stroke="#fcd34d" stroke-width="1.6" stroke-linecap="round" :opacity="i <= rating ? 1 : 0.2" aria-hidden="true">
			<path d="M0 0L-5 9M0 0L5 9" />
			<circle r="6.5" />
			<path v-for="a in SPOKES" :key="a" d="M-6.5 0H6.5" stroke-width="0.9" :transform="`rotate(${a})`" />
			<template v-for="a in SPOKES" :key="`c${a}`"><circle v-for="s in [-6.5, 6.5]" :key="s" :cx="s" r="1.3" fill="#fcd34d" stroke="none" :transform="`rotate(${a})`" /></template>
		</svg>
	</span>
</template>
