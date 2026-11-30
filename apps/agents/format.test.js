import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { formatHours, costRowLines, costRowAnnouncement } from './format.js';
import { TASKS, COSTS_PER_AGENT } from './data.js';
import { naiveSplit, roundRobin, totalCost, compareSlowest } from '../../kit/fair.js';

const mk = (naive, fair, baselineFinish = 10, fairFinish = 8) => ({
  cost: { naive: { total: naive }, fair: { total: fair } },
  compare: { baselineFinish, fairFinish },
});

describe('formatHours', () => {
  it('rounds to one decimal and appends " h"', () => {
    expect(formatHours(41)).toBe('41.0 h');
    expect(formatHours(12.5)).toBe('12.5 h');
    expect(formatHours(12.46)).toBe('12.5 h');
  });
});

describe('costRowLines', () => {
  // Validates: Requirements 10.3, 10.7
  it('adds "Z h less" when fair is lower than naive', () => {
    const { cost, compare } = mk(41, 38.5);
    const { total } = costRowLines(cost, compare);
    expect(total).toBe('Total agent-hours: naive 41.0 h, fair 38.5 h (2.5 h less)');
  });

  // Validates: Requirements 10.4, 10.8
  it('uses no less/more wording when totals are equal', () => {
    const { cost, compare } = mk(12.5, 12.5);
    const { total, slowest } = costRowLines(cost, compare);
    expect(total).toBe('Total agent-hours: naive 12.5 h, fair 12.5 h');
    expect(`${total} ${slowest}`).not.toMatch(/less|more/i);
  });

  // Validates: Requirements 10.4, 10.8
  it('uses no less/more wording when fair is greater than naive', () => {
    const { cost, compare } = mk(40, 41);
    const { total, slowest } = costRowLines(cost, compare);
    expect(total).toBe('Total agent-hours: naive 40.0 h, fair 41.0 h');
    expect(`${total} ${slowest}`).not.toMatch(/less|more/i);
  });

  it('formats the slowest-agent line with one decimal', () => {
    const { cost, compare } = mk(41, 41, 12.5, 9);
    expect(costRowLines(cost, compare).slowest).toBe(
      'Slowest agent finishes: naive 12.5 h, fair 9.0 h',
    );
  });

  // Validates: Requirements 17.3
  it('never mentions money or demo for any totals', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 500, noNaN: true }),
        fc.double({ min: 0, max: 500, noNaN: true }),
        fc.double({ min: 0, max: 500, noNaN: true }),
        fc.double({ min: 0, max: 500, noNaN: true }),
        (n, f, b, ff) => {
          const { cost, compare } = mk(n, f, b, ff);
          const lines = costRowLines(cost, compare);
          const all = costRowAnnouncement('Fair crew.', lines);
          expect(all).not.toMatch(/[$€£¥]|money|dollar|price|demo/i);
          if (f >= n) expect(all).not.toMatch(/less|more/i);
        },
      ),
    );
  });
});

describe('costRowAnnouncement', () => {
  it('joins headline, total line and slowest line exactly', () => {
    const { cost, compare } = mk(41, 38.5, 12.5, 9);
    const lines = costRowLines(cost, compare);
    expect(costRowAnnouncement('Fair split ready.', lines)).toBe(
      'Fair split ready. Total agent-hours: naive 41.0 h, fair 38.5 h (2.5 h less). Slowest agent finishes: naive 12.5 h, fair 9.0 h.',
    );
  });
});

describe('costRowLines on the unedited Sample (Kit numbers)', () => {
  // Validates: Requirements 10.10, 15.3
  it('matches the documented Sample Cost_Row text', () => {
    const naive = naiveSplit(TASKS, COSTS_PER_AGENT.length);
    const fair = roundRobin(TASKS, COSTS_PER_AGENT);
    const cost = {
      naive: totalCost(TASKS, COSTS_PER_AGENT, naive),
      fair: totalCost(TASKS, COSTS_PER_AGENT, fair),
    };
    const compare = compareSlowest(TASKS, COSTS_PER_AGENT, naive, fair);
    const lines = costRowLines(cost, compare);
    expect(lines.total).toBe('Total agent-hours: naive 41.0 h, fair 26.0 h (15.0 h less)');
    expect(lines.slowest).toBe('Slowest agent finishes: naive 18.0 h, fair 11.0 h');
  });
});
