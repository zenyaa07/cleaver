// Envy ghost decision for the Own step. Display only: the kit decides envy (cutterEnvies).
import { cutterEnvies } from '../../kit/fair.js';

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * @param {{totals: number[], owner: number[], cutter: number}} ctx
 *   `totals` come from the kit's plateTotals; `owner[p]` is the roommate holding plate p.
 * @returns {{show: boolean, cutterPlate: number, label: string}}
 */
export function cutterGhost({ totals, owner, cutter }) {
  const cutterPlate = owner.indexOf(cutter);
  const label = `Envy ghost: Roommate ${LETTERS[cutter]} would swap`;
  if (cutterPlate < 0) return { show: false, cutterPlate, label };
  return { show: cutterEnvies(totals, cutterPlate), cutterPlate, label };
}
