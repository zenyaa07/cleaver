import { describe, it, expect } from 'vitest';
import { runBench, jobsFor } from './runner.js';
import { ApiError } from './errors.js';
import { makeSets } from './seed.js';

const tasks = Array.from({ length: 9 }, (_, i) => `T${i}`);
const data = { tasks, sets: makeSets() };
const consensusChat = (tokens = 100) => async () => ({
  content: JSON.stringify({ bundles: [[1, 2, 3], [4, 5, 6], [7, 8, 9]], say: 'ok' }),
  usage: { total_tokens: tokens },
});
function deps(extra = {}) {
  const logs = [];
  const saves = [];
  const d = {
    data, setIds: [1, 2, 9], results: { meta: {}, runs: {}, aborted: [] }, chat: consensusChat(),
    now: () => Date.parse('2025-03-02T10:00:00Z'), save: (r) => saves.push(Object.keys(r.runs).length),
    log: (t) => logs.push(t), writeLog: (n, e) => logs.push([n, e]), ...extra,
  };
  return { d, logs, saves };
}

describe('runBench', () => {
  it('runs cleaver and negotiation for each set, with pushy only on sets 1 to 8', async () => {
    const { d, saves } = deps();
    await runBench(d);
    expect(Object.keys(d.results.runs).sort()).toEqual([
      '1:cleaver', '1:cleaver-pushy', '1:negotiate', '1:negotiate-pushy', '1:orchestrator', '1:orchestrator-pushy',
      '2:cleaver', '2:cleaver-pushy', '2:negotiate', '2:negotiate-pushy', '2:orchestrator', '2:orchestrator-pushy',
      '9:cleaver', '9:cleaver-pushy', '9:orchestrator', '9:orchestrator-pushy',
    ].sort());
    expect(saves.length).toBeGreaterThanOrEqual(10);
    expect(d.results.runs['1:orchestrator']).toMatchObject({ calls: 1, tokens: 100, deadlock: false });
    expect(d.results.runs['1:orchestrator'].totalCost).toBe(d.results.runs['1:orchestrator'].totals.reduce((a, b) => a + b, 0));
    expect(d.results.runs['1:negotiate']).toMatchObject({ tokens: 300, rounds: 1, consensus: true, deadlock: false });
    expect(d.results.meta).toMatchObject({ apiStatus: 'ok', stopped: null });
  });
  it('does not rerun stored results', async () => {
    const { d } = deps();
    await runBench(d);
    let calls = 0;
    const again = { ...d, chat: async () => { calls++; return consensusChat()(); } };
    await runBench(again);
    expect(calls).toBe(0);
  });
  it('without a key it still computes cleaver and records no_key', async () => {
    const { d } = deps({ chat: null });
    await runBench(d);
    expect(Object.keys(d.results.runs).every((k) => k.includes('cleaver'))).toBe(true);
    expect(d.results.meta.apiStatus).toBe('no_key');
  });
  it('stops before a negotiation that could pass the limit', async () => {
    const { d } = deps({ limit: 1000 });
    await runBench(d);
    expect(d.results.meta.stopped).toBe('budget');
    expect(Object.keys(d.results.runs).filter((k) => !k.includes('cleaver'))).toEqual([]);
  });
  it('counts tokens from earlier runs the same day', async () => {
    const { d } = deps({ limit: 30000, setIds: [1] });
    d.results.runs['5:negotiate'] = { at: '2025-03-02T01:00:00Z', tokens: 29000 };
    await runBench(d);
    expect(d.results.meta.stopped).toBe('budget');
  });
  it('records an API failure, keeps tokens spent, and stops', async () => {
    let k = 0;
    const { d } = deps({ setIds: [1] });
    // calls 1 and 2 return different proposals (no consensus); call 3 throws
    d.chat = async (m) => {
      if (m[0].content.startsWith('You are an orchestrator')) return consensusChat()();
      if (++k > 2) throw new ApiError('daily_limit', 'x');
      return { content: JSON.stringify({ bundles: [[1], [2], [3, 4, 5, 6, 7, 8, 9]] }), usage: { total_tokens: 50 } };
    };
    await runBench(d);
    expect(d.results.aborted).toEqual([expect.objectContaining({ set: 1, tokens: 100, reason: 'daily_limit' })]);
    expect(d.results.meta).toMatchObject({ apiStatus: 'daily_limit', stopped: 'api' });
    expect(d.results.runs['1:negotiate']).toBeUndefined();
    expect(d.results.runs['1:cleaver']).toBeDefined();
  });
  it('rethrows unexpected errors', async () => {
    const { d } = deps({ chat: async () => { throw new TypeError('bug'); }, setIds: [1] });
    await expect(runBench(d)).rejects.toThrow(TypeError);
  });
  it('limits pushy and negotiation by set number', () => {
    expect(jobsFor('negotiate', 5)).toEqual([false, true]);
    expect(jobsFor('negotiate', 6)).toEqual([]);
    expect(jobsFor('orchestrator', 20)).toEqual([false, true]);
    expect(jobsFor('orchestrator', 21)).toEqual([false]);
    expect(jobsFor('orchestrator', 40)).toEqual([false]);
  });
  it('runs every orchestrator call before any negotiation', async () => {
    const order = [];
    const { d } = deps({ setIds: [1, 2], writeLog: (n) => order.push(n.split('-').slice(1).join('-')) });
    await runBench(d);
    const firstNeg = order.findIndex((n) => n.startsWith('negotiate'));
    const lastOrch = order.map((n) => n.startsWith('orchestrator')).lastIndexOf(true);
    expect(lastOrch).toBeLessThan(firstNeg);
  });
  it('counts an orchestrator failure as aborted and stops', async () => {
    const { d } = deps({ setIds: [1], chat: async () => { throw new ApiError('auth', 'x'); } });
    await runBench(d);
    expect(d.results.aborted).toEqual([expect.objectContaining({ set: 1, condition: 'orchestrator', reason: 'auth' })]);
    expect(d.results.meta.stopped).toBe('api');
  });
  it('writes a log entry for every call', async () => {
    const { d, logs } = deps({ setIds: [1] });
    await runBench(d);
    expect(logs.filter((l) => Array.isArray(l) && l[0] === 'set1-negotiate')).toHaveLength(3);
  });
});
