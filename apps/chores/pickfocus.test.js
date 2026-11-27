import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { nextPickFocus } from './pickfocus.js';

describe('nextPickFocus', () => {
  it('returns the first untaken plate', () => {
    expect(nextPickFocus([1, null, null])).toBe(1);
    expect(nextPickFocus([null, 0])).toBe(0);
    expect(nextPickFocus([2, 0, null, null])).toBe(2);
  });
  it('returns null when every plate is taken or there are no plates', () => {
    expect(nextPickFocus([1, 0, 2])).toBeNull();
    expect(nextPickFocus([])).toBeNull();
  });
  it('does not mutate and always points at a null entry', () => {
    fc.assert(fc.property(fc.array(fc.option(fc.integer({ min: 0, max: 3 }), { nil: null }), { maxLength: 4 }), (owner) => {
      const copy = [...owner];
      const i = nextPickFocus(owner);
      expect(owner).toEqual(copy);
      if (i === null) expect(owner.every((o) => o !== null)).toBe(true);
      else {
        expect(owner[i]).toBeNull();
        expect(owner.slice(0, i).every((o) => o !== null)).toBe(true);
      }
    }));
  });
});
