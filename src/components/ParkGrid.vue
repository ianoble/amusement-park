<script setup lang="ts">
import { computed } from 'vue';
import { CONFIG, RIDES } from '../data/gameConfig';
import { cellKey, connectedPaths, isGate, lockedRows } from '../logic/park';
import type { Cell, PlacedRide, PlayerState } from '../logic/types';
import { TYPE_HEX } from './theme';

/** One player's park. With `interactive`, squares report hover and clicks for placement. */
const props = defineProps<{ player: PlayerState; interactive?: boolean; ghost?: Cell[]; ghostOk?: boolean; ghostColor?: string; label: string }>();
const emit = defineEmits<{ hover: [r: number, c: number]; pick: [r: number, c: number] }>();

const { gridRows: ROWS, gridCols: COLS } = CONFIG;
const locked = computed(() => lockedRows(props.player));
const squares = Array.from({ length: ROWS * COLS }, (_, i): Cell => [Math.floor(i / COLS), i % COLS]);
const connected = computed(() => connectedPaths(props.player));

/** Outline of a piece: every edge that isn't shared with itself. */
function outline(cells: Cell[]): string {
	const own = new Set(cells.map((c) => cellKey(...c)));
	const d: string[] = [];
	for (const [r, c] of cells) {
		if (!own.has(cellKey(r - 1, c))) d.push(`M${c} ${r}h1`);
		if (!own.has(cellKey(r + 1, c))) d.push(`M${c} ${r + 1}h1`);
		if (!own.has(cellKey(r, c - 1))) d.push(`M${c} ${r}v1`);
		if (!own.has(cellKey(r, c + 1))) d.push(`M${c + 1} ${r}v1`);
	}
	return d.join('');
}

