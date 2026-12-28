/**
 * Energy: each campaign level costs one point. Points come back one by one over time, so a full
 * bar refills in one hour. The first house (the tutorial) is free so new players are never
 * stopped while learning.
 */

export const MAX_ENERGY = 5;
/** One point every 12 minutes: an empty bar is full again after one hour. */
export const REFILL_MS = 12 * 60 * 1000;
/** Levels before this index cost nothing. */
export const FREE_LEVELS = 6;
/** Coins for an instant full bar. */
export const REFILL_COINS = 150;

export interface EnergyState {
  /** Points at the moment `since`. */
  value: number;
  /** When the current refill period started (ms); only used while value < MAX_ENERGY. */
  since: number;
}

export interface EnergyView {
  readonly value: number;
  /** Ms until the next point, 0 when full. */
  readonly nextIn: number;
  /** Time (ms) the bar will be full, `now` when already full. */
  readonly fullAt: number;
}

export function defaultEnergy(now: number): EnergyState {
  return { value: MAX_ENERGY, since: now };
}

/** Applies the time passed since `state.since`; returns the state brought up to `now`. */
export function settle(state: EnergyState, now: number): EnergyState {
  if (state.value >= MAX_ENERGY) return { value: MAX_ENERGY, since: now };
  // A clock set backwards must not stall the refill forever.
  const since = Math.min(state.since, now);
  const gained = Math.floor((now - since) / REFILL_MS);
  const value = Math.min(MAX_ENERGY, state.value + gained);
  return value >= MAX_ENERGY ? { value, since: now } : { value, since: since + gained * REFILL_MS };
}

export function viewEnergy(state: EnergyState, now: number): EnergyView {
  const s = settle(state, now);
  if (s.value >= MAX_ENERGY) return { value: MAX_ENERGY, nextIn: 0, fullAt: now };
  const nextIn = s.since + REFILL_MS - now;
  return { value: s.value, nextIn, fullAt: s.since + (MAX_ENERGY - s.value) * REFILL_MS };
}

export function levelCostsEnergy(index: number): boolean {
  return index >= FREE_LEVELS;
}

/** Takes one point; returns null when there is none. */
export function spendEnergy(state: EnergyState, now: number): EnergyState | null {
  const s = settle(state, now);
  if (s.value <= 0) return null;
  // Leaving a full bar starts the refill clock now.
  return { value: s.value - 1, since: s.value >= MAX_ENERGY ? now : s.since };
}

export function addEnergy(state: EnergyState, now: number, points: number): EnergyState {
  const s = settle(state, now);
  const value = Math.min(MAX_ENERGY, s.value + points);
  return value >= MAX_ENERGY ? { value, since: now } : { value, since: s.since };
}

export function formatWait(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
