<script setup lang="ts">
import { computed } from 'vue';
import { qualifiedShows, showDef } from '../logic/game';
import { openRides } from '../logic/park';
import type { ParkState } from '../logic/types';
import Mascot from './Mascot.vue';
import { TYPE_HEX, type Park } from './theme';

/** Which park can bid on each Grand Opening show so far. */
const props = defineProps<{ G: ParkState; nameOf: (s: string) => string; parkOf: (s: string) => Park }>();
const players = computed(() => Object.values(props.G.players));
</script>

<template>
	<section class="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
		<table class="w-full text-sm">
			<thead>
				<tr>
					<th scope="col" class="pb-1 text-left font-semibold text-slate-300">Shows</th>
					<th v-for="p in players" :key="p.id" scope="col" class="w-7 pb-1" :title="nameOf(p.id)"><Mascot :animal="parkOf(p.id).mascot" :token="parkOf(p.id).hex" class="mx-auto size-5" /><span class="sr-only">{{ nameOf(p.id) }}</span></th>
				</tr>
			</thead>
			<tbody>
				<tr v-for="s in G.shows" :key="s" class="border-t border-slate-800">
					<th scope="row" class="py-1 pr-1 text-left font-normal leading-tight">{{ s }}<span class="block text-xs text-slate-400">Needs {{ showDef(s).needed }} open <span :style="{ color: TYPE_HEX[showDef(s).type] }">{{ showDef(s).type }}</span></span></th>
					<td v-for="p in players" :key="p.id" class="text-center tabular-nums" :class="qualifiedShows(G, p.id).includes(s) ? 'font-bold text-emerald-300' : 'text-slate-400'" :title="qualifiedShows(G, p.id).includes(s) ? `${nameOf(p.id)} can bid` : undefined">{{ openRides(p, showDef(s).type) }}<span v-if="qualifiedShows(G, p.id).includes(s)" class="block text-[10px] leading-none">✓</span></td>
				</tr>
			</tbody>
		</table>
	</section>
</template>
