import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { roundRobin, evaluateEF1 } from '../../kit/fair.js';

// Valid table: 2-12 tasks, 2-4 agents, hours 0-99 in 0.5 steps.
const hours = fc.integer({ min: 0, max: 198 }).map((n) => n / 2);
const table = fc
  .record({ tasks: fc.integer({ min: 2, max: 12 }), agents: fc.integer({ min: 2, max: 4 }) })
  .chain(({ tasks, agents }) =>
    fc.array(fc.array(hours, { minLength: tasks, maxLength: tasks }), {
      minLength: agents,
      maxLength: agents,
    }),
  );

describe('crew table EF1', () => {
  it('Feature: ghostcrew-custom, Property 5: Edited tables satisfy EF1', () => {
    // **Validates: Requirements 15.4, 13.1**
    fc.assert(
      fc.property(table, (costs) => {
        const tasks = costs[0].map((_, i) => `task-${i}`);
        const result = evaluateEF1(tasks, costs, roundRobin(tasks, costs));
        expect(result.ef1).toBe(true);
        for (const pair of result.pairs) expect(pair.ef1).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
