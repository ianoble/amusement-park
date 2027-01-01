<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { ParkState } from '../logic/types';
import Mascot from './Mascot.vue';
import type { Park } from './theme';

/** The start of the Grand Opening: everyone's gates count down, swing open and show their money. */
const props = defineProps<{ G: ParkState; me: string; nameOf: (s: string) => string; parkOf: (s: string) => Park }>();
const emit = defineEmits<{ done: [] }>();

const mine = computed(() => props.parkOf(props.me));
const BEAT = 900;
const dialog = ref<HTMLDialogElement>();
/** Counts down from 3. The gates are open at 0. */
const count = ref(3);
const open = computed(() => count.value === 0);
/** Money when the gates opened: it changes as soon as anyone seats their guests. */
const money = Object.values(props.G.players).map((p) => ({ id: p.id, cash: p.cash }));

let timer: ReturnType<typeof setTimeout> | undefined;
function tick() {
	timer = setTimeout(() => {
		count.value--;
		if (count.value) tick();
	}, BEAT);
}
/** Don't let it play to a tab nobody is looking at. */
function begin() {
	if (document.hidden) return;
	document.removeEventListener('visibilitychange', begin);
	tick();
}
onMounted(() => {
	dialog.value?.showModal();
	document.addEventListener('visibilitychange', begin);
	begin();
});
onUnmounted(() => {
	clearTimeout(timer);
	document.removeEventListener('visibilitychange', begin);
});
</script>

<template>
	<dialog ref="dialog" class="gates" aria-labelledby="gates-title" @close="emit('done')">
		<div class="flex min-h-full flex-col items-center justify-center gap-4 p-4">
			<h2 id="gates-title" class="text-center text-3xl font-black text-amber-300 sm:text-4xl">The Grand Opening</h2>
			<div class="frame" :class="{ open }">
				<div class="inside">
					<h3 class="text-lg font-bold">Everyone's money</h3>
					<ul class="w-full max-w-72 space-y-1">
						<li v-for="p in money" :key="p.id" class="flex justify-between gap-3 rounded-lg bg-white/80 px-3 py-1.5 font-semibold">
							<span class="flex min-w-0 items-center gap-2"><Mascot :animal="parkOf(p.id).mascot" :token="parkOf(p.id).hex" class="size-9 shrink-0" /><span class="min-w-0 leading-tight"><span class="block truncate">{{ parkOf(p.id).name }}</span><span v-if="nameOf(p.id) !== parkOf(p.id).name" class="block truncate text-xs font-normal">{{ nameOf(p.id) }}{{ p.id === me && nameOf(p.id) !== 'You' ? ' (you)' : '' }}</span></span></span>
							<span v-if="open" class="tabular-nums">${{ p.cash }}</span>
						</li>
					</ul>
					<p class="text-center text-sm">Visions stay secret until last light.</p>
				</div>
				<div v-for="(side, i) in ['left', 'right']" :key="side" class="door" :class="side" :style="{ '--paint': mine.hex }">
					<Mascot :animal="mine.mascot" :token="mine.hex" class="size-16" />
					<span class="sign">{{ mine.doors[i] }}</span>
				</div>
				<p v-if="!open" :key="count" class="count" aria-hidden="true">{{ count }}</p>
			</div>
			<p class="text-center text-xl font-bold text-white" role="status">{{ open ? `${mine.name} is open. ${mine.slogan}` : 'Get ready to open your gates…' }}</p>
			<button type="button" class="btn px-6 py-2 text-base" @click="dialog?.close()">{{ open ? 'Let the guests in' : 'Skip' }}</button>
		</div>
	</dialog>
</template>

<style scoped>
.gates {
	width: 100vw;
	height: 100dvh;
	max-width: none;
	max-height: none;
	overflow-y: auto;
	background: linear-gradient(#0f172a, #4c1d95 60%, #be185d);
	color: #0f172a;
}
.frame {
	position: relative;
	width: min(92vw, 34rem);
	min-height: 20rem;
	border: 0.6rem solid #f59e0b;
	border-radius: 9rem 9rem 0.5rem 0.5rem;
	overflow: hidden;
	perspective: 70rem;
	background: linear-gradient(#7dd3fc, #fef3c7 65%, #86efac 65%);
}
.inside {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 0.6rem;
	min-height: 20rem;
	padding: 3rem 1.5rem 1rem;
}
.door {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: space-between;
	padding-block: 2.5rem 1.5rem;
	backface-visibility: hidden;
	position: absolute;
	inset-block: 0;
	width: 50%;
	border: 0.35rem solid #1e293b;
	background: repeating-linear-gradient(90deg, var(--paint) 0 1.4rem, #fff7ed 1.4rem 2.8rem);
	transition: transform 1.3s cubic-bezier(0.5, 0, 0.2, 1);
}
.sign {
	padding: 0.2rem 0.6rem;
	border: 0.2rem solid #f59e0b;
	border-radius: 0.4rem;
	background: #1e293b;
	color: #ffe9c4;
	font-size: clamp(1rem, 5vw, 1.7rem);
	font-weight: 900;
	text-align: center;
	text-transform: uppercase;
}
.left {
	left: 0;
	transform-origin: left;
}
.right {
	right: 0;
	transform-origin: right;
}
.open .left {
	transform: rotateY(-102deg);
}
.open .right {
	transform: rotateY(102deg);
}
.count {
	position: absolute;
	top: 50%;
	left: 50%;
	display: grid;
	place-items: center;
	width: 8rem;
	height: 8rem;
	margin: -4rem 0 0 -4rem;
	border: 0.4rem solid #1e293b;
	border-radius: 50%;
	background: #fbbf24;
	font-size: 5rem;
	font-weight: 900;
	animation: pop 0.35s ease-out;
}
@keyframes pop {
	from {
		transform: scale(1.5);
		opacity: 0;
	}
}
@media (prefers-reduced-motion: reduce) {
	.door {
		transition: none;
	}
	.count {
		animation: none;
	}
}
</style>
