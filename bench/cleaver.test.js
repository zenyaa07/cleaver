import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { runCleaver, statedCosts, inflate } from './cleaver.js';
import { scoreRun } from './score.js';

const validSet = fc.record({
  agents: fc.integer({ min: 2, max: 5 }),
  taskCount: fc.integer({ min: 1, max: 12 }),
}).chain(({ agents, taskCount }) => fc.record({
  tasks: fc.constant(Array.from({ length: taskCount }, (_, i) => `Task ${i}`)),
  trueCosts: fc.array(fc.array(fc.integer({ min: 0, max: 10 }), { minLength: taskCount, maxLength: taskCount }),
    { minLength: agents, maxLength: agents }),
}));

describe('Cleaver condition', () => {
  it('always returns an EF1 split for honest agents (property)', () => {
    fc.assert(fc.property(validSet, ({ tasks, trueCosts }) => {
      const bundles = runCleaver({ tasks, trueCosts });
      const s = scoreRun({ tasks, trueCosts, bundles });
      expect(s.deadlock).toBe(false);
      expect(s.ef1).toBe(true);
    }), { numRuns: 300 });
  });
  it('is EF1 under the stated costs when agent 1 is pushy (property)', () => {
    fc.assert(fc.property(validSet, ({ tasks, trueCosts }) => {
      const stated = statedCosts(trueCosts, true);
      const s = scoreRun({ tasks, trueCosts: stated, bundles: runCleaver({ tasks, trueCosts, pushy: true }) });
      expect(s.ef1).toBe(true);
    }), { numRuns: 200 });
  });
  it('assigns every task exactly once', () => {
    fc.assert(fc.property(validSet, ({ tasks, trueCosts }) => {
      expect(runCleaver({ tasks, trueCosts }).flat().sort()).toEqual([...tasks].sort());
    }));
  });
  it('inflates only agent 1 and caps at 10', () => {
    expect(inflate([1, 4, 5, 9])).toEqual([2, 8, 10, 10]);
    const costs = [[1, 2], [3, 4], [5, 6]];
    expect(statedCosts(costs, true)).toEqual([[2, 4], [3, 4], [5, 6]]);
    expect(statedCosts(costs, false)).toEqual(costs);
  });
  it('does not mutate the costs', () => {
    const costs = [[1, 2], [3, 4]];
    statedCosts(costs, true);
    expect(costs).toEqual([[1, 2], [3, 4]]);
  });
});
