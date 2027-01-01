import type { Cell, ParkState } from '../logic/types';
import { YOU, type Play } from './localGame';

/** What the player is in the middle of on the game screen. */
export interface Placing {
	mode: { kind: string; ride?: string; piece?: string } | null;
	rotation: number;
	pinned: Cell | null;
}

export interface Step {
	title: string;
	text: string | ((G: ParkState) => string);
	/** What to light up. Nothing means a bubble in the middle. */
	target?: string;
	/** The player clicks the lit-up part, until `done`. Otherwise there's a Next button. */
	act?: boolean;
	/** The only part of it that can be clicked, if that isn't all of it. */
	click?: string;
	done?: (G: ParkState, ui: Placing) => boolean;
	/** The move this step waits for. The player may choose something else of the same kind if the lit-up part offers it. */
	play?: Play;
	/** Where the piece has to go. */
	cells?: Cell[];
	/** In the middle of placing something, so Back skips it. */
	mid?: boolean;
	rotate?: boolean;
	/** The rival's moves, played while the player watches. The Next button comes after the last one. */
	rival?: Play[];
	/** What the rival does as soon as it can, while the player is free to choose. */
	reply?: (G: ParkState) => Play | null;
	/** Several moves of the player's own choice. These are examples; anything of the same kinds is fine. */
	free?: Play[];
	/** Whether these arguments will do, if not all of them keep the story going. */
	accepts?: (...args: unknown[]) => boolean;
}

/** Something on the game screen with this data-guide. */
export const guide = (name: string) => `[data-guide="${name}"]`;
export const me = (G: ParkState) => G.players[YOU];

export interface Chapter {
	name: string;
	/** Sets up a later point in the year, instead of playing up to it. */
	scene?: (G: ParkState) => void;
	/** Moves already made when it starts. */
	before: Play[];
	steps: Step[];
}

/** Every scripted move in these steps, in order. */
export const playsOf = (steps: Step[]): Play[] => steps.flatMap((s) => [...(s.play ? [s.play] : []), ...(s.rival ?? [])]);
