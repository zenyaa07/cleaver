import { describe, it, expect } from 'vitest';
import { plateTotals, pickOrder, cutterEnvies, nextCutter } from '../../kit/fair.js';

describe('template flow', () => {
  it('honest cut: equal plates, cutter does not envy whatever is left', () => {
    const totals = plateTotals([2, 1, 1, 2], [0, 0, 1, 1], 2);
    expect(totals).toEqual([3, 3]);
    expect(pickOrder(2, 0)).toEqual([1, 0]);
    expect(cutterEnvies(totals, 0)).toBe(false);
    expect(cutterEnvies(totals, 1)).toBe(false);
  });

  it('cheat cut: lopsided plates, a picker takes the light one, cutter envies', () => {
    const totals = plateTotals([5, 5, 1, 1], [0, 0, 1, 1], 2);
    expect(totals).toEqual([10, 2]);
    expect(cutterEnvies(totals, 0)).toBe(true);
  });

  it('cutter rotates and picks last', () => {
    expect(pickOrder(3, 0)).toEqual([1, 2, 0]);
    expect(nextCutter(2, 3)).toBe(0);
  });
});
