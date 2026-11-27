import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { computeCoachText, computeHomeCoachText, computePickCoachText, computeOwnCoachText, computeStepCoachText, getCoachText, COACH_EMPTY, COACH_AUTOFILL_DONE, COACH_AUTOFILL_FEW } from './coach.js';

const names = ['Dishes', 'Trash', 'Bathroom', 'Vacuum'];
const ratings = [2, 5, 4, 5];

const ctxArb = fc.record({
  names: fc.array(fc.string({ minLength: 1, maxLength: 12 }).filter((s) => !/[\u2014\u2013]/.test(s)), { minLength: 1, maxLength: 8 }),
  ratings: fc.array(fc.option(fc.integer({ min: 1, max: 5 }), { nil: null }), { minLength: 1, maxLength: 8 }),
  totals: fc.array(fc.integer({ min: 0, max: 40 }), { minLength: 2, maxLength: 4 }),
  placedCount: fc.integer({ min: 0, max: 8 }),
});

const BANNED = /[\u2014\u2013]|\bfast|quick|speed|nobody envies|nobody would swap|B's view|pickers?'? view/i;

describe('computeCoachText', () => {
  it('no placement shows the prompt', () => {
    expect(computeCoachText({ names, ratings, totals: [0, 0], placedCount: 0 })).toBe(COACH_EMPTY);
  });

  it('uses the cutter\'s top two ratings (ties by list order) and every plate total', () => {
    const t = computeCoachText({ names, ratings, totals: [4, 10, 3], placedCount: 4 });
    expect(t).toBe('You rate Trash (5) and Vacuum (5) highest. Plate 1 totals 4, Plate 2 totals 10, Plate 3 totals 3 for you. The cutter takes the last plate, so cut plates you would be glad to keep.');
  });

  it('property: mentions every plate total and never has pickers\' view, em dash, speed or envy claims', () => {
    fc.assert(fc.property(ctxArb, (ctx) => {
      const t = computeCoachText(ctx);
      expect(t.length).toBeGreaterThan(0);
      expect(t).not.toMatch(BANNED);
      if (ctx.placedCount > 0) {
        ctx.totals.forEach((v, i) => expect(t).toContain(`Plate ${i + 1} totals ${v}`));
      } else {
        expect(t).toBe(COACH_EMPTY);
      }
    }));
  });
});

describe('getCoachText', () => {
  const ctx = { names, ratings, totals: [4, 10], placedCount: 4 };
  const computed = computeCoachText(ctx);

  it('returns the computed text with no AI attempt', async () => {
    expect(await getCoachText(ctx)).toBe(computed);
  });
  it('falls back when the AI attempt throws, is empty, is slow or has an em dash', async () => {
    expect(await getCoachText(ctx, { reword: async () => { throw new Error('x'); } })).toBe(computed);
    expect(await getCoachText(ctx, { reword: async () => '  ' })).toBe(computed);
    expect(await getCoachText(ctx, { reword: () => new Promise(() => { }), timeoutMs: 10 })).toBe(computed);
    expect(await getCoachText(ctx, { reword: async () => 'a \u2014 b' })).toBe(computed);
  });
  it('uses a good reword', async () => {
    expect(await getCoachText(ctx, { reword: async () => 'Short hint.' })).toBe('Short hint.');
  });
  it('property: result is never empty and never has an em dash, whatever the reword returns', async () => {
    await fc.assert(fc.asyncProperty(ctxArb, fc.string(), async (c, s) => {
      const t = await getCoachText(c, { reword: async () => s });
      expect(t.length).toBeGreaterThan(0);
      expect(t).not.toMatch(/[\u2014\u2013]/);
    }));
  });
});

describe('Pick and Own coach text', () => {
  it('Pick says whose turn it is and how many plates are left', () => {
    expect(computePickCoachText({ picker: 'Roommate B', left: 3 })).toBe(
      'Roommate B, it is your turn. 3 plates are left. Take the plate you would like to own.');
    expect(computePickCoachText({ picker: 'Roommate C', left: 2 })).toContain('Roommate C');
    expect(computePickCoachText({ picker: 'Roommate D', left: 1 })).toContain('1 plate is left.');
  });
  it('Own says "I agree" is optional and "Next week" passes the cutter role', () => {
    const t = computeOwnCoachText();
    expect(t).toContain('"I agree" is optional');
    expect(t).toContain('"Next week" passes the cutter role to the next roommate');
  });
  it('has no em dash, speed or envy claims, and goes through the getCoachText seam', async () => {
    const pick = { kind: 'pick', picker: 'Roommate B', left: 2 };
    const own = { kind: 'own' };
    for (const ctx of [pick, own]) {
      const t = computeStepCoachText(ctx);
      expect(t).not.toMatch(BANNED);
      expect(await getCoachText(ctx)).toBe(t);
      expect(await getCoachText(ctx, { reword: async () => { throw new Error('x'); } })).toBe(t);
      expect(await getCoachText(ctx, { reword: async () => 'a \u2014 b' })).toBe(t);
    }
  });
});

describe('computeHomeCoachText', () => {
  it('is non-empty with no em dash and no speed or envy claims', () => {
    const t = computeHomeCoachText(3);
    expect(t.length).toBeGreaterThan(0);
    expect(t).not.toMatch(BANNED);
  });
});
describe('auto-fill coach texts', () => {
  it('has the two prepared texts without an em dash', () => {
    expect(COACH_AUTOFILL_DONE).toBe('Plates filled. You can still move any bite to adjust.');
    expect(COACH_AUTOFILL_FEW).toBe('Every plate needs a bite. Chop a chore, then fill again.');
    for (const t of [COACH_AUTOFILL_DONE, COACH_AUTOFILL_FEW]) expect(t).not.toMatch(/[\u2014\u2013]/);
  });
});
