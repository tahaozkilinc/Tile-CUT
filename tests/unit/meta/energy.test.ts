import { describe, expect, it } from 'vitest';
import {
  addEnergy,
  defaultEnergy,
  levelCostsEnergy,
  MAX_ENERGY,
  REFILL_MS,
  settle,
  spendEnergy,
  viewEnergy,
} from '../../../src/meta/energy';

describe('energy', () => {
  it('starts full and the tutorial house is free', () => {
    expect(viewEnergy(defaultEnergy(0), 0).value).toBe(MAX_ENERGY);
    expect(levelCostsEnergy(0)).toBe(false);
    expect(levelCostsEnergy(5)).toBe(false);
    expect(levelCostsEnergy(6)).toBe(true);
  });

  it('spends down to zero and then refuses', () => {
    let s = defaultEnergy(0);
    for (let i = 0; i < MAX_ENERGY; i++) {
      const next = spendEnergy(s, 1000);
      expect(next).not.toBeNull();
      s = next!;
    }
    expect(s.value).toBe(0);
    expect(spendEnergy(s, 1000)).toBeNull();
  });

  it('refills one point per period and a full bar in an hour', () => {
    const empty = { value: 0, since: 0 };
    expect(viewEnergy(empty, REFILL_MS - 1).value).toBe(0);
    expect(viewEnergy(empty, REFILL_MS).value).toBe(1);
    expect(viewEnergy(empty, 0).fullAt).toBe(60 * 60 * 1000);
    expect(viewEnergy(empty, 60 * 60 * 1000).value).toBe(MAX_ENERGY);
  });

  it('keeps partial progress toward the next point', () => {
    const s = settle({ value: 1, since: 0 }, REFILL_MS * 1.5);
    expect(s.value).toBe(2);
    expect(viewEnergy(s, REFILL_MS * 1.5).nextIn).toBe(REFILL_MS / 2);
  });

  it('starts the clock when leaving a full bar', () => {
    const s = spendEnergy(defaultEnergy(0), 5000)!;
    expect(s.since).toBe(5000);
    expect(viewEnergy(s, 5000).nextIn).toBe(REFILL_MS);
  });

  it('survives a clock set backwards and caps added points', () => {
    expect(viewEnergy({ value: 2, since: 10_000_000 }, 0).value).toBe(2);
    expect(addEnergy({ value: 4, since: 0 }, 0, 3).value).toBe(MAX_ENERGY);
  });
});
