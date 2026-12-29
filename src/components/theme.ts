import type { RideType } from '../data/gameConfig';
import type { PlayerColor } from '../logic/types';

export const TYPE_HEX: Record<RideType, string> = { Family: '#f59e0b', Thrill: '#ef4444', Water: '#38bdf8', Charm: '#c084fc', Stall: '#cbd5e1' };

export type Animal = 'bear' | 'rabbit' | 'hedgehog' | 'goose' | 'flamingo' | 'octopus' | 'beaver' | 'raccoon';
export interface Park {
	hex: string;
	mascot: Animal;
	name: string;
	/** The name as painted on its two doors. */
	doors: [string, string];
	slogan: string;
}
const FLAMINGO: Omit<Park, 'hex'> = { mascot: 'flamingo', name: 'Flamingo Fair', doors: ['Flamingo', 'Fair'], slogan: 'Best foot forward!' };
const OCTOPUS: Omit<Park, 'hex'> = { mascot: 'octopus', name: 'Octopus Pier', doors: ['Octopus', 'Pier'], slogan: 'All hands on deck!' };
/** Names and slogans only: every park plays the same. */
export const PARKS: Record<PlayerColor, Park> = {
	yellow: { hex: '#eab308', mascot: 'bear', name: 'Honey Hollow', doors: ['Honey', 'Hollow'], slogan: 'Stay for one more ride!' },
	purple: { hex: '#a855f7', mascot: 'rabbit', name: 'Moonhop Park', doors: ['Moonhop', 'Park'], slogan: 'Jump right in!' },
	green: { hex: '#22c55e', mascot: 'hedgehog', name: 'Bramblewood', doors: ['Bramble', 'wood'], slogan: 'Get a little lost!' },
	white: { hex: '#e2e8f0', mascot: 'goose', name: 'Grand Goose Park', doors: ['Grand Goose', 'Park'], slogan: 'Honk if you’re happy!' },
	pink: { hex: '#f472b6', ...FLAMINGO },
	teal: { hex: '#2dd4bf', ...OCTOPUS },
	brown: { hex: '#c08552', mascot: 'beaver', name: 'Timber Lodge', doors: ['Timber', 'Lodge'], slogan: 'We never stop building!' },
	gray: { hex: '#8593a8', mascot: 'raccoon', name: 'Midnight Alley', doors: ['Midnight', 'Alley'], slogan: 'Better after dark!' },
	red: { hex: '#ef4444', ...FLAMINGO },
	blue: { hex: '#3b82f6', ...OCTOPUS },
};
