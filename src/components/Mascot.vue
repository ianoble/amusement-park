<script setup lang="ts">
import type { Animal } from './theme';

/** A mascot's head. Stand-in art until the illustrator's characters exist. */
defineProps<{ animal: Animal; /** Its park's color, as a round token behind the head. */ token?: string }>();
const INK = '#14213d';
const SPIKES = Array.from({ length: 26 }, (_, i) => {
	const a = (i * Math.PI) / 13;
	const r = i % 2 ? 33 : 45;
	return `${(50 + r * Math.sin(a)).toFixed(1)},${(50 - r * Math.cos(a)).toFixed(1)}`;
}).join(' ');
</script>

<template>
	<svg viewBox="0 0 100 100" aria-hidden="true">
		<circle v-if="token" cx="50" cy="50" r="47" :fill="token" :stroke="INK" stroke-width="5" />
		<g :transform="token ? 'translate(13 13) scale(0.74)' : undefined" :stroke="INK" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
			<template v-if="animal === 'bear'">
				<circle cx="22" cy="28" r="15" fill="#a8662f" /><circle cx="78" cy="28" r="15" fill="#a8662f" />
				<circle cx="50" cy="55" r="38" fill="#a8662f" /><ellipse cx="50" cy="70" rx="17" ry="13" fill="#ffe9c4" stroke="none" />
			</template>
			<template v-else-if="animal === 'rabbit'">
				<ellipse cx="35" cy="24" rx="11" ry="24" fill="#fff" /><ellipse cx="65" cy="24" rx="11" ry="24" fill="#fff" />
				<path d="M35 14v18M65 14v18" stroke="#f9a8c4" stroke-width="7" /><circle cx="50" cy="64" r="32" fill="#fff" />
			</template>
			<template v-else-if="animal === 'hedgehog'">
				<polygon :points="SPIKES" fill="#7a4a2c" /><ellipse cx="50" cy="62" rx="29" ry="27" fill="#f3d2a2" />
			</template>
			<template v-else-if="animal === 'goose'">
				<path d="M30 97V38a24 24 0 0 1 48 0V52q-14 8 -16 45Z" fill="#fff" /><path d="M74 28L98 42L75 50Z" fill="#f28a26" />
			</template>
			<template v-else-if="animal === 'flamingo'">
				<path d="M20 97C2 66 58 66 40 40A22 22 0 1 1 80 30L76 48Q54 46 58 62Q62 80 48 97Z" fill="#f98bb4" /><path d="M76 24Q98 28 90 56Q84 46 73 46Z" :fill="INK" />
			</template>
			<template v-else-if="animal === 'octopus'">
				<path d="M14 90Q22 74 16 52A34 40 0 0 1 84 52Q78 74 86 90Q74 98 68 82Q64 98 56 84Q50 98 44 84Q36 98 32 82Q26 98 14 90Z" fill="#a7f0e4" />
			</template>
			<template v-else-if="animal === 'beaver'">
				<circle cx="24" cy="26" r="10" fill="#7a4a2c" /><circle cx="76" cy="26" r="10" fill="#7a4a2c" />
				<circle cx="50" cy="54" r="37" fill="#7a4a2c" /><path d="M41 74h18v17h-18zM50 74v17" fill="#fff" stroke-width="4" /><ellipse cx="50" cy="69" rx="21" ry="11" fill="#dcae7c" stroke="none" />
			</template>
			<template v-else>
				<path d="M16 46L18 12L42 24ZM84 46L82 12L58 24Z" fill="#8a94a6" /><path d="M50 18C84 18 98 52 84 70Q70 90 50 92Q30 90 16 70C2 52 16 18 50 18Z" fill="#cfd6e1" />
				<ellipse cx="33" cy="52" rx="17" ry="12" :fill="INK" stroke="none" transform="rotate(-18 33 52)" /><ellipse cx="67" cy="52" rx="17" ry="12" :fill="INK" stroke="none" transform="rotate(18 67 52)" />
			</template>
			<!-- the face -->
			<circle v-if="animal === 'goose'" cx="58" cy="34" r="5" :fill="INK" stroke="none" />
			<circle v-else-if="animal === 'flamingo'" cx="63" cy="31" r="5" :fill="INK" stroke="none" />
			<template v-else>
				<circle v-for="x in [35, 65]" :key="x" :cx="x" cy="52" r="5.5" :fill="animal === 'raccoon' || animal === 'beaver' || animal === 'bear' ? '#fff' : INK" stroke="none" />
				<ellipse cx="50" cy="65" rx="6.5" ry="4.5" :fill="INK" stroke="none" />
				<path v-if="animal !== 'beaver'" d="M41 74q9 8 18 0" fill="none" stroke-width="4" />
			</template>
		</g>
	</svg>
</template>
