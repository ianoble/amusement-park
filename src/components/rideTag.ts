import { cellKey } from '../logic/park';
import type { Cell } from '../logic/types';

/** The widest run of squares nearest the middle, with any identical rows stacked on it. */
export function labelSpot(cells: Cell[]) {
	const midR = cells.reduce((n, [r]) => n + r, 0) / cells.length;
	const runs: { r: number; c: number; len: number }[] = [];
	for (const [r, c] of [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
		const last = runs[runs.length - 1];
		if (last && last.r === r && last.c + last.len === c) last.len++;
		else runs.push({ r, c, len: 1 });
	}
	runs.sort((a, b) => b.len - a.len || Math.abs(a.r - midR) - Math.abs(b.r - midR));
	const { r, c, len } = runs[0];
	const same = (row: number) => runs.some((o) => o.r === row && o.c === c && o.len === len);
	let top = r;
	let bottom = r;
	while (same(top - 1)) top--;
	while (same(bottom + 1)) bottom++;
	return { x: c + len / 2, y: (top + bottom + 1) / 2, len, rows: bottom - top + 1 };
}

export interface Stat {
	kind: 'cash' | 'rating' | 'seats';
	n: number;
}

export const statText = (s: Stat) => (s.kind === 'cash' ? `$${s.n}` : s.kind === 'rating' ? `${s.n}★` : '');
/** Space between the middles of two seat rings, for text of size 1. */
export const RING = 0.72;
/** Rough width of a number or its seat rings, for text of size 1. */
const statWidth = (s: Stat) => (s.kind === 'seats' ? s.n * RING : String(s.n).length * 0.58 + (s.kind === 'rating' ? 0.95 : 0.58));
const GAP = 0.4;
const PAD = 0.3;
const LINE = 1.05;
const STRIP = 1.3;
const NAME_SIZE = 0.42;
const STAT_SIZE = 0.38;
const CLOSED_SIZE = 0.26;

/** Where a ride's name, its numbers and any "No path" note go, as large as its squares allow. */
export function rideTag(name: string, cells: Cell[], stats: Stat[], closed: boolean) {
	const spot = labelSpot(cells);
	const wide = spot.len * 0.92;
	const note = closed ? (spot.len > 1 ? 'No path to gate' : 'No path') : '';
	const layout = (lines: string[], scale: number) => {
		const size = Math.min(NAME_SIZE * scale, wide / (Math.max(...lines.map((l) => l.length)) * 0.58));
		const font = Math.min(STAT_SIZE * scale, ...stats.map((s) => wide / (statWidth(s) + PAD * 2)));
		const strips: { width: number; items: (Stat & { x: number; width: number })[] }[] = [];
		for (const s of stats) {
			const width = statWidth(s) * font;
			const last = strips[strips.length - 1];
			if (last && last.width + GAP * font + width <= wide + 1e-9) {
				last.items.push({ ...s, width, x: last.width - PAD * font + GAP * font });
				last.width += GAP * font + width;
			} else strips.push({ width: width + PAD * 2 * font, items: [{ ...s, width, x: PAD * font }] });
		}
		const noteFont = note ? Math.min(CLOSED_SIZE * Math.max(scale, 0.7), (spot.len * 0.86) / (note.length * 0.55)) : 0;
		const height = lines.length * size * LINE + strips.length * font * (STRIP + 0.1) + noteFont * 1.2;
		return { lines, size, font, strips, noteFont, height };
	};
	const fit = (lines: string[]) => {
		let scale = 1;
		let l = layout(lines, scale);
		while (l.height > spot.rows * 0.94 && scale > 0.2) l = layout(lines, (scale -= 0.02));
		return l;
	};
	const words = name.split(' ');
	const best = [[name], words].map(fit).sort((a, b) => Math.min(b.size, b.font) - Math.min(a.size, a.font) || b.size - a.size)[0];
	const { lines, size, font, strips, noteFont, height } = best;
	const top = spot.y - height / 2;
	const below = top + lines.length * size * LINE;
	const noteY = below + strips.length * font * (STRIP + 0.1);
	return {
		x: spot.x,
		size,
		font,
		lines: lines.map((text, i) => ({ text, y: top + (i + 0.85) * size * LINE })),
		strips: strips.map((s, i) => ({ x: spot.x - s.width / 2, y: below + font * (0.1 + i * (STRIP + 0.1)), width: s.width, height: font * STRIP, items: s.items })),
		note: note ? { text: note, font: noteFont, width: note.length * noteFont * 0.55 + 0.1, y: noteY, height: noteFont * 1.2 } : null,
		/** Everything above, as one box. */
		box: { x: spot.x - wide / 2, y: top, width: wide, height },
	};
}

/** First corner strip of a ride's squares that its label leaves free, for a small marker. */
export function markerSpot(cells: Cell[], box: { x: number; y: number; width: number; height: number }, taken: string[]): { cell: Cell; y: number } {
	const spots = [...cells].reverse().flatMap((cell) => [0.69, 0.05].map((y) => ({ cell, y })));
	const free = spots.filter((s) => !taken.includes(`${cellKey(...s.cell)}:${s.y}`));
	const clear = ({ cell: [r, c], y }: { cell: Cell; y: number }) => c + 0.95 <= box.x || c + 0.05 >= box.x + box.width || r + y + 0.26 <= box.y || r + y >= box.y + box.height;
	return free.find(clear) ?? free[0] ?? spots[0];
}
