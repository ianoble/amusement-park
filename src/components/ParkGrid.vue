<script setup lang="ts">
import { computed } from 'vue';
import { CONFIG, RIDES, type Circle } from '../data/gameConfig';
import { cellKey, connectedPaths, ferryRuns, landmarkAt, lockedRows, mapOf } from '../logic/park';
import type { Cell, PlacedRide, PlayerState } from '../logic/types';
import { mascotOf, TYPE_HEX } from './theme';

/** One player's park. With `interactive`, squares report hover and clicks for placement. */
const props = defineProps<{ player: PlayerState; interactive?: boolean; ghost?: Cell[]; ghostOk?: boolean; ghostColor?: string; label: string; /** Squares the mascot can walk to, and where it will. */ reach?: Cell[]; walkTo?: Cell }>();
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

const LANDMARK_LOOK: Record<string, { fill: string; label: string; hint: string }> = {
	Pond: { fill: '#2b6f9e', label: 'Pond', hint: 'Water rides beside it gain 1 rating' },
	Lake: { fill: '#2b6f9e', label: 'Lake', hint: 'Water rides beside it gain 1 rating' },
	Fountain: { fill: '#2b6f9e', label: 'Fountain', hint: 'Water rides beside it gain 1 rating' },
	Building: { fill: '#475569', label: 'Building', hint: 'Rides beside it earn $1 more on a preview day' },
	Ridge: { fill: '#6b7280', label: 'Ridge', hint: 'Thrill rides beside it gain 1 rating. Every ride completely behind it gains 1 too' },
	Rocks: { fill: '#6b7280', label: 'Rocks', hint: 'Thrill rides beside them gain 1 rating' },
	Security: { fill: '#b45309', label: 'Security', hint: 'Family rides beside it gain 1 rating' },
	Restrooms: { fill: '#e2e8f0', label: 'Restrooms', hint: 'Rides beside them earn $1 more on a preview day' },
	Tree: { fill: '#14532d', label: 'Tree', hint: 'Just in the way' },
};
const map = computed(() => mapOf(props.player));
/** Pond, lake and rocks have one label over their widest row; the rest fit on their own squares. */
const landmarks = computed(() => map.value.landmarks.map((l) => ({ ...l, ...LANDMARK_LOOK[l.name], spot: labelSpot(l.cells) })));
/** Right-hand end of the "Locked" label, clear of any landmark or circle in the corner. */
const lockedLabel = computed(() => {
	const corner = cellKey(locked.value - 1, COLS - 1);
	return COLS - 0.08 - (landmarkAt(props.player).has(corner) || map.value.circles.some((c) => cellKey(...c.cell) === corner) ? 1 : 0);
});
const ferry = computed(() => ferryRuns(props.player));
/** Docks nothing has covered yet. */
const docks = computed(() => (map.value.docks ?? []).filter((d) => ![...props.player.paths, ...props.player.rides.flatMap((r) => r.cells)].some((c) => cellKey(...c) === cellKey(...d))));
const sideGate = computed(() => map.value.gates.flat().some(([r]) => r < ROWS - 1));
/** One bar along the outside edge per gate square, and a label in the middle of each gate. */
const gates = computed(() =>
	map.value.gates.map((cells) => {
		const front = cells.every(([r]) => r === ROWS - 1);
		const mid = (i: 0 | 1) => cells.reduce((n, c) => n + c[i], 0) / cells.length + 0.5;
		return { front, cells, x: front ? mid(1) : COLS + 0.36, y: front ? ROWS + 0.5 : mid(0) };
	})
);
const circleText = (c: Circle) => (c.cash ? `$${c.cash}` : c.guests ? `+${c.guests}` : c.rating ? `${c.rating}★` : '−1w');
const circleHint = (c: Circle) => (c.cash ? `$${c.cash}` : c.guests ? `${c.guests} guest${c.guests > 1 ? 's' : ''} from the bag` : c.rating ? `${c.rating} rating` : 'this build takes 1 week less');
/** Circles in plain sight; used ones (from a demolished stall) are dimmed. */
const circles = computed(() => {
	const covered = new Set([...props.player.paths, ...props.player.rides.flatMap((r) => r.cells)].map((c) => cellKey(...c)));
	return map.value.circles.filter((c) => !covered.has(cellKey(...c.cell))).map((c) => ({ ...c, used: props.player.circles.includes(cellKey(...c.cell)) }));
});
/** Who took the seats in the afternoon. */
const seated = computed(() =>
	props.player.rides.flatMap((r) => {
		return (r.afternoon ?? []).slice(0, r.cells.length).map((t, i) => ({ key: `${r.uid}-${i}`, t, r: r.cells[i][0], c: r.cells[i][1] }));
	})
);
const markers = computed(() => props.player.rides.flatMap((r) => [props.player.crewed === r.uid && { uid: r.uid, text: 'TV crew', cell: r.cells[0], y: 0.05 }, props.player.extraSeat === r.uid && { uid: `${r.uid}x`, text: '+1 seat', cell: r.cells[r.cells.length - 1], y: 0.69 }, r.debut && r.open && { uid: `${r.uid}d`, text: 'New!', cell: r.cells[r.cells.length - 1], y: props.player.extraSeat === r.uid ? 0.05 : 0.69 }].filter((m) => !!m)));

