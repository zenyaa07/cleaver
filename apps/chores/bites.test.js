import { describe, it, expect } from 'vitest';
import { BITE_NAMES, biteNames, buildBites } from './bites.js';

const NAMES = ['Dishes', 'Trash', 'Bathroom', 'Vacuum', 'Laundry', 'Cooking', 'Groceries', 'Mopping'];
const none = () => Array(NAMES.length).fill(false);

describe('bite names', () => {
  it('has the prepared table for all 8 chores', () => {
    expect(Object.keys(BITE_NAMES)).toEqual(NAMES);
    expect(biteNames('Bathroom')).toEqual(['Bathroom: Sink', 'Bathroom: Toilet']);
    expect(biteNames('Trash')).toEqual(['Trash: Bags', 'Trash: Recycling and curb']);
    expect(biteNames('Mopping')).toEqual(['Mopping: Kitchen', 'Mopping: Bath and floors']);
  });

  it('falls back to "<Chore> 1" and "<Chore> 2" for unknown chores', () => {
    expect(biteNames('Windows')).toEqual(['Windows 1', 'Windows 2']);
    expect(biteNames('toString')).toEqual(['toString 1', 'toString 2']);
  });
});

describe('buildBites', () => {
  it('makes one unrated tray bite per chore when nothing is chopped', () => {
    const bites = buildBites(NAMES, none());
    expect(bites).toHaveLength(8);
    expect(bites[0]).toEqual({ id: 'Dishes', chore: 'Dishes', name: 'Dishes', rating: null, plate: null });
  });

  it('replaces a chopped chore with two unrated bites and drops its rating and plate', () => {
    const prev = buildBites(NAMES, none()).map((b) => ({ ...b, rating: 4, plate: 1 }));
    const chopped = none();
    chopped[2] = true;
    const bites = buildBites(NAMES, chopped, prev);
    expect(bites).toHaveLength(9);
    const [a, b] = bites.slice(2, 4);
    expect(a).toEqual({ id: 'Bathroom.1', chore: 'Bathroom', name: 'Bathroom: Sink', rating: null, plate: null });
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
    expect(trash).toEqual({ id: 'Trash', chore: 'Trash', name: 'Trash', rating: null, plate: null });
  });

  it('does not mutate its arguments', () => {
    const prev = buildBites(NAMES, none());
    const snapshot = JSON.stringify(prev);
    buildBites(NAMES, none(), prev);
    expect(JSON.stringify(prev)).toBe(snapshot);
  });
});
