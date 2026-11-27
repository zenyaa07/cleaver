import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  SAMPLE_CHORES, MIN_CHORES, MAX_CHORES, REASONS, checkName, addChore, removeChore, renameChore, announce,
} from './chorelist.js';
describe('announcements and reasons', () => {
  it('uses the exact reason texts', () => {
    expect(REASONS).toEqual({
      empty: 'Enter a name',
      long: 'Use 24 characters or fewer',
      duplicate: 'That name is already in the list',
      full: 'Limit reached: 12 chores',
      min: 'Keep at least 3 chores',
    });
  });
  it('words list changes for the polite live region', () => {
    expect(announce.added('Windows', 9)).toBe('Added Windows. 9 chores.');
    expect(announce.removed('Dishes', 7)).toBe('Removed Dishes. 7 chores.');
    expect(announce.renamed('Dishes', 'Plates')).toBe('Renamed Dishes to Plates.');
    expect(announce.renamed('Bathroom: Sink', 'Bathroom: Basin')).toBe('Renamed Bathroom: Sink to Bathroom: Basin.');
  });
  it('has no em or en dash in any text', () => {
    const all = [...Object.values(REASONS), announce.added('A', 3), announce.removed('A', 3), announce.renamed('A', 'B')];
    for (const text of all) expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});
const twelve = Array.from({ length: 12 }, (_, i) => `Chore ${i + 1}`);
const three = ['One', 'Two', 'Three'];
describe('limits', () => {
  it('starts as the 8 sample chores', () => {
    expect(SAMPLE_CHORES).toHaveLength(8);
  });
  it('refuses to add at 12 and returns the same list', () => {
    const r = addChore(twelve, 'Windows');
    expect(r).toEqual({ ok: false, chores: twelve, reason: 'full' });
    expect(r.chores).toBe(twelve);
    expect(REASONS.full).toBe('Limit reached: 12 chores');
  });
  it('refuses to remove at 3 and returns the same list', () => {
    const r = removeChore(three, 0);
    expect(r).toEqual({ ok: false, chores: three, reason: 'min' });
    expect(REASONS.min).toBe('Keep at least 3 chores');
  });
  it('adds at 11 and removes at 4', () => {
    expect(addChore(twelve.slice(0, 11), 'Windows').chores).toHaveLength(12);
    expect(removeChore([...three, 'Four'], 3).chores).toEqual(three);
  });
  it('ignores a bad index when removing', () => {
    expect(removeChore(twelve, 99).ok).toBe(false);
    expect(removeChore(twelve, -1).ok).toBe(false);
  });
  it('keeps the length in 3..12 for any add and remove sequence', () => {
    const op = fc.oneof(
      fc.record({ kind: fc.constant('add'), text: fc.string({ maxLength: 30 }) }),
      fc.record({ kind: fc.constant('remove'), index: fc.integer({ min: -1, max: 14 }) }),
    );
    fc.assert(fc.property(fc.integer({ min: 3, max: 12 }), fc.array(op, { maxLength: 60 }), (start, ops) => {
      let list = Array.from({ length: start }, (_, i) => `Start ${i}`);
      for (const o of ops) {
        list = (o.kind === 'add' ? addChore(list, o.text) : removeChore(list, o.index)).chores;
        expect(list.length).toBeGreaterThanOrEqual(MIN_CHORES);
        expect(list.length).toBeLessThanOrEqual(MAX_CHORES);
      }
    }));
  });
});
describe('names', () => {
  it('rejects empty and whitespace-only names', () => {
    expect(checkName('', [])).toEqual({ ok: false, reason: 'empty' });
    expect(checkName('   \t ', [])).toEqual({ ok: false, reason: 'empty' });
    expect(addChore(three, '  ').reason).toBe('empty');
    expect(REASONS.empty).toBe('Enter a name');
  });
  it('allows 24 characters and rejects 25', () => {
    expect(checkName('a'.repeat(24), []).ok).toBe(true);
    expect(checkName('a'.repeat(25), [])).toEqual({ ok: false, reason: 'long' });
    expect(REASONS.long).toBe('Use 24 characters or fewer');
  });
  it('trims before counting', () => {
    expect(checkName(`  ${'a'.repeat(24)}  `, [])).toEqual({ ok: true, name: 'a'.repeat(24) });
  });
  it('counts code points, not UTF-16 units', () => {
    expect(checkName('\u{1F600}'.repeat(24), []).ok).toBe(true);
    expect(checkName('\u{1F600}'.repeat(25), []).reason).toBe('long');
  });
  it('rejects a duplicate ignoring case', () => {
    expect(addChore(['Dishes', 'Trash', 'Bathroom'], 'dISHes')).toEqual({
      ok: false, chores: ['Dishes', 'Trash', 'Bathroom'], reason: 'duplicate',
    });
    expect(REASONS.duplicate).toBe('That name is already in the list');
  });
  it('trims an added name', () => {
    expect(addChore(three, '  Windows ').chores).toEqual([...three, 'Windows']);
  });
  it('accepts any accepted name as trimmed, 1 to 24 long and unique ignoring case', () => {
    fc.assert(fc.property(fc.string({ maxLength: 40 }), (text) => {
      const r = addChore(['Dishes', 'Trash', 'Bathroom'], text);
      if (r.ok) {
        expect(r.name).toBe(r.name.trim());
        expect(Array.from(r.name).length).toBeGreaterThanOrEqual(1);
        expect(Array.from(r.name).length).toBeLessThanOrEqual(24);
        expect(['dishes', 'trash', 'bathroom']).not.toContain(r.name.toLowerCase());
      } else {
        expect(r.chores).toEqual(['Dishes', 'Trash', 'Bathroom']);
      }
    }));
  });
  it('does not mutate the list it is given', () => {
    const list = Object.freeze([...three]);
    expect(() => addChore(list, 'Windows')).not.toThrow();
    expect(() => removeChore(list, 0)).not.toThrow();
    expect(() => renameChore(list, 0, 'Uno')).not.toThrow();
  });
});
describe('reserved ids', () => {
  it('rejects "Dishes.1" when "Dishes" is in the list', () => {
    expect(addChore(['Dishes', 'Trash', 'Bathroom'], 'Dishes.1').reason).toBe('duplicate');
    expect(addChore(['Dishes', 'Trash', 'Bathroom'], 'dishes.2').reason).toBe('duplicate');
  });
  it('rejects "Dishes" when "Dishes.1" is in the list', () => {
    expect(addChore(['Dishes.1', 'Trash', 'Bathroom'], 'Dishes').reason).toBe('duplicate');
  });
  it('applies to a rename too', () => {
    expect(renameChore(['Dishes', 'Trash', 'Bathroom'], 1, 'Dishes.1').reason).toBe('duplicate');
  });
});
describe('rename chore', () => {
  const list = ['Dishes', 'Trash', 'Bathroom'];
  it('changes only that index and keeps the order', () => {
    expect(renameChore(list, 1, ' Bins ')).toEqual({ ok: true, chores: ['Dishes', 'Bins', 'Bathroom'], name: 'Bins' });
  });
  it('treats the same name as a no-op', () => {
    const r = renameChore(list, 0, 'Dishes');
    expect(r.ok).toBe(true);
    expect(r.chores).toBe(list);
  });
  it('allows a change of case only', () => {
    expect(renameChore(list, 0, 'dishes').chores).toEqual(['dishes', 'Trash', 'Bathroom']);
  });
  it('fails on a duplicate of another chore and keeps the list', () => {
    expect(renameChore(list, 0, 'trash')).toEqual({ ok: false, chores: list, reason: 'duplicate' });
  });
  it('fails on empty and long names', () => {
    expect(renameChore(list, 0, ' ').reason).toBe('empty');
    expect(renameChore(list, 0, 'x'.repeat(25)).reason).toBe('long');
  });
});
describe('colons are plain text', () => {
  it('accepts a name with a colon and keeps it intact', () => {
    expect(addChore(three, 'Fridge: deep clean').chores).toEqual([...three, 'Fridge: deep clean']);
    expect(addChore(three, 'A: B: C').chores).toEqual([...three, 'A: B: C']);
  });
  it('renames to a name with colons', () => {
    expect(renameChore(three, 0, 'Fridge: deep clean').chores[0]).toBe('Fridge: deep clean');
  });
  it('treats a colon name as a duplicate only of the same text', () => {
    expect(addChore(['Fridge: deep clean', 'B', 'C'], 'fridge: DEEP clean').reason).toBe('duplicate');
    expect(addChore(['Fridge: deep clean', 'B', 'C'], 'Fridge').ok).toBe(true);
  });
});
