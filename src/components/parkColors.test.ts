import { describe, expect, it } from 'vitest';
import { freeColors, parkColors } from './parkColors';

const seats = (...colors: (string | undefined)[]) => colors.map((color, id) => ({ id, data: color ? { color } : undefined }));

describe('parkColors', () => {
	it('keeps the parks people picked', () => {
		expect(parkColors(seats('green', 'brown', 'pink'))).toEqual({ 0: 'green', 1: 'brown', 2: 'pink' });
	});
	it('never shows the same mascot twice, even under an old color name', () => {
		expect(parkColors(seats('brown', 'yellow', 'purple', 'green'))).toEqual({ 0: 'brown', 1: 'white', 2: 'purple', 3: 'green' });
	});
	it('settles two people picking the same park at once', () => {
		expect(parkColors(seats('brown', 'brown'))).toEqual({ 0: 'brown', 1: 'purple' });
	});
	it('offers only parks nobody has, old color names included', () => {
		const free = freeColors([{ id: 0, name: 'Ann', data: { color: 'yellow' } }, { id: 1 }]);
		expect(free[0]).toBe('purple');
		expect(free).not.toContain('brown');
		expect(free).toHaveLength(7);
	});
	it('fills in seats without a color', () => {
		expect(parkColors(seats(undefined, 'brown', 'nonsense'))).toEqual({ 0: 'purple', 1: 'brown', 2: 'green' });
	});
});
