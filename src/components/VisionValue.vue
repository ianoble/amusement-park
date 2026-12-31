<script setup lang="ts">
import ComplexityWheels from './ComplexityWheels.vue';
import { MAX_DIFFICULTY, ratingOf, type Vision } from '../data/gameConfig';

/** How hard a vision is, and what it scores. */
defineProps<{ vision: Vision }>();
</script>

<template>
	<span class="inline-flex items-center gap-1.5 whitespace-nowrap align-middle"><ComplexityWheels :rating="vision.difficulty" :max="MAX_DIFFICULTY" label="Difficulty" /><strong class="text-amber-300">{{ ratingOf(vision) }} rating</strong></span>
</template>