const rideTitle = (r: PlacedRide) => `${r.ride} (${RIDES[r.ride].type}): ${!r.built ? 'under construction' : r.open ? `open, $${r.income} on a preview day, ${r.rating} rating${r.debut ? ', new this winter' : ''}` : 'closed, no path to the gate'}`;
</script>

<template>
	<svg :viewBox="`-0.1 -0.1 ${COLS + (sideGate ? 0.7 : 0.2)} ${ROWS + 0.7}`" class="block w-full select-none" role="img" :aria-label="label">
		<defs>
			<pattern :id="`dig-${player.id}`" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.2" height="0.4" fill="#000" opacity="0.45" /></pattern>
		</defs>
		<rect v-for="[r, c] in squares" :key="`${r},${c}`" :x="c" :y="r" width="1" height="1" :fill="r < locked ? '#1e293b' : (r + c) % 2 ? '#1f4d36' : '#23553c'" stroke="#0f2b1e" stroke-width="0.02" />

		<g v-for="(l, i) in landmarks" :key="`l${i}`">
			<title>{{ l.label }}: {{ l.hint }}</title>
			<rect v-for="[r, c] in l.cells" :key="`${r},${c}`" :x="c" :y="r" width="1.01" height="1.01" :fill="l.fill" />
			<text :x="l.spot.x" :y="l.spot.y + 0.09" text-anchor="middle" :font-size="Math.min(0.34, (l.spot.len * 0.9) / (l.label.length * 0.56))" font-weight="700" :fill="l.name === 'Restrooms' ? '#0f172a' : '#f8fafc'">{{ l.label }}</text>
		</g>
		<g v-for="c in circles" :key="`c${c.cell}`" :opacity="c.used ? 0.25 : 1">
			<title>{{ c.used ? 'Bonus already gained' : `Bonus: ${circleHint(c)}, when a ride or stall covers it` }}</title>
			<circle :cx="c.cell[1] + 0.5" :cy="c.cell[0] + 0.5" r="0.36" fill="#fde68a" stroke="#92400e" stroke-width="0.05" />
			<text :x="c.cell[1] + 0.5" :y="c.cell[0] + 0.61" text-anchor="middle" font-size="0.3" font-weight="700" fill="#451a03">{{ circleText(c) }}</text>
		</g>

		<g v-for="[r, c] in docks" :key="`d${r},${c}`">
			<title>Dock: cover it with a path from your gate to start the ferry</title>
			<rect v-for="i in 4" :key="i" :x="c + 0.06" :y="r + i * 0.23 - 0.16" width="0.88" height="0.17" fill="#a16207" stroke="#422006" stroke-width="0.02" />
			<rect :x="c + 0.12" :y="r + 0.34" width="0.76" height="0.32" rx="0.06" fill="#fef3c7" />
			<text :x="c + 0.5" :y="r + 0.59" text-anchor="middle" font-size="0.25" font-weight="700" fill="#422006">DOCK</text>
		</g>
		<path v-if="ferry" :d="outline(map.landmarks.find((l) => l.name === 'Lake')?.cells ?? [])" stroke="#d6c39a" stroke-width="0.12" stroke-linecap="square" fill="none"><title>The ferry is running: the whole lake counts as path</title></path>

		<g v-for="[r, c] in player.paths" :key="`p${r},${c}`">
			<rect :x="c + 0.04" :y="r + 0.04" width="0.92" height="0.92" rx="0.1" fill="#d6c39a" :opacity="connected.has(cellKey(r, c)) ? 1 : 0.5" />
		</g>
		<path v-for="(x, i) in player.pathPieces" :key="`pp${i}`" :d="outline(x.cells)" stroke="#7c5a26" stroke-width="0.07" stroke-linecap="square" fill="none" pointer-events="none"><title>{{ x.piece }}</title></path>

		<g v-for="ride in player.rides" :key="ride.uid" :opacity="ride.built && !ride.open ? 0.55 : 1">
			<title>{{ rideTitle(ride) }}</title>
			<rect v-for="[r, c] in ride.cells" :key="`${r},${c}`" :x="c" :y="r" width="1.01" height="1.01" :fill="TYPE_HEX[RIDES[ride.ride].type]" />
			<template v-if="!ride.built"><rect v-for="[r, c] in ride.cells" :key="`d${r},${c}`" :x="c" :y="r" width="1" height="1" :fill="`url(#dig-${player.id})`" /></template>
			<path :d="outline(ride.cells)" stroke="#0b1220" stroke-width="0.08" stroke-linecap="square" fill="none" />
			<text v-for="(line, i) in nameTag(ride).lines" :key="i" :x="nameTag(ride).x" :y="nameTag(ride).y + (i - (nameTag(ride).lines.length - 1) / 2) * nameTag(ride).size * 1.05 + nameTag(ride).size * 0.35" text-anchor="middle" :font-size="nameTag(ride).size" font-weight="700" fill="#0b1220">{{ line }}</text>
		</g>

		<g v-for="m in markers" :key="m.uid" pointer-events="none">
			<rect :x="m.cell[1] + 0.05" :y="m.cell[0] + m.y" width="0.9" height="0.26" rx="0.06" fill="#0c4a6e" />
			<text :x="m.cell[1] + 0.5" :y="m.cell[0] + m.y + 0.2" text-anchor="middle" font-size="0.2" font-weight="700" fill="#e0f2fe">{{ m.text }}</text>
		</g>
		<g v-for="g in seated" :key="g.key" pointer-events="none">
			<circle :cx="g.c + 0.5" :cy="g.r + 0.5" r="0.24" :fill="TYPE_HEX[g.t]" stroke="#0b1220" stroke-width="0.06" />
			<text :x="g.c + 0.5" :y="g.r + 0.6" text-anchor="middle" font-size="0.28" font-weight="700" fill="#0b1220">{{ g.t[0] }}</text>
		</g>

		<g v-for="t in closedTags" :key="`closed-${t.uid}`" pointer-events="none">
			<rect :x="t.x - t.width / 2" :y="t.y - 0.14" :width="t.width" height="0.28" rx="0.06" fill="#7f1d1d" />
			<text :x="t.x" :y="t.y + t.font * 0.35" text-anchor="middle" :font-size="t.font" font-weight="700" fill="#fee2e2">{{ t.text }}</text>
		</g>

		<text v-if="locked" :x="lockedLabel" :y="locked - 0.12" text-anchor="end" font-size="0.3" fill="#94a3b8" pointer-events="none">Locked</text>

		<g v-if="walkTo" pointer-events="none">
			<circle v-for="[r, c] in reach" :key="`w${r},${c}`" :cx="c + 0.5" :cy="r + 0.5" r="0.12" fill="#7c5a26" opacity="0.7" />
			<circle :cx="walkTo[1] + 0.5" :cy="walkTo[0] + 0.5" r="0.4" fill="none" stroke="#be123c" stroke-width="0.09" stroke-dasharray="0.18 0.12" />
		</g>
		<g v-if="player.mascot" pointer-events="none">
			<circle :cx="player.mascot[1] + 0.5" :cy="player.mascot[0] + 0.5" r="0.38" fill="#fff" stroke="#0b1220" stroke-width="0.06" />
			<text :x="player.mascot[1] + 0.5" :y="player.mascot[0] + 0.68" text-anchor="middle" font-size="0.5" role="img" :aria-label="`Mascot: ${mascotOf(player.id).name}`">{{ mascotOf(player.id).icon }}</text>
		</g>

		<g v-if="ghost?.length" pointer-events="none">
			<rect v-for="[r, c] in ghost" :key="`g${r},${c}`" :x="c + 0.03" :y="r + 0.03" width="0.94" height="0.94" rx="0.08" :fill="ghostOk ? ghostColor : '#7f1d1d'" opacity="0.75" />
			<path :d="outline(ghost)" :stroke="ghostOk ? '#fff' : '#fca5a5'" stroke-width="0.09" stroke-linecap="square" fill="none" />
		</g>

		<g v-for="(g, i) in gates" :key="`gate${i}`">
			<rect v-for="[r, c] in g.cells" :key="`${r},${c}`" :x="g.front ? c : COLS" :y="g.front ? ROWS : r" :width="g.front ? 1 : 0.14" :height="g.front ? 0.14 : 1" fill="#fde68a" />
			<text :transform="`translate(${g.x} ${g.y})${g.front ? '' : ' rotate(90)'}`" :y="g.front ? 0 : 0.1" text-anchor="middle" font-size="0.34" font-weight="700" fill="#fde68a">GATE</text>
		</g>

		<template v-if="interactive">
			<rect v-for="[r, c] in squares" :key="`h${r},${c}`" :x="c" :y="r" width="1" height="1" fill="transparent" class="cursor-pointer" :data-cell="cellKey(r, c)" @pointerenter="(e) => e.pointerType === 'mouse' && emit('hover', r, c)" @click="emit('pick', r, c)" />
		</template>
	</svg>
</template>
