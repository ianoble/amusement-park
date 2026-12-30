<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { IconX } from '@tabler/icons-vue';
import { CONFIG, HEADLINERS } from '../data/gameConfig';
import { countGuests, listGuests, openSeats } from '../logic/guests';
import { mapOf } from '../logic/park';
import type { ParkState } from '../logic/types';
import GuestDots from './GuestDots.vue';
import Mascot from './Mascot.vue';
import ParkGrid from './ParkGrid.vue';
import type { Park } from './theme';

/** A look over the fence: one rival's park, opened from the eye next to their name. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string; parkOf: (s: string) => Park; styleFor: (s: string) => { name: string; text: string } | null | undefined }>();
/** Whose park is showing. Null closes it. */
const seat = defineModel<string | null>({ required: true });

const dialog = ref<HTMLDialogElement>();
const o = computed(() => props.G.players[seat.value!]);
const park = computed(() => props.parkOf(seat.value!));
const rivals = computed(() => Object.keys(props.G.players).filter((id) => id !== props.me));
onMounted(() => dialog.value?.showModal());
</script>

<template>
	<dialog ref="dialog" class="m-auto max-h-[94dvh] w-[min(96vw,44rem,calc(94dvh-9rem))] min-w-[min(96vw,22rem)] overflow-y-auto rounded-xl border border-slate-600 bg-slate-900 p-0 text-slate-100 backdrop:bg-slate-950/75" aria-labelledby="rival-title" @close="seat = null" @click.self="dialog?.close()">
		<div v-if="o" class="space-y-3 p-4 max-lg:p-3">
			<div class="flex items-center gap-3 max-sm:flex-wrap">
				<Mascot :animal="park.mascot" :token="park.hex" class="size-11 shrink-0" />
				<div class="min-w-0 flex-1 leading-tight">
					<h2 id="rival-title" class="truncate text-lg font-bold" :style="{ color: park.hex }">{{ park.name }}</h2>
					<p class="text-sm text-slate-300">{{ nameOf(o.id) }}<template v-if="styleFor(o.id)">. {{ styleFor(o.id)!.name }}: {{ styleFor(o.id)!.text }}.</template></p>
				</div>
				<div v-if="rivals.length > 1" class="flex gap-1 max-sm:order-last max-sm:w-full max-sm:gap-2" role="group" aria-label="Look at another park">
					<button v-for="id in rivals" :key="id" type="button" class="cursor-pointer rounded-lg border-2 p-0.5 hover:bg-slate-700" :class="id === seat ? 'border-amber-300' : 'border-transparent'" :aria-label="`${nameOf(id)}'s park`" :aria-pressed="id === seat" :title="nameOf(id)" @click="seat = id"><Mascot :animal="parkOf(id).mascot" :token="parkOf(id).hex" class="size-7" /></button>
				</div>
				<button type="button" class="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700 hover:text-white" aria-label="Close" @click="dialog?.close()"><IconX class="size-6" aria-hidden="true" /></button>
			</div>
			<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
				<span>Rating {{ o.rating }}</span>
				<span>Seats {{ openSeats(o) }}</span>
				<span v-if="G.stage !== 'over'">Line {{ countGuests(o.line) }} <GuestDots :guests="listGuests(o.line)" :size="16" /></span>
				<span v-if="o.cash != null">Cash ${{ o.cash }}</span>
				<span v-else-if="G.stage !== 'setup'" class="text-slate-400" title="Their money is hidden until the Grand Opening">Cash hidden</span>
				<span v-if="o.map && o.map !== 'Standard'" class="text-sky-200" :title="mapOf(o).text">{{ o.map }}</span>
				<span v-if="o.jobCards?.length" class="text-slate-300">{{ o.jobCards.length }} of {{ CONFIG.jobsPerSeason }} jobs</span>
				<span v-if="o.jobs.length" class="text-sky-200">Headliners: {{ o.jobs.map((id) => HEADLINERS.find((j) => j.id === id)!.name).join(', ') }}</span>
			</div>
			<p v-if="o.held.length" class="text-sm text-slate-300">Waiting to be placed: {{ o.held.join(', ') }}</p>
			<ParkGrid :key="o.id" :label="`${nameOf(o.id)}'s park`" :player="o" />
		</div>
	</dialog>
</template>
