import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  BITE_LABELS, biteLabels, biteText, biteNames, biteRowLines, buildBites, renameBite,
} from './bites.js';
const NAMES = ['Dishes', 'Trash', 'Bathroom', 'Vacuum', 'Laundry', 'Cooking', 'Groceries', 'Mopping'];
const none = (list = NAMES) => Array(list.length).fill(false);
describe('bite labels', () => {
  it('has the prepared table for all 8 chores', () => {
    expect(Object.keys(BITE_LABELS)).toEqual(NAMES);
    expect(biteNames('Bathroom')).toEqual(['Bathroom: Sink', 'Bathroom: Toilet']);
    expect(biteNames('Trash')).toEqual(['Trash: Bags', 'Trash: Recycling and curb']);
    expect(biteNames('Mopping')).toEqual(['Mopping: Kitchen', 'Mopping: Bath and floors']);
  });
  it('keeps every prepared label within 24 characters', () => {
    for (const labels of Object.values(BITE_LABELS)) for (const l of labels) expect(l.length).toBeLessThanOrEqual(24);
  });
  it('stores the parent chore and the label separately for a sample chore', () => {
    const [a] = biteLabels('Bathroom');
    expect(a).toEqual({ label: 'Sink', prepared: true });
    expect(biteText({ chore: 'Bathroom', ...a })).toBe('Bathroom: Sink');
  });
  it('falls back to "<Chore> 1" and "<Chore> 2" for custom chores', () => {
    expect(biteLabels('Windows')).toEqual([
      { label: 'Windows 1', prepared: false },
      { label: 'Windows 2', prepared: false },
    ]);
    expect(biteLabels('toString').map((l) => l.label)).toEqual(['toString 1', 'toString 2']);
    expect(biteNames('Windows')).toEqual(['Windows 1', 'Windows 2']);
  });
});
describe('buildBites', () => {
  it('makes one unrated tray bite per chore when nothing is chopped', () => {
    const bites = buildBites(NAMES, none());
    expect(bites).toHaveLength(8);
    expect(bites[0]).toEqual({ id: 'Dishes', chore: 'Dishes', label: 'Dishes', prepared: false, rating: null, plate: null });
  });
  it('replaces a chopped chore with two unrated bites and drops its rating and plate', () => {
    const prev = buildBites(NAMES, none()).map((b) => ({ ...b, rating: 4, plate: 1 }));
    const chopped = none();
    chopped[2] = true;
    const bites = buildBites(NAMES, chopped, prev);
    expect(bites).toHaveLength(9);
    const [a, b] = bites.slice(2, 4);
    expect(a).toEqual({ id: 'Bathroom.1', chore: 'Bathroom', label: 'Sink', prepared: true, rating: null, plate: null });
    expect(biteText(a)).toBe('Bathroom: Sink');
    expect(b.id).toBe('Bathroom.2');
    expect(b.rating).toBeNull();
    expect(b.plate).toBeNull();
  });
  it('keeps rating and plate of unchanged chores', () => {
    const prev = buildBites(NAMES, none()).map((b, i) => ({ ...b, rating: (i % 5) + 1, plate: i % 3 }));
    const chopped = none();
    chopped[0] = true;
    const bites = buildBites(NAMES, chopped, prev);
    const trash = bites.find((b) => b.id === 'Trash');
    expect(trash.rating).toBe(2);
    expect(trash.plate).toBe(1);
  });
  it('undo restores one unrated bite', () => {
    const chopped = none();
    chopped[1] = true;
    const prev = buildBites(NAMES, chopped).map((b) => ({ ...b, rating: 5, plate: 0 }));
    const bites = buildBites(NAMES, none(), prev);
    const trash = bites.find((b) => b.chore === 'Trash');
    expect(bites).toHaveLength(8);
    expect(trash).toEqual({ id: 'Trash', chore: 'Trash', label: 'Trash', prepared: false, rating: null, plate: null });
  });
  it('does not mutate its arguments', () => {
    const prev = buildBites(NAMES, none());
    const snapshot = JSON.stringify(prev);
    buildBites(NAMES, none(), prev);
    expect(JSON.stringify(prev)).toBe(snapshot);
  });
});
describe('chop a custom chore', () => {
  const list = ['Dishes', 'Windows', 'Trash'];
  it('gives "<Name> 1" and "<Name> 2" with the parent chore kept', () => {
    const bites = buildBites(list, [false, true, false]);
    expect(bites.map((b) => b.id)).toEqual(['Dishes', 'Windows.1', 'Windows.2', 'Trash']);
    expect(bites[1]).toEqual({ id: 'Windows.1', chore: 'Windows', label: 'Windows 1', prepared: false, rating: null, plate: null });
    expect(biteText(bites[2])).toBe('Windows 2');
  });
  it('keeps the prepared labels for a sample chore in the same list', () => {
    const bites = buildBites(list, [true, false, false]);
    expect(bites[0].prepared).toBe(true);
    expect(biteText(bites[1])).toBe('Dishes: Counters');
  });
  it('gives both bites of any custom chore its name as the parent', () => {
    fc.assert(fc.property(fc.string({ minLength: 1, maxLength: 24 }), (raw) => {
      const name = `${raw}!`;
      const bites = buildBites([name, 'B', 'C'], [true, false, false]);
      expect(bites[0].chore).toBe(name);
      expect(bites[1].chore).toBe(name);
      expect(biteText(bites[0]).startsWith(name)).toBe(true);
      expect(biteText(bites[1])).toBe(`${name} 2`);
    }));
  });
});
describe('colons are plain text', () => {
  const name = 'Fridge: deep clean';
  it('chops a custom chore with a colon into intact fields', () => {
    const bites = buildBites([name, 'B', 'C'], [true, false, false]);
    expect(bites[0]).toMatchObject({ id: `${name}.1`, chore: name, label: 'Fridge: deep clean 1', prepared: false });
    expect(bites[1]).toMatchObject({ chore: name, label: 'Fridge: deep clean 2', prepared: false });
    expect(biteText(bites[0])).toBe(bites[0].label);
  });
  it('gives the two row lines from the fields', () => {
    const [a] = buildBites([name, 'B', 'C'], [true, false, false]);
    expect(biteRowLines(a, true)).toEqual({ parent: 'Fridge: deep clean \u00B7', main: 'Fridge: deep clean 1' });
  });
  it('keeps a name with several colons intact through chop and rename', () => {
    const bites = buildBites(['A: B: C', 'B', 'C'], [true, false, false]);
    expect(bites[0].chore).toBe('A: B: C');
    const r = renameBite(bites, 'A: B: C.1', 'X: Y: Z');
    expect(r.ok).toBe(true);
    expect(r.bites[0]).toMatchObject({ chore: 'A: B: C', label: 'X: Y: Z' });
  });
});
describe('biteRowLines', () => {
  it('shows the parent chore above the label for sample and custom bites', () => {
    const [sink] = buildBites(NAMES, [false, false, true, false, false, false, false, false]).slice(2);
    expect(biteRowLines(sink, true)).toEqual({ parent: 'Bathroom \u00B7', main: 'Sink' });
    const [w] = buildBites(['Windows', 'B', 'C'], [true, false, false]);
    expect(biteRowLines(w, true)).toEqual({ parent: 'Windows \u00B7', main: 'Windows 1' });
  });
  it('shows the name only for an unchopped chore', () => {
    const [d] = buildBites(NAMES, none());
    expect(biteRowLines(d, false)).toEqual({ parent: null, main: 'Dishes' });
  });
  it('returns a 24 character label whole', () => {
    const label = 'x'.repeat(24);
    expect(biteRowLines({ chore: 'C', label, prepared: false }, true).main).toBe(label);
  });
});
describe('renameBite', () => {
  const chopped = () => {
    const c = none();
    c[2] = true;
    return buildBites(NAMES, c).map((b) => (b.chore === 'Bathroom' ? { ...b, rating: 4, plate: 1 } : b));
  };
  it('keeps rating, plate, id and prepared', () => {
    const r = renameBite(chopped(), 'Bathroom.1', '  Basin ');
    expect(r.ok).toBe(true);
    const bite = r.bites.find((b) => b.id === 'Bathroom.1');
    expect(bite).toEqual({ id: 'Bathroom.1', chore: 'Bathroom', label: 'Basin', prepared: true, rating: 4, plate: 1 });
    expect(biteText(bite)).toBe('Bathroom: Basin');
  });
  it('fails on a duplicate of another bite, ignoring case', () => {
    expect(renameBite(chopped(), 'Bathroom.1', 'toilet')).toMatchObject({ ok: false, reason: 'duplicate' });
  });
  it('fails on empty and 25 character names and changes nothing', () => {
    const bites = chopped();
    expect(renameBite(bites, 'Bathroom.1', '  ')).toEqual({ ok: false, bites, reason: 'empty' });
    expect(renameBite(bites, 'Bathroom.1', 'x'.repeat(25)).reason).toBe('long');
    expect(renameBite(bites, 'Bathroom.1', 'x'.repeat(24)).ok).toBe(true);
  });
  it('treats an unchanged label as a no-op, even over 24 characters', () => {
    const long = 'x'.repeat(24);
    const bites = buildBites([long, 'B', 'C'], [true, false, false]);
    expect(bites[0].label.length).toBeGreaterThan(24);
    const r = renameBite(bites, `${long}.1`, bites[0].label);
    expect(r.ok).toBe(true);
    expect(r.bites).toBe(bites);
  });
  it('fails for an unknown id', () => {
    expect(renameBite(chopped(), 'nope', 'Basin').ok).toBe(false);
  });
  it('survives a chop of a different chore', () => {
    const renamed = renameBite(chopped(), 'Bathroom.1', 'Basin').bites;
    const next = none();
    next[2] = true;
    next[0] = true;
    const after = buildBites(NAMES, next, renamed);
    expect(after.find((b) => b.id === 'Bathroom.1').label).toBe('Basin');
    expect(after.find((b) => b.id === 'Dishes.1').label).toBe('Sink');
  });
  it('is dropped by undo of its own chore', () => {
    const renamed = renameBite(chopped(), 'Bathroom.1', 'Basin').bites;
    const undone = buildBites(NAMES, none(), renamed);
    expect(undone.find((b) => b.chore === 'Bathroom').label).toBe('Bathroom');
    const rechop = (() => { const c = none(); c[2] = true; return buildBites(NAMES, c, undone); })();
    expect(rechop.find((b) => b.id === 'Bathroom.1').label).toBe('Sink');
  });
  it('does not mutate the list', () => {
    const bites = chopped();
    const snapshot = JSON.stringify(bites);
    renameBite(bites, 'Bathroom.1', 'Basin');
    expect(JSON.stringify(bites)).toBe(snapshot);
  });
});
