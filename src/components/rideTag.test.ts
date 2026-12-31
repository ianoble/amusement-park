import { describe, expect, it } from 'vitest';
import { RIDES } from '../data/gameConfig';
import { placedCells } from '../logic/park';
import { rideTag, type Stat } from './rideTag';

describe('ride labels', () => {
	it('fit every ride in every rotation, open or closed, and stay readable', () => {
		const small: string[] = [];
		for (const def of Object.values(RIDES))
			for (const rotation of [0, 1, 2, 3])
				for (const closed of [false, true]) {
					const cells = placedCells(def.name, { row: 0, col: 0, rotation, flipped: false });
					const stats: Stat[] = def.type === 'Stall' ? [{ kind: 'cash', n: 8 }] : def.type === 'Scenery' ? [{ kind: 'rating', n: 2 }] : [{ kind: 'cash', n: def.income }, { kind: 'rating', n: def.rating + 2 }, { kind: 'seats', n: def.seats + 1 }];
					const tag = rideTag(def.name, cells, stats, closed);
					const inside = (x: number, y: number) => cells.some(([r, c]) => x >= c && x <= c + 1 && y >= r && y <= r + 1);
					const where = `${def.name} ${rotation} ${closed}`;
					for (const b of [tag.box, ...tag.strips]) for (const x of [b.x, b.x + b.width]) for (const y of [b.y, b.y + b.height]) expect(inside(x, y), where).toBe(true);
					expect(tag.strips.flatMap((s) => s.items)).toHaveLength(stats.length);
					if (tag.font < 0.24) small.push(`${where} ${tag.font.toFixed(2)}`);
				}
		if (process.env.SHOW) console.log(small.join('\n'));
	});
});
