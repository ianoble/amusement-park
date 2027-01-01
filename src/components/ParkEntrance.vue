<script setup lang="ts">
import Mascot from './Mascot.vue';
import type { Animal } from './theme';
import { TYPE_HEX } from './theme';

/** The top of the lobby: the park at sunset, its sign, and the mascots peeking over the awning. Stand-in art, like the mascots. */
defineProps<{ title: string }>();

const MASCOTS: Animal[] = ['bear', 'rabbit', 'hedgehog', 'goose'];
const LIGHTS = [TYPE_HEX.Family, TYPE_HEX.Water, TYPE_HEX.Charm, TYPE_HEX.Thrill];

const WHEEL = { x: 540, y: 128, r: 96 };
const CABINS = Array.from({ length: 12 }, (_, i) => {
	const a = (i * Math.PI) / 6;
	return { x: WHEEL.x + WHEEL.r * Math.cos(a), y: WHEEL.y + WHEEL.r * Math.sin(a), color: LIGHTS[i % 4] };
});

/** Three hills, each lower than the last. */
const hill = (x: number) => {
	const t = (x - 940) / 600;
	return 225 - 170 * (1 - 0.5 * t) * Math.sin(Math.PI * 3 * t) ** 2;
};
const along = (step: number) => Array.from({ length: 600 / step + 1 }, (_, i) => 940 + i * step);
const TRACK = along(5).map((x) => `${x},${hill(x).toFixed(1)}`).join(' ');
const POSTS = along(20).map((x) => `M${x} 260V${hill(x).toFixed(1)}`).join('');
const TRAIN = [1028, 1044, 1060].map((x) => ({ x, y: hill(x) }));
</script>

<template>
	<header class="entrance">
		<svg class="skyline" viewBox="0 0 1600 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
			<g fill="#2e1065" stroke="#2e1065" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
				<!-- big top, and another past each edge for very wide screens -->
				<path v-for="x in [-420, 1520]" :key="x" :transform="`translate(${x} 78) scale(0.7)`" d="M110 260V190Q190 165 240 105Q290 165 370 190V260Z" />
				<path d="M110 260V190Q190 165 240 105Q290 165 370 190V260Z" /><path d="M240 105V72l30 10-30 10" />
				<!-- drop tower -->
				<path d="M408 260V46h14V260Z" /><path d="M396 96h38v20h-38Z" />
				<!-- Ferris wheel -->
				<path :d="`M${WHEEL.x} ${WHEEL.y}L${WHEEL.x - 55} 260M${WHEEL.x} ${WHEEL.y}L${WHEEL.x + 55} 260`" stroke-width="9" />
				<g class="wheel" :style="{ transformOrigin: `${WHEEL.x}px ${WHEEL.y}px` }">
					<circle :cx="WHEEL.x" :cy="WHEEL.y" :r="WHEEL.r" fill="none" stroke-width="6" />
					<path :d="CABINS.map((c) => `M${WHEEL.x} ${WHEEL.y}L${c.x} ${c.y}`).join('')" stroke-width="3" />
					<circle v-for="(c, i) in CABINS" :key="i" :cx="c.x" :cy="c.y" r="9" :fill="c.color" stroke-width="3" />
				</g>
				<!-- coaster -->
				<path :d="POSTS" stroke-width="3" /><polyline :points="TRACK" fill="none" stroke-width="8" />
				<circle v-for="(c, i) in TRAIN" :key="`t${i}`" :cx="c.x" :cy="c.y - 9" r="8" :fill="LIGHTS[i]" stroke-width="3" />
			</g>
		</svg>

		<nav class="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-x-3 gap-y-2 px-4 pt-4 sm:justify-end sm:px-6"><slot /></nav>

		<h1 class="sign">{{ title }}</h1>

		<div class="crowd" aria-hidden="true"><Mascot v-for="m in MASCOTS" :key="m" :animal="m" class="size-14 sm:size-18" /></div>
		<div class="awning" />
	</header>
</template>

<style scoped>
.entrance {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: center;
	overflow: hidden;
	background: linear-gradient(#0f172a, #4c1d95 50%, #be185d 85%, #f59e0b);
	/* The page shows through between the scallops of the awning. */
	padding-bottom: 1.25rem;
}
.entrance::after {
	content: '';
	position: absolute;
	inset: auto 0 0;
	height: 1.25rem;
	background: var(--color-slate-950);
}
.skyline {
	position: absolute;
	bottom: 2.5rem;
	width: min(100%, 87rem);
	height: 8.5rem;
	overflow: visible;
}
.sign {
	position: relative;
	margin-top: 1.25rem;
	padding: 0.5rem 1.6rem;
	border: 0.7rem solid #f59e0b;
	border-radius: 1.1rem;
	/* the bulbs */
	outline: 0.28rem dotted #fff7d6;
	outline-offset: -0.5rem;
	background: #1e293b;
	box-shadow: 0 0.4rem 2rem #0008;
	color: #ffe9c4;
	font-size: clamp(1.9rem, 8vw, 3.25rem);
	font-weight: 900;
	line-height: 1.1;
	letter-spacing: 0.04em;
	text-align: center;
	text-transform: uppercase;
}
.crowd {
	position: relative;
	display: flex;
	gap: clamp(0.75rem, 4vw, 2.5rem);
	margin: 1rem 0 -0.9rem;
}
.awning {
	--w: 2.5rem;
	position: relative;
	z-index: 1;
	width: 100%;
	height: 2.5rem;
	margin-bottom: -1.25rem;
	background: linear-gradient(#0000 60%, #0003), repeating-linear-gradient(90deg, #dc2f3c 0 var(--w), #fff7ed var(--w) calc(2 * var(--w)));
	mask:
		linear-gradient(#000 0 0) top / 100% calc(100% - var(--w) / 2 + 0.5px) no-repeat,
		radial-gradient(circle at 50% 0, #000 calc(var(--w) / 2 - 0.5px), #0000 calc(var(--w) / 2)) 0 100% / var(--w) calc(var(--w) / 2) repeat-x;
}
.wheel {
	animation: turn 90s linear infinite;
}
@keyframes turn {
	to {
		transform: rotate(1turn);
	}
}
@media (prefers-reduced-motion: reduce) {
	.wheel {
		animation: none;
	}
}
</style>
