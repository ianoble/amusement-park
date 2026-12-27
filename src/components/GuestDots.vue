<script setup lang="ts">
import type { GuestType } from '../data/gameConfig';
import { TYPE_HEX } from './theme';

/** Guests as colored discs with their initial, so color isn't the only cue. */
withDefaults(defineProps<{ guests: GuestType[]; empty?: number; size?: number }>(), { empty: 0, size: 20 });
</script>

<template>
	<span class="inline-flex flex-wrap items-center gap-1 align-middle">
		<span v-for="(t, i) in guests" :key="i" class="inline-flex items-center justify-center rounded-full font-bold text-slate-950" :style="{ background: TYPE_HEX[t], width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.55}px` }" :title="t" role="img" :aria-label="t">{{ t[0] }}</span>
		<span v-for="i in empty" :key="`e${i}`" class="inline-block rounded-full border border-dashed border-slate-500" :style="{ width: `${size}px`, height: `${size}px` }" role="img" aria-label="Empty seat" />
	</span>
</template>
