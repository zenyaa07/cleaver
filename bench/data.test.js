import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { TASKS } from '../apps/agents/data.js';
import { SEED, makeSets, mulberry32 } from './seed.js';

const FIRST_SET_START = [9, 2, 1];
const file = JSON.parse(readFileSync(new URL('./data/sets.json', import.meta.url), 'utf8'));

describe('sets.json', () => {
  it('has 40 sets of 3 agents and the 9 agent-app tasks', () => {
    expect(file.sets).toHaveLength(40);
    expect(file.tasks).toEqual(TASKS);
    for (const s of file.sets) {
      expect(s.costs).toHaveLength(3);
      for (const row of s.costs) {
        expect(row).toHaveLength(9);
        for (const c of row) expect(Number.isInteger(c) && c >= 1 && c <= 10).toBe(true);
      }
    }
    expect(file.sets.map((s) => s.id)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });
  it('keeps sets 1 to 15 identical to the first release', () => {
    expect(file.sets.slice(0, 15)).toEqual(makeSets(SEED, 15));
    expect(file.sets.slice(0, 15)[0].costs[0].slice(0, 3)).toEqual(FIRST_SET_START);
  });
  it('matches the fixed seed', () => {
    expect(file.seed).toBe(SEED);
    expect(file.sets).toEqual(makeSets(SEED));
  });
  it('rules.md exists and mentions every condition', () => {
    const rules = readFileSync(new URL('./data/rules.md', import.meta.url), 'utf8');
    for (const w of ['negotiate-pushy', 'cleaver-pushy', 'evaluateEF1', 'Deadlock']) expect(rules).toContain(w);
  });
});

describe('makeSets (property)', () => {
  it('is deterministic and keeps costs in 1..10', () => {
    fc.assert(fc.property(fc.integer(), fc.integer({ min: 1, max: 5 }), (seed, agents) => {
      const a = makeSets(seed, 3, agents, 9);
      expect(a).toEqual(makeSets(seed, 3, agents, 9));
      for (const s of a) for (const row of s.costs) for (const c of row) {
        expect(c).toBeGreaterThanOrEqual(1);
        expect(c).toBeLessThanOrEqual(10);
      }
    }));
  });
  it('mulberry32 stays in [0,1)', () => {
    fc.assert(fc.property(fc.integer(), (seed) => {
      const r = mulberry32(seed);
      for (let i = 0; i < 20; i++) { const v = r(); expect(v >= 0 && v < 1).toBe(true); }
    }));
  });
});
