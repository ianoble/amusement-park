<script setup lang="ts">
import { computed } from 'vue';
import { RIDES } from '../data/gameConfig';
import { pathPiece, shapeCells } from '../logic/park';
import { TYPE_HEX } from './theme';

/** A small picture of a ride's (or a path piece's) footprint, drawn to a shared scale. */
const props = withDefaults(defineProps<{ ride: string; rotation?: number; flipped?: boolean; cell?: number }>(), { rotation: 0, flipped: false, cell: 7 });
const cells = computed(() => shapeCells((RIDES[props.ride] ?? pathPiece(props.ride)).shape, props.rotation, props.flipped));
const rows = computed(() => Math.max(...cells.value.map(([r]) => r)) + 1);
const cols = computed(() => Math.max(...cells.value.map(([, c]) => c)) + 1);
</script>

<template>
	<svg :width="cols * cell" :height="rows * cell" :viewBox="`0 0 ${cols} ${rows}`" aria-hidden="true">
		<rect v-for="[r, c] in cells" :key="`${r},${c}`" :x="c + 0.05" :y="r + 0.05" width="0.9" height="0.9" rx="0.12" :fill="RIDES[ride] ? TYPE_HEX[RIDES[ride].type] : '#d6c39a'" />
	</svg>
</template>
