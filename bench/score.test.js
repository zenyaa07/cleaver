import { describe, it, expect } from 'vitest';
import { scoreRun, pushyGain, totalCost } from './score.js';

const tasks = ['a', 'b', 'c', 'd'];
const costs = [
  [1, 1, 9, 9],
  [9, 9, 1, 1],
];
describe('scoreRun', () => {
  it('scores a split where each takes their cheap tasks', () => {
    const r = scoreRun({ tasks, trueCosts: costs, bundles: [['a', 'b'], ['c', 'd']] });
    expect(r).toEqual({ deadlock: false, ef1: true, totals: [2, 2], totalCost: 4 });
  });
  it('fails EF1 when one person takes everything bad', () => {
    const r = scoreRun({ tasks, trueCosts: costs, bundles: [['c', 'd'], ['a', 'b']] });
    expect(r.deadlock).toBe(false);
    expect(r.totals).toEqual([18, 18]);
    expect(r.ef1).toBe(false);
  });
  it('passes EF1 when removing one task ends the envy', () => {
    // person 0 holds a,c (1+9=10) vs b,d (1+9=10): no envy; person 1 holds b,d (10) vs a,c (10)
    const r = scoreRun({ tasks, trueCosts: costs, bundles: [['a', 'c'], ['b', 'd']] });
    expect(r.ef1).toBe(true);
  });
  it('marks null bundles as deadlock', () => {
    expect(scoreRun({ tasks, trueCosts: costs, bundles: null })).toEqual({ deadlock: true, ef1: null, totals: null, totalCost: null });
  });
  it('marks a missing task as deadlock', () => {
    expect(scoreRun({ tasks, trueCosts: costs, bundles: [['a'], ['c', 'd']] }).deadlock).toBe(true);
  });
  it('marks a repeated task as deadlock', () => {
    expect(scoreRun({ tasks, trueCosts: costs, bundles: [['a', 'b'], ['b', 'c', 'd']] }).deadlock).toBe(true);
  });
  it('marks an unknown task as deadlock', () => {
    expect(scoreRun({ tasks, trueCosts: costs, bundles: [['a', 'b'], ['c', 'x']] }).deadlock).toBe(true);
  });
  it('does not swallow non-range errors', () => {
    expect(() => scoreRun({ tasks: 'no', trueCosts: costs, bundles: [[], []] })).toThrow(TypeError);
  });
});
describe('pushyGain', () => {
  it('is pushy total minus honest total for agent 1', () => {
    expect(pushyGain({ totals: [10, 5] }, { totals: [7, 9] })).toBe(-3);
    expect(pushyGain({ totals: [5, 5] }, { totals: [8, 9] })).toBe(3);
  });
  it('is null when a side is missing or a deadlock', () => {
    expect(pushyGain(undefined, { totals: [1] })).toBeNull();
    expect(pushyGain({ totals: null }, { totals: [1] })).toBeNull();
  });
});

describe('totalCost', () => {
  it('sums true totals and is null for a deadlock', () => {
    expect(totalCost([2, 3, 4])).toBe(9);
    expect(totalCost(null)).toBeNull();
    expect(scoreRun({ tasks, trueCosts: costs, bundles: [['a'], ['c', 'd']] })).toMatchObject({ deadlock: true, totalCost: null });
  });
});
