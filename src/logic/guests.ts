/** Seating guests: preview days, the morning of the Grand Opening, and visions. */
import { CONFIG, isRide, GUEST_TYPES, HEADLINER, RIDES, ratingOf, VISIONS, type GuestType, type Guests } from '../data/gameConfig';
import { layoutMeets, visionOf } from './visions';
import type { PlacedRide, PlayerState, PreviewResult } from './types';

export const noGuests = (): Guests => ({ Family: 0, Thrill: 0, Water: 0, Charm: 0 });
export const countGuests = (line: Guests) => GUEST_TYPES.reduce((n, t) => n + line[t], 0);
export const tally = (list: GuestType[]): Guests => list.reduce((g, t) => ({ ...g, [t]: g[t] + 1 }), noGuests());
export const listGuests = (line: Guests): GuestType[] => GUEST_TYPES.flatMap((t) => Array<GuestType>(line[t]).fill(t));
/** "2 Family, 1 Water" */
export const guestText = (list: GuestType[]) => {
	const n = tally(list);
	return GUEST_TYPES.filter((t) => n[t]).map((t) => `${n[t]} ${t}`).join(', ');
};

export const seatsOn = (p: PlayerState, r: PlacedRide) => (r.open && RIDES[r.ride].seats ? RIDES[r.ride].seats + (p.extraSeat === r.uid ? 1 : 0) : 0);
export const ridesWithSeats = (p: PlayerState) => p.rides.filter((r) => seatsOn(p, r) > 0);
export const openSeats = (p: PlayerState) => p.rides.reduce((n, r) => n + seatsOn(p, r), 0);

/** Rating for resting this many weeks in winter: test-run a different open ride with seats each week. */
export const rehearsalRating = (p: PlayerState, weeks: number) => Math.min(weeks, CONFIG.rehearsalMax, ridesWithSeats(p).length);

/** Who sits where, by ride uid. */
export type Seating = Record<string, GuestType[]>;

/** Every way to fill up to `seats` seats from these guests. */
function fillings(seats: number, line: Guests): Guests[] {
	let all = [noGuests()];
	for (const t of GUEST_TYPES) all = all.flatMap((g) => Array.from({ length: Math.min(line[t], seats - countGuests(g)) + 1 }, (_, n) => ({ ...g, [t]: n })));
	return all;
}

/** The seating with the highest total value. Rides are worth something on their own, so work through them one by one, keeping the best way to have used each mix of guests. */
function bestFill(p: PlayerState, value: (r: PlacedRide, on: Guests, seats: number) => number): Seating {
	type Way = { used: Guests; value: number; seating: Seating };
	let ways = new Map<string, Way>([['', { used: noGuests(), value: 0, seating: {} }]]);
	for (const r of ridesWithSeats(p)) {
		const seats = seatsOn(p, r);
		const options = fillings(seats, p.line).map((on) => ({ on, worth: value(r, on, seats) }));
		const next = new Map<string, Way>();
		for (const w of ways.values())
			for (const { on, worth } of options) {
				if (GUEST_TYPES.some((t) => w.used[t] + on[t] > p.line[t])) continue;
				const used = { Family: w.used.Family + on.Family, Thrill: w.used.Thrill + on.Thrill, Water: w.used.Water + on.Water, Charm: w.used.Charm + on.Charm };
				const key = GUEST_TYPES.map((t) => used[t]).join();
				if ((next.get(key)?.value ?? -1) < w.value + worth) next.set(key, { used, value: w.value + worth, seating: { ...w.seating, [r.uid]: listGuests(on) } });
			}
		ways = next;
	}
	return [...ways.values()].reduce((a, b) => (b.value > a.value ? b : a)).seating;
}

const matches = (r: PlacedRide, on: Guests) => on[RIDES[r.ride].type as GuestType];

/** Nothing but money is at stake on a preview day, so guests are seated for the most of it. */
export function previewDay(p: PlayerState): PreviewResult {
	const pays = (r: PlacedRide, on: Guests) => (countGuests(on) ? r.income + matches(r, on) : 0);
	const seating = bestFill(p, pays);
	const rides = p.rides
		.filter((r) => r.open)
		.map((r) => ({ ride: r.ride, guests: seating[r.uid] ?? [], paid: isRide(RIDES[r.ride].type) ? pays(r, tally(seating[r.uid] ?? [])) : r.income }))
		.filter((r) => r.paid);
	return { total: rides.reduce((n, r) => n + r.paid, 0), rides };
}

/** What one ride scores in the morning. */
export function morningScore(p: PlayerState, r: PlacedRide, guests: GuestType[], players: number): { rating: number; cash: number } {
	const own = guests.filter((t) => RIDES[r.ride].anyGuest || t === RIDES[r.ride].type).length;
	const full = guests.length === seatsOn(p, r) ? (RIDES[r.ride].seats - 1) * CONFIG.fullSeatRating : 0;
	return { rating: own * CONFIG.ownColorRating + full + (p.crewed === r.uid ? guests.length * HEADLINER.crew : 0) + (full && p.jobs.includes('photos') ? HEADLINER.photos : 0), cash: (guests.length - own) * CONFIG.wrongColorCash[players] };
}

/** Whether this seating achieves a vision. */
export function meetsVision(p: PlayerState, name: string | null, seating: Seating): boolean {
	const v = VISIONS.find((x) => x.name === name);
	if (!v) return false;
	const layout = layoutMeets(p, v);
	if (layout !== null) return layout;
	const rides = ridesWithSeats(p);
	const own = (t: GuestType) => rides.reduce((n, r) => n + (RIDES[r.ride].type === t ? (seating[r.uid] ?? []).filter((g) => g === t).length : 0), 0);
	if (v.matching) return own(v.matching.type) >= v.matching.needed;
	if (v.usedRides) return rides.filter((r) => RIDES[r.ride].used && seating[r.uid]?.length).length >= v.usedRides;
	if (v.everyColor) return GUEST_TYPES.every((t) => own(t) > 0);
	return openSeats(p) >= v.fullSeats! && rides.every((r) => (seating[r.uid]?.length ?? 0) >= seatsOn(p, r));
}

/** A strong morning for this player: the most rating (their vision included), then money. */
export function suggestSeating(p: PlayerState, players: number): Seating {
	const v = visionOf(p);
	const base = (r: PlacedRide, on: Guests) => {
		const s = morningScore(p, r, listGuests(on), players);
		return s.rating * 100 + s.cash;
	};
	// Try leaning towards the vision by different amounts, and keep whichever really scores most.
	const lean = (r: PlacedRide, on: Guests, seats: number) => {
		const type = RIDES[r.ride].type;
		if (v?.matching) return v.matching.type === type ? matches(r, on) : 0;
		if (v?.usedRides) return RIDES[r.ride].used && countGuests(on) ? 1 : 0;
		if (v?.everyColor) return matches(r, on) ? 1 : 0;
		return v?.fullSeats && countGuests(on) === seats ? 1 : 0;
	};
	const total = (s: Seating) => ridesWithSeats(p).reduce((n, r) => n + base(r, tally(s[r.uid] ?? [])), 0) + (v && meetsVision(p, v.name, s) ? ratingOf(v) * 100 : 0);
	return [0, 300, 2000].map((weight) => bestFill(p, (r, on, seats) => base(r, on) + weight * lean(r, on, seats))).reduce((a, b) => (total(b) > total(a) ? b : a));
}
