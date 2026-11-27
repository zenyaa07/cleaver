import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { freshState, nextWeekFields } from './round.js';
import { SAMPLE_CHORES, addChore, removeChore, renameChore, MIN_CHORES, MAX_CHORES } from './chorelist.js';
import { buildBites, renameBite, biteText } from './bites.js';
// An edited, played state: one chore added, one removed, one renamed, some chopped and renamed.
function playedState() {
  const s = freshState('own');
  s.n = 3;
  s.cutter = 1;
  s.chores = addChore(s.chores, 'Fridge: deep clean').chores;
  s.chores = removeChore(s.chores, 1).chores;          // Trash
  s.chores = renameChore(s.chores, 0, 'Plates').chores; // Dishes
  s.chopped = s.chores.map((_, i) => i === 0 || i === s.chores.length - 1);
  s.bites = buildBites(s.chores, s.chopped, []).map((b) => ({ ...b, rating: 3, plate: 0 }));
  s.bites = renameBite(s.bites, 'Plates.1', 'Rinse').bites;
  s.bites = renameBite(s.bites, 'Fridge: deep clean.2', 'Shelves').bites;
  s.owner = [0, 1, 2];
  s.agreed = [true, false, false];
  return s;
}
describe('fresh state', () => {
  it('starts with the 8 sample chores, nothing chopped and a copy of the list', () => {
    const s = freshState();
    expect(s.chores).toEqual(SAMPLE_CHORES);
    expect(s.chores).not.toBe(SAMPLE_CHORES);
    expect(s.chopped).toEqual(Array(8).fill(false));
    expect(s.step).toBe('home');
  });
  it('restores the 8 samples after the list was edited (reload or restart)', () => {
    const edited = playedState();
    expect(edited.chores).not.toEqual(SAMPLE_CHORES);
    expect(freshState().chores).toEqual(SAMPLE_CHORES);
  });
});
describe('next week', () => {
  it('keeps the edited list in order and clears the round', () => {
    const s = playedState();
    const list = [...s.chores];
    expect(list).toEqual(['Plates', 'Bathroom', 'Vacuum', 'Laundry', 'Cooking', 'Groceries', 'Mopping', 'Fridge: deep clean']);
    Object.assign(s, nextWeekFields(s));
    expect(s.chores).toEqual(list);
    expect(s.chopped).toEqual(Array(list.length).fill(false));
    expect(s.cutter).toBe(2);
    expect(s.order).toEqual([]);
    expect(s.owner).toEqual([]);
    expect(s.agreed).toEqual([]);
    expect(s.selectedId).toBeNull();
  });
  it('drops bite renames and ratings and rebuilds one bite per chore', () => {
    const s = playedState();
    Object.assign(s, nextWeekFields(s));
    expect(s.bites.map((b) => b.id)).toEqual(s.chores);
    expect(s.bites.every((b) => b.rating === null && b.plate === null)).toBe(true);
    expect(s.bites.map(biteText)).toEqual(s.chores);
  });
  it('a renamed bite is back to its default after the next chop', () => {
    const s = playedState();
    Object.assign(s, nextWeekFields(s));
    s.chopped[0] = true;
    s.bites = buildBites(s.chores, s.chopped, s.bites);
    expect(biteText(s.bites[0])).toBe('Plates 1');
  });
  it('wraps the cutter back to A after the last roommate', () => {
    const s = playedState();
    s.cutter = 2;
    expect(nextWeekFields(s).cutter).toBe(0);
  });
  it('does not mutate the state it is given', () => {
    const s = playedState();
    const snapshot = JSON.stringify(s);
    nextWeekFields(s);
    expect(JSON.stringify(s)).toBe(snapshot);
  });
  it('keeps the list between 3 and 12 chores over any edits and weeks', () => {
    const edit = fc.oneof(
      fc.record({ kind: fc.constant('add'), text: fc.string({ maxLength: 12 }) }),
      fc.record({ kind: fc.constant('remove'), index: fc.integer({ min: 0, max: 12 }) }),
      fc.record({ kind: fc.constant('week') }),
    );
    fc.assert(fc.property(fc.array(edit, { maxLength: 40 }), (edits) => {
      const s = freshState();
      s.n = 3;
      for (const e of edits) {
        if (e.kind === 'add') s.chores = addChore(s.chores, e.text).chores;
        else if (e.kind === 'remove') s.chores = removeChore(s.chores, e.index).chores;
        else Object.assign(s, nextWeekFields({ ...s, chopped: s.chores.map(() => false) }));
        s.chopped = s.chores.map(() => false);
        expect(s.chores.length).toBeGreaterThanOrEqual(MIN_CHORES);
        expect(s.chores.length).toBeLessThanOrEqual(MAX_CHORES);
      }
    }));
  });
});
