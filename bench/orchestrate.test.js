import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { runOrchestrator, worstCaseOrchestrator } from './orchestrate.js';
import { orchestratorMessages } from './prompts.js';
import { ApiError } from './errors.js';
const tasks = ['a', 'b', 'c'];
const stated = [[1, 2, 3], [3, 2, 1], [2, 2, 2]];
const ok = (bundles, tokens = 50) => async () => ({ content: JSON.stringify({ bundles, say: 'x' }), usage: { total_tokens: tokens } });
describe('orchestratorMessages', () => {
  it('holds all agents costs, every task, and the fairness request', () => {
    const text = orchestratorMessages({ tasks, stated }).map((m) => m.content).join('\n');
    expect(text).toContain('split the tasks fairly between the agents');
    for (const a of [1, 2, 3]) expect(text).toContain(`Agent ${a} stated costs`);
    for (const t of tasks) expect(text).toContain(t);
  });
});
describe('runOrchestrator', () => {
  it('makes exactly one call and maps task numbers to names', async () => {
    let n = 0;
    const chat = async (m) => { n++; return ok([[1], [2], [3]])(m); };
    const r = await runOrchestrator({ tasks, stated, chat });
    expect(n).toBe(1);
    expect(r).toMatchObject({ bundles: [['a'], ['b'], ['c']], calls: 1, tokens: 50, consensus: null });
  });
  it('gives null bundles for an invalid reply and still counts tokens', async () => {
    const chat = async () => ({ content: '{"bundles":[[1],[2]', usage: { total_tokens: 70 } });
    const r = await runOrchestrator({ tasks, stated, chat });
    expect(r.bundles).toBeNull();
    expect(r.tokens).toBe(70);
  });
  it('null bundles when a task is repeated', async () => {
    const r = await runOrchestrator({ tasks, stated, chat: ok([[1, 2], [2], [3]]) });
    expect(r.bundles).toBeNull();
  });
  it('passes API errors up with tokensSoFar', async () => {
    const chat = async () => { throw new ApiError('auth', 'x'); };
    await expect(runOrchestrator({ tasks, stated, chat })).rejects.toMatchObject({ kind: 'auth', tokensSoFar: 0 });
  });
  it('logs the call', async () => {
    const seen = [];
    await runOrchestrator({ tasks, stated, chat: ok([[1], [2], [3]]), onCall: (e) => seen.push(e) });
    expect(seen).toHaveLength(1);
    expect(seen[0].valid).toBe(true);
  });
  it('worst case grows with the task list and includes max_tokens', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 12 }), (n) => {
      const t = Array.from({ length: n }, (_, i) => `task ${i}`);
      const s = [0, 1, 2].map(() => t.map(() => 5));
      expect(worstCaseOrchestrator({ tasks: t, stated: s })).toBeGreaterThan(1000);
    }));
  });
});
