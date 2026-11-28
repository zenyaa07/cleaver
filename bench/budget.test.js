import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { tokensToday, canStart, DAY_LIMIT } from './budget.js';

const now = '2025-03-02T12:00:00Z';
describe('tokensToday', () => {
  it('sums runs and aborted calls from the same UTC day only', () => {
    const results = {
      runs: {
        a: { at: '2025-03-02T01:00:00Z', tokens: 100 },
        b: { at: '2025-03-01T23:59:59Z', tokens: 999 },
        c: { at: '2025-03-02T11:00:00Z', tokens: 50 },
        d: { at: '2025-03-02T11:00:00Z' },
      },
      aborted: [{ at: '2025-03-02T05:00:00Z', tokens: 7 }],
    };
    expect(tokensToday(results, now)).toBe(157);
  });
  it('is 0 for empty results', () => {
    expect(tokensToday({}, now)).toBe(0);
  });
});
describe('canStart', () => {
  it('allows exactly up to the limit', () => {
    expect(canStart(170000, 10000)).toBe(true);
    expect(canStart(170001, 10000)).toBe(false);
  });
  it('never allows passing the limit (property)', () => {
    fc.assert(fc.property(fc.nat(400000), fc.nat(20000), (used, worst) => {
      expect(canStart(used, worst)).toBe(used + worst <= DAY_LIMIT);
    }));
  });
});
