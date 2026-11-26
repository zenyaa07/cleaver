import { describe, it, expect } from 'vitest';
import { cutterGhost } from './ghost.js';

describe('cutterGhost', () => {
  it('judges the plate the cutter holds, not the roommate index (cutter holds plate 2)', () => {
    // Cutter is roommate 0 but holds plate index 2 (total 1, a minimum): no ghost.
    const r = cutterGhost({ totals: [5, 4, 1], owner: [1, 2, 0], cutter: 0 });
    expect(r.cutterPlate).toBe(2);
    expect(r.show).toBe(false);
  });

  it('shows the ghost with the cutter letter when another plate is strictly lower', () => {
    const r = cutterGhost({ totals: [1, 4, 5], owner: [1, 2, 0], cutter: 0 });
    expect(r.cutterPlate).toBe(2);
    expect(r.show).toBe(true);
    expect(r.label).toBe('Envy ghost: Roommate A would swap');
    expect(cutterGhost({ totals: [1, 4, 5], owner: [0, 2, 1], cutter: 2 }).label).toBe(
      'Envy ghost: Roommate C would swap',
    );
  });

  it('equal totals show no ghost', () => {
    expect(cutterGhost({ totals: [3, 3], owner: [1, 0], cutter: 0 }).show).toBe(false);
  });

  it('no ghost when the cutter holds no plate', () => {
    expect(cutterGhost({ totals: [3, 1], owner: [1, 1], cutter: 0 }).show).toBe(false);
  });
});