/** Label goes on the longest horizontal run of squares nearest the middle. */
function labelSpot(cells: Cell[]) {
	const midR = cells.reduce((n, [r]) => n + r, 0) / cells.length;
	const runs: { r: number; c: number; len: number }[] = [];
	for (const [r, c] of [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
		const last = runs[runs.length - 1];
		if (last && last.r === r && last.c + last.len === c) last.len++;
		else runs.push({ r, c, len: 1 });
	}
	runs.sort((a, b) => b.len - a.len || Math.abs(a.r - midR) - Math.abs(b.r - midR));
	const { r, c, len } = runs[0];
	// Centre it over identical rows stacked together (most rides are rectangles).
	const same = (row: number) => runs.some((o) => o.r === row && o.c === c && o.len === len);
	let top = r;
	let bottom = r;
	while (same(top - 1)) top--;
	while (same(bottom + 1)) bottom++;
	return { x: c + len / 2, y: (top + bottom + 1) / 2, len };
}

/** Split a name over lines that fit the run, shrinking if a word is still too long. */
function nameTag(r: PlacedRide) {
	const spot = labelSpot(r.cells);
	const lines = spot.len >= 4 ? [r.ride] : r.ride.split(' ');
	const longest = Math.max(...lines.map((l) => l.length));
	const closed = r.built && !r.open;
	return { ...spot, y: spot.y - (closed ? 0.14 : 0), lines, size: Math.min(closed && lines.length > 1 ? 0.32 : 0.42, (spot.len * 0.92) / (longest * 0.58), 0.9 / lines.length) };
}

/** "No path to gate" under the name of each closed ride, shorter where it's narrow. */
const closedTags = computed(() =>
	props.player.rides
		.filter((r) => r.built && !r.open)
		.map((r) => {
			const { x, y, len, lines, size } = nameTag(r);
			const text = len > 1 ? 'No path to gate' : 'No path';
			const font = Math.min(0.26, (len * 0.86) / (text.length * 0.55));
			return { uid: r.uid, x, y: y + lines.length * size * 0.525 + 0.17, text, font, width: text.length * font * 0.55 + 0.1 };
		})
);

const rideTitle = (r: PlacedRide) => `${r.ride} (${RIDES[r.ride].type}): ${!r.built ? 'under construction' : r.open ? `open, $${r.income} income, ${r.rating} rating` : 'closed, no path to the gate'}`;
</script>

<template>
	<svg :viewBox="`-0.1 -0.1 ${COLS + 0.2} ${ROWS + 0.7}`" class="block w-full select-none" role="img" :aria-label="label">
		<defs>
			<pattern :id="`dig-${player.id}`" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.2" height="0.4" fill="#000" opacity="0.45" /></pattern>
		</defs>
		<rect v-for="[r, c] in squares" :key="`${r},${c}`" :x="c" :y="r" width="1" height="1" :fill="r < locked ? '#1e293b' : (r + c) % 2 ? '#1f4d36' : '#23553c'" stroke="#0f2b1e" stroke-width="0.02" />
		<text v-if="locked" :x="COLS / 2" :y="locked / 2 + 0.12" text-anchor="middle" font-size="0.4" fill="#64748b">Locked</text>

		<g v-for="[r, c] in player.paths" :key="`p${r},${c}`">
			<rect :x="c + 0.04" :y="r + 0.04" width="0.92" height="0.92" rx="0.1" fill="#d6c39a" :opacity="connected.has(cellKey(r, c)) ? 1 : 0.5" />
		</g>

		<g v-for="ride in player.rides" :key="ride.uid" :opacity="ride.built && !ride.open ? 0.55 : 1">
			<title>{{ rideTitle(ride) }}</title>
			<rect v-for="[r, c] in ride.cells" :key="`${r},${c}`" :x="c" :y="r" width="1.01" height="1.01" :fill="TYPE_HEX[RIDES[ride.ride].type]" />
			<template v-if="!ride.built"><rect v-for="[r, c] in ride.cells" :key="`d${r},${c}`" :x="c" :y="r" width="1" height="1" :fill="`url(#dig-${player.id})`" /></template>
			<path :d="outline(ride.cells)" stroke="#0b1220" stroke-width="0.08" stroke-linecap="square" fill="none" />
			<text v-for="(line, i) in nameTag(ride).lines" :key="i" :x="nameTag(ride).x" :y="nameTag(ride).y + (i - (nameTag(ride).lines.length - 1) / 2) * nameTag(ride).size * 1.05 + nameTag(ride).size * 0.35" text-anchor="middle" :font-size="nameTag(ride).size" font-weight="700" fill="#0b1220">{{ line }}</text>
		</g>

		<g v-for="t in closedTags" :key="`closed-${t.uid}`" pointer-events="none">
			<rect :x="t.x - t.width / 2" :y="t.y - 0.14" :width="t.width" height="0.28" rx="0.06" fill="#7f1d1d" />
			<text :x="t.x" :y="t.y + t.font * 0.35" text-anchor="middle" :font-size="t.font" font-weight="700" fill="#fee2e2">{{ t.text }}</text>
		</g>

		<g v-if="ghost?.length" pointer-events="none">
			<rect v-for="[r, c] in ghost" :key="`g${r},${c}`" :x="c + 0.03" :y="r + 0.03" width="0.94" height="0.94" rx="0.08" :fill="ghostOk ? ghostColor : '#7f1d1d'" opacity="0.75" />
			<path :d="outline(ghost)" :stroke="ghostOk ? '#fff' : '#fca5a5'" stroke-width="0.09" stroke-linecap="square" fill="none" />
		</g>

		<g v-for="c in CONFIG.gateCols" :key="`gate${c}`">
			<rect :x="c" :y="ROWS" width="1" height="0.14" :fill="isGate(ROWS - 1, c) ? '#fde68a' : 'none'" />
		</g>
		<text :x="COLS / 2" :y="ROWS + 0.5" text-anchor="middle" font-size="0.34" font-weight="700" fill="#fde68a">GATE</text>

		<template v-if="interactive">
			<rect v-for="[r, c] in squares" :key="`h${r},${c}`" :x="c" :y="r" width="1" height="1" fill="transparent" class="cursor-pointer" :data-cell="cellKey(r, c)" @pointerenter="(e) => e.pointerType === 'mouse' && emit('hover', r, c)" @click="emit('pick', r, c)" />
		</template>
	</svg>
</template>
