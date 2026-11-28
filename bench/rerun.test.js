import { describe, it, expect } from 'vitest';
import { cappedKeys, rerunCapped } from './rerun.js';
import { ApiError } from './errors.js';
import { makeSets } from './seed.js';
const tasks = Array.from({ length: 9 }, (_, i) => `T${i}`);
const data = { tasks, sets: makeSets(20240611, 3) };
const dead = { deadlock: true, ef1: null, totals: null, bundles: null, tokens: 1435, calls: 1, at: '2025-03-02T01:00:00Z' };
const good = { deadlock: false, ef1: true, totals: [1, 1, 1], bundles: [], tokens: 800, calls: 1, at: '2025-03-02T01:00:00Z' };
const mk = () => ({ meta: { apiStatus: 'ok' }, aborted: [], runs: {
  '1:orchestrator': { ...dead }, '2:orchestrator-pushy': { ...dead }, '3:orchestrator': { ...good }, '1:negotiate': { ...dead }, '1:cleaver': { ...good } } });
const capped = { valid: false, usage: { completion_tokens: 1000 } };
const logs = { 'set1-orchestrator': [capped], 'set2-orchestrator-pushy': [capped], 'set3-orchestrator': [{ valid: true, usage: { completion_tokens: 300 } }], 'set1-negotiate': [capped] };
const readLog = (n) => logs[n] ?? [];
const answer = { content: JSON.stringify({ bundles: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] }), usage: { total_tokens: 2000 } };
function deps(extra = {}) {
  const writes = [];
  return { writes, d: { data, results: mk(), save: () => {}, chat: async () => answer, readLog, now: () => Date.parse('2025-03-02T10:00:00Z'),
    log: () => {}, writeLog: (n) => writes.push(n), ...extra } };
}
describe('cappedKeys', () => {
  it('picks only deadlocked orchestrator runs whose reply hit the cap', () => {
    expect(cappedKeys(mk(), readLog)).toEqual(['1:orchestrator', '2:orchestrator-pushy']);
  });
  it('skips runs already rerun', () => {
    const r = mk();
    r.runs['1:orchestrator'].maxTokens = 4000;
    expect(cappedKeys(r, readLog)).toEqual(['2:orchestrator-pushy']);
  });
});
describe('rerunCapped', () => {
  it('replaces only the capped runs, keeps the old ones and logs to -rerun files', async () => {
    const { d, writes } = deps();
    const before = structuredClone(d.results.runs);
    await rerunCapped(d);
    expect(d.results.runs['1:orchestrator']).toMatchObject({ maxTokens: 4000, deadlock: false, tokens: 2000 });
    expect(d.results.runs['2:orchestrator-pushy'].maxTokens).toBe(4000);
    for (const k of ['3:orchestrator', '1:negotiate', '1:cleaver']) expect(d.results.runs[k]).toEqual(before[k]);
    expect(d.results.replaced.map((x) => x.key)).toEqual(['1:orchestrator', '2:orchestrator-pushy']);
    expect(d.results.replaced[0].tokens).toBe(1435);
    expect(writes).toEqual(['set1-orchestrator-rerun', 'set2-orchestrator-pushy-rerun']);
  });
  it('keeps a still-deadlocked rerun as a deadlock', async () => {
    const { d } = deps({ chat: async () => ({ content: '', usage: { total_tokens: 4100 } }) });
    await rerunCapped(d);
    expect(d.results.runs['1:orchestrator']).toMatchObject({ deadlock: true, maxTokens: 4000 });
  });
  it('counts replaced tokens toward the cap and stops on budget', async () => {
    const { d } = deps({ limit: 3000 });
    d.results.replaced = [{ key: 'x', at: '2025-03-02T02:00:00Z', tokens: 2000 }];
    await rerunCapped(d);
    expect(d.results.meta.stopped).toBe('budget');
    expect(d.results.runs['1:orchestrator'].deadlock).toBe(true);
  });
  it('stops on an API error without changing the run', async () => {
    const { d } = deps({ chat: async () => { throw new ApiError('daily_limit', 'x'); } });
    await rerunCapped(d);
    expect(d.results.meta.stopped).toBe('api');
    expect(d.results.runs['1:orchestrator'].tokens).toBe(1435);
    expect(d.results.replaced).toEqual([]);
  });
});
