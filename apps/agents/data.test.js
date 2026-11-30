import { describe, it, expect } from 'vitest';
import {
  TASKS, AGENTS, COSTS_PER_AGENT, AREA_KEYS, AREA_LABELS, KEYWORD_TABLE, STRENGTH_KEYS, STRENGTH_LABELS,
  DEFAULT_STRENGTHS, HOURS_MATCH, HOURS_GENERAL, HOURS_OTHER, HOURS_NO_AREA, HOUR_MIN, HOUR_MAX, HOUR_STEP,
  KIRO_INPUT_MAX, KIRO_NAME_MAX, SOURCE_KEYS, SOURCE_LABELS, MSG_KIRO_TOO_LONG, MSG_KIRO_TOO_FEW, MSG_KIRO_SUCCESS,
  TASK_MAX,
} from './data.js';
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
// Strengths, areas and estimate constants (ghostcrew-strengths).
describe('strength and estimate constants', () => {
  it('has the five Areas in table order, each with a label, and no empty keyword', () => {
    expect(AREA_KEYS).toEqual(['frontend', 'backend', 'infra', 'docs', 'testing']);
    expect(KEYWORD_TABLE.map((row) => row.area)).toEqual(AREA_KEYS);
    for (const row of KEYWORD_TABLE) {
      expect(AREA_LABELS[row.area]).toBeTruthy();
      expect(row.keywords.length).toBeGreaterThan(0);
      for (const word of row.keywords) expect(word).toMatch(/^[a-z0-9]+$/);
    }
  });
  it('offers the Strength options Front end, Back end, Infra, Docs, Testing, General in that order', () => {
    expect(STRENGTH_KEYS.map((key) => STRENGTH_LABELS[key])).toEqual([
      'Front end', 'Back end', 'Infra', 'Docs', 'Testing', 'General',
    ]);
  });
  it('gives every Sample agent a default Strength', () => {
    for (const agent of AGENTS) expect(STRENGTH_KEYS).toContain(DEFAULT_STRENGTHS[agent.name]);
  });
  it('keeps every starting hour value inside HOUR_MIN..HOUR_MAX in HOUR_STEP steps', () => {
    for (const h of [HOURS_MATCH, HOURS_GENERAL, HOURS_OTHER, HOURS_NO_AREA]) {
      expect(h).toBeGreaterThanOrEqual(HOUR_MIN);
      expect(h).toBeLessThanOrEqual(HOUR_MAX);
      expect(Number.isInteger(h / HOUR_STEP)).toBe(true);
    }
    expect(HOURS_MATCH).toBeLessThan(HOURS_GENERAL);
    expect(HOURS_GENERAL).toBeLessThan(HOURS_OTHER);
  });
});
// Kiro import constants (ghostcrew-strengths).
describe('Kiro import constants', () => {
  it('holds the limits, the two sources and the fixed messages', () => {
    expect(KIRO_INPUT_MAX).toBe(50000);
    expect(KIRO_NAME_MAX).toBe(40);
    expect(TASK_MAX).toBe(12);
    expect(SOURCE_KEYS.map((key) => SOURCE_LABELS[key])).toEqual(['GitHub issues', 'Kiro tasks.md']);
    expect(MSG_KIRO_TOO_LONG).toBe('That file is too long.');
    expect(MSG_KIRO_TOO_FEW).toBe('Need at least 2 tasks.');
    expect(MSG_KIRO_SUCCESS).toContain('{n}');
  });
});
