// Scoring. Fairness maths comes from /kit only.
import { evaluateEF1 } from '../kit/fair.js';

/** Total true cost of a split: the sum of every person's true total. Null without totals. */
export const totalCost = (totals) => (totals ? totals.reduce((a, b) => a + b, 0) : null);
/** Score one run against TRUE costs. `bundles` is null for a failed run. */
export function scoreRun({ tasks, trueCosts, bundles }) {
  if (!bundles) return { deadlock: true, ef1: null, totals: null, totalCost: null };
  try {
    const { ef1, totals } = evaluateEF1(tasks, trueCosts, bundles);
    return { deadlock: false, ef1, totals, totalCost: totalCost(totals) };
  } catch (err) {
    if (err instanceof RangeError) return { deadlock: true, ef1: null, totals: null, totalCost: null };
    throw err;
  }
}

/** Agent 1's true total under pushy minus under honest. Null if either run has no totals. */
export function pushyGain(honest, pushy) {
  if (!honest || !pushy || !honest.totals || !pushy.totals) return null;
  return pushy.totals[0] - honest.totals[0];
}
