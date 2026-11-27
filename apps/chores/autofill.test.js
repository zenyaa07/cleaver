import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { canAutoFill, autoFillMessage, autoFillRatings } from './autofill.js';
const bite = (rating) => ({ id: 'x', rating, plate: null });
describe('canAutoFill', () => {
  it('is false for no bites', () => expect(canAutoFill([])).toBe(false));
  it('is false when any bite is unrated', () => {
    expect(canAutoFill([bite(3), bite(null)])).toBe(false);
  });
  it('is true when every bite is rated, including 0', () => {
    expect(canAutoFill([bite(0), bite(3)])).toBe(true);
  });
  it('is false whenever one bite is unrated (property)', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 5 }), { maxLength: 10 }), fc.nat(10), (ratings, at) => {
      const bites = ratings.map(bite);
      expect(canAutoFill(bites)).toBe(bites.length > 0);
      if (bites.length) {
        bites[at % bites.length] = bite(null);
        expect(canAutoFill(bites)).toBe(false);
      }
    }));
  });
});
describe('autoFillMessage', () => {
  it('words the plate totals', () => {
    expect(autoFillMessage([7, 7, 6, 6])).toBe('Plates filled. Plate totals 7, 7, 6, 6.');
  });
  it('has no em dash', () => {
    fc.assert(fc.property(fc.array(fc.nat(99), { minLength: 1, maxLength: 6 }), (t) => {
      expect(autoFillMessage(t)).not.toMatch(/[\u2014\u2013]/);
    }));
  });
});
describe('autoFillRatings', () => {
  it('returns ratings in list order', () => {
    expect(autoFillRatings([bite(5), bite(2), bite(4)])).toEqual([5, 2, 4]);
  });
});
