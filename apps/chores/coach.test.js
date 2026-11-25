import { describe, it, expect } from 'vitest';
import { computeCoachText, getCoachText, coachFigure, COACH_EMPTY } from './coach.js';

const items = ['Dishes', 'Trash', 'Bathroom', 'Vacuum'];
const ratingsB = [2, 5, 4, 5];

describe('computeCoachText', () => {
  it('no placement shows the prompt', () => {
    expect(computeCoachText({ items, ratingsB, totalsB: [0, 0], bPlate: 1, placedCount: 0 })).toBe(COACH_EMPTY);
  });

  it('partial placement uses the placed totals and top two by value, ties by list order', () => {
    const t = computeCoachText({ items, ratingsB, totalsB: [5, 0], bPlate: 2, placedCount: 1 });
    expect(t).toBe('Roommate B dislikes Trash (5) and Vacuum (5) most. Plate 1 totals 5 and Plate 2 totals 0 for them, so they would likely take Plate 2.');
  });

  it('tie uses the tie-rule clause', () => {
    const t = computeCoachText({ items, ratingsB, totalsB: [7, 7], bPlate: 1, placedCount: 4 });
    expect(t).toContain('The plates weigh the same for them, so Cleaver gives them Plate 1 by its tie rule.');
    expect(t).not.toContain('likely take');
  });

  it('normal case names the likely plate', () => {
    const t = computeCoachText({ items, ratingsB, totalsB: [4, 10], bPlate: 1, placedCount: 4 });
    expect(t).toBe('Roommate B dislikes Trash (5) and Vacuum (5) most. Plate 1 totals 4 and Plate 2 totals 10 for them, so they would likely take Plate 1.');
  });

  it('never contains an em dash', () => {
    const cases = [
      { items, ratingsB, totalsB: [0, 0], bPlate: 1, placedCount: 0 },
      { items, ratingsB, totalsB: [5, 0], bPlate: 2, placedCount: 1 },
      { items, ratingsB, totalsB: [7, 7], bPlate: 1, placedCount: 4 },
      { items, ratingsB, totalsB: [4, 10], bPlate: 1, placedCount: 4 },
    ];
    for (const c of cases) expect(computeCoachText(c)).not.toMatch(/[\u2014\u2013]/);
  });
});

describe('getCoachText', () => {
  const ctx = { items, ratingsB, totalsB: [4, 10], bPlate: 1, placedCount: 4 };
  const computed = computeCoachText(ctx);

  it('returns the computed text with no AI attempt', async () => {
    expect(await getCoachText(ctx)).toBe(computed);
  });
  it('falls back when the AI attempt throws, is empty, is slow or has an em dash', async () => {
    expect(await getCoachText(ctx, { reword: async () => { throw new Error('x'); } })).toBe(computed);
    expect(await getCoachText(ctx, { reword: async () => '  ' })).toBe(computed);
    expect(await getCoachText(ctx, { reword: () => new Promise(() => {}), timeoutMs: 10 })).toBe(computed);
    expect(await getCoachText(ctx, { reword: async () => 'a \u2014 b' })).toBe(computed);
  });
  it('uses a good reword', async () => {
    expect(await getCoachText(ctx, { reword: async () => 'Short hint.' })).toBe('Short hint.');
  });
});

describe('coachFigure', () => {
  it('formats B totals', () => {
    expect(coachFigure([4, 10])).toBe("B's view: 4 vs 10");
  });
});
