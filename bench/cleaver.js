// Cleaver condition: agents state costs, /kit roundRobin deals the tasks.
import { roundRobin } from '../kit/fair.js';

/** Fixed lie of the pushy agent (see data/rules.md). */
export const inflate = (row) => row.map((c) => Math.min(10, c * 2));

/** Costs each agent states: true costs, except agent 1 when pushy. */
export function statedCosts(trueCosts, pushy) {
  return trueCosts.map((row, a) => (pushy && a === 0 ? inflate(row) : [...row]));
}

/** Bundles of task names, one per agent. */
export function runCleaver({ tasks, trueCosts, pushy = false }) {
  return roundRobin(tasks, statedCosts(trueCosts, pushy));
}
