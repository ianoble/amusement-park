<script setup lang="ts">
import { IconBalloon, IconBrush, IconBus, IconCamera, IconCoins, IconConfetti, IconIceCream, IconMasksTheater, IconMoonStars, IconRadio, IconShip, IconSpeakerphone, IconStar, IconTicket, IconTrain, IconVideo, IconWash } from '@tabler/icons-vue';
import type { Component } from 'vue';
import type { HeadlinerId, SeasonJobId } from '../data/gameConfig';

/** A job or Headliner as a card, like the printed ones. */
defineProps<{ id: SeasonJobId | HeadlinerId; name: string; weeks: number; cost?: number; text: string; pays?: number | null; problem?: string | null; action: string; label: string; disabled: boolean; open?: boolean; night?: boolean }>();
defineEmits<{ choose: [] }>();
const ICONS: Record<SeasonJobId | HeadlinerId, Component> = {
	trip: IconBus, clean: IconWash, late: IconMoonStars, paint: IconBrush, radio: IconRadio, balloons: IconBalloon,
	crew: IconVideo, celebrity: IconStar, barge: IconShip, train: IconTrain, parade: IconConfetti, food: IconIceCream, performers: IconMasksTheater, photos: IconCamera, sponsor: IconCoins, posters: IconSpeakerphone, tickets: IconTicket,
};
</script>

<template>
	<article class="flex min-w-0 flex-col overflow-hidden rounded-xl border-2 bg-[#fff3dc] text-slate-900 shadow-lg shadow-black/40 transition" :class="[open ? 'border-amber-300 ring-2 ring-amber-300' : 'border-slate-950', !disabled && 'hover:-translate-y-0.5']">
		<div class="relative flex h-16 items-center justify-center" :class="night ? 'night text-amber-200' : 'day text-slate-900'">
			<component :is="ICONS[id]" class="size-9" stroke-width="1.75" aria-hidden="true" />
			<span class="absolute top-1 left-1 rounded bg-[#fff3dc] px-1 text-[11px] font-bold text-slate-900">{{ weeks }} wk</span>
			<span v-if="cost != null" class="absolute top-1 right-1 rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-slate-900">{{ cost ? `$${cost}` : 'Free' }}</span>
		</div>
		<h4 class="bg-slate-900 px-1 py-1 text-center text-xs leading-tight font-bold text-[#fff3dc]">{{ name }}</h4>
		<div class="flex flex-1 flex-col gap-1 p-1.5 text-xs leading-snug">
			<p>{{ text }}.</p>
			<p v-if="pays != null" class="font-bold text-emerald-800">${{ pays }} now</p>
			<p v-if="problem" class="mt-auto font-semibold text-red-800">{{ problem }}</p>
		</div>
		<button type="button" class="m-1.5 mt-0 cursor-pointer rounded-lg bg-slate-900 px-1 py-1.5 text-xs font-bold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-35" :aria-label="label" :aria-expanded="open" :disabled="disabled" @click="$emit('choose')">{{ action }}</button>
	</article>
</template>

<style scoped>
.day {
	background: repeating-conic-gradient(from 8deg at 50% 60%, #9ed0b0 0 15deg, #b4dfc4 15deg 30deg);
}
.night {
	background: repeating-conic-gradient(from 8deg at 50% 60%, #28406f 0 15deg, #34508a 15deg 30deg);
}
</style>
