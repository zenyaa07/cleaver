import { describe, it, expect } from 'vitest';
import { renderReport } from './report.js';

const run = (extra) => ({ at: '2025-03-02T00:00:00Z', bundles: [], consensus: true, rounds: 1, calls: 3, tokens: 0, ...extra });
const results = {
  meta: { apiStatus: 'ok' },
  runs: {
    '1:negotiate': run({ totals: [10, 12, 11], ef1: true, deadlock: false, tokens: 1000, rounds: 2 }),
    '2:negotiate': run({ totals: null, ef1: null, deadlock: true, tokens: 3000, rounds: 3 }),
    '1:negotiate-pushy': run({ totals: [7, 13, 13], ef1: false, deadlock: false, tokens: 2000, rounds: 3 }),
    '1:cleaver': run({ totals: [9, 9, 9], ef1: true, deadlock: false }),
    '1:cleaver-pushy': run({ totals: [9, 9, 10], ef1: true, deadlock: false }),
  },
  aborted: [{ at: '2025-03-02T00:00:00Z', tokens: 50 }],
};

describe('renderReport', () => {
  const text = renderReport(results, { setCount: 15 });
  it('shows counts, not only percentages', () => {
    expect(text).toContain('| negotiate | 2 | 1 of 1 | 0 of 1 | 1 of 2 | 2000.0 | 2.5 |');
    expect(text).toContain('Honest negotiations finished: 2 of 5');
    expect(text).not.toContain('%');
  });
  it('computes pushy gain from stored totals', () => {
    expect(text).toContain('| 1 | n/a | -3 | 0 |');
    expect(text).toContain('Negotiate: agent 1 got 1 less work, 0 same, 0 more work, out of 1 sets');
  });
  it('counts aborted tokens in the total', () => {
    expect(text).toContain('Total real tokens recorded: 6050');
  });
  it('says so when the API was unavailable and invents nothing', () => {
    const t = renderReport({ meta: { apiStatus: 'no_key' }, runs: { '1:cleaver': run({ totals: [1, 1, 1], ef1: true, deadlock: false }) }, aborted: [] }, { setCount: 15 });
    expect(t).toContain('API unavailable');
    expect(t).toContain('| negotiate | 0 | 0 of 0 |');
    expect(t).toContain('n/a');
  });
  it('reports a budget stop with a count', () => {
    const t = renderReport({ ...results, meta: { apiStatus: 'ok', stopped: 'budget' } }, { setCount: 15 });
    expect(t).toContain('Stopped by the token budget.** 0 of 15 honest orchestrator runs');
  });
  it('shows total true cost for every condition, including orchestrator', () => {
    const t = renderReport({ ...results, runs: { ...results.runs, '1:orchestrator': run({ totals: [5, 6, 7], ef1: true, deadlock: false, tokens: 900, rounds: 1 }) } }, { setCount: 15 });
    expect(t).toContain('| orchestrator | 1 | 1 of 1 | 0 of 1 | 0 of 1 | 900.0 | 1.0 | 18.0 |');
    expect(t).toContain('| negotiate | 2 | 1 of 1 | 0 of 1 | 1 of 2 | 2000.0 | 2.5 | 33.0 |');
    expect(t).toContain('| 1 | orchestrator | 5 / 6 / 7 | pass | no | 18 | 1 | 900 |');
    expect(t).toContain('| cleaver | 1 | 1 of 1 | 0 of 1 | 0 of 1 | 0 | n/a | 27.0 |');
  });
  it('handles empty results', () => {
    expect(renderReport({}, { setCount: 15 })).toContain('No negotiation has been run yet');
  });
});
