import { describe, it, expect } from 'vitest';
import { TASKS, AGENTS, COSTS_PER_AGENT } from './data.js';
import { naiveSplit, roundRobin, evaluateEF1, compareSlowest } from '../../kit/fair.js';

describe('agents preset guard', () => {
  it('R8.1 has exactly the 9 tasks in order', () => {
    expect(TASKS).toEqual([
      'Fix login bug',
      'Write API tests',
      'Refactor auth',
      'Add dark mode',
      'Update docs',
      'Optimise query',
      'Set up CI',
      'Review PR',
      'Migrate DB',
    ]);
  });

  it('R8.2 has 3 agents with a name, a specialty and 9 positive hours', () => {
    expect(AGENTS).toHaveLength(3);
    for (const agent of AGENTS) {
      expect(typeof agent.name).toBe('string');
      expect(agent.name.length).toBeGreaterThan(0);
      expect(typeof agent.specialty).toBe('string');
      expect(agent.specialty.length).toBeGreaterThan(0);
      expect(agent.hours).toHaveLength(9);
      for (const h of agent.hours) {
        expect(Number.isFinite(h)).toBe(true);
        expect(h).toBeGreaterThan(0);
      }
    }
  });

  it('R8.5 round robin finishes the slowest agent at least 25% sooner than naive', () => {
    const naive = naiveSplit(TASKS, AGENTS.length);
    const fair = roundRobin(TASKS, COSTS_PER_AGENT);
    const { percentSooner } = compareSlowest(TASKS, COSTS_PER_AGENT, naive, fair);
    expect(percentSooner).toBeGreaterThanOrEqual(25);
  });

  it('R8.5 the round robin split passes EF1 for every pair', () => {
    const fair = roundRobin(TASKS, COSTS_PER_AGENT);
    const { ef1, pairs } = evaluateEF1(TASKS, COSTS_PER_AGENT, fair);
    expect(ef1).toBe(true);
    expect(pairs.every((p) => p.ef1)).toBe(true);
  });

  it('R8.6 each agent has its lowest hours on different tasks', () => {
    const lowest = AGENTS.map((agent) => {
      const min = Math.min(...agent.hours);
      return new Set(agent.hours.flatMap((h, i) => (h === min ? [i] : [])));
    });
    for (let a = 0; a < lowest.length; a++) {
      for (let b = a + 1; b < lowest.length; b++) {
        const shared = [...lowest[a]].filter((i) => lowest[b].has(i));
        expect(shared).toEqual([]);
      }
    }
  });
});
