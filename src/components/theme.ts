import type { RideType } from '../data/gameConfig';
import type { PlayerColor } from '../logic/types';

export const TYPE_HEX: Record<RideType, string> = { Family: '#f59e0b', Thrill: '#ef4444', Water: '#38bdf8', Charm: '#c084fc', Stall: '#cbd5e1' };
export const PLAYER_HEX: Record<PlayerColor, string> = { red: '#ef4444', blue: '#3b82f6', green: '#22c55e', yellow: '#eab308', purple: '#a855f7' };

/** Each seat's mascot. */
const MASCOTS = [
	{ icon: '🐻', name: 'Bear' },
	{ icon: '🦊', name: 'Fox' },
	{ icon: '🐸', name: 'Frog' },
	{ icon: '🐼', name: 'Panda' },
	{ icon: '🦁', name: 'Lion' },
];
export const mascotOf = (seat: string) => MASCOTS[Number(seat) % MASCOTS.length];
