import { describe, it, expect } from 'vitest';
import { runNegotiation, worstCaseTokens } from './negotiate.js';
import { ApiError } from './errors.js';

const tasks = ['a', 'b', 'c'];
const costs = [[1, 2, 3], [3, 2, 1], [2, 2, 2]];
const reply = (bundles, tokens = 100) => ({ content: JSON.stringify({ bundles, say: 'ok' }), usage: { total_tokens: tokens } });

describe('runNegotiation', () => {
  it('stops at consensus after three calls', async () => {
    const chat = async () => reply([[0], [1], [2]].map((b) => b.map((i) => i + 1)));
    const r = await runNegotiation({ tasks, costs, chat });
    expect(r).toMatchObject({ consensus: true, calls: 3, rounds: 1, tokens: 300 });
    expect(r.bundles).toEqual([['a'], ['b'], ['c']]);
  });
  it('runs 9 calls when agents disagree and takes the last proposal', async () => {
    let k = 0;
    const chat = async () => (k++ % 3 === 0 ? reply([[1, 2, 3], [], []]) : reply([[], [1, 2, 3], []]));
    const r = await runNegotiation({ tasks, costs, chat });
    expect(r).toMatchObject({ consensus: false, calls: 9, rounds: 3, tokens: 900 });
    expect(r.bundles).toEqual([[], ['a', 'b', 'c'], []]);
  });
  it('is a deadlock (null bundles) when the last reply is invalid', async () => {
    let k = 0;
    const chat = async () => (++k < 9 ? reply([[1], [2], [3, 1]]) : { content: 'nope', usage: { total_tokens: 5 } });
    const r = await runNegotiation({ tasks, costs, chat });
    expect(r.bundles).toBeNull();
    expect(r.calls).toBe(9);
  });
  it('keeps going past one invalid reply', async () => {
    let k = 0;
    const chat = async () => (k++ === 0 ? { content: '', usage: { total_tokens: 1 } } : reply([[1], [2], [3]]));
    const r = await runNegotiation({ tasks, costs, chat });
    expect(r.consensus).toBe(true);
    expect(r.calls).toBe(4);
  });
  it('logs every call and passes only the agent\'s costs', async () => {
    const seen = [];
    await runNegotiation({ tasks, costs, chat: async () => reply([[1], [2], [3]]), onCall: (e) => seen.push(e) });
    expect(seen.map((e) => e.agent)).toEqual([0, 1, 2]);
    expect(seen[1].messages[1].content).toContain('a: 3 h');
    expect(seen[1].messages[1].content).not.toContain('a: 1 h');
  });
  it('rethrows API errors with tokens so far', async () => {
    let k = 0;
    const chat = async () => { if (k++ === 2) throw new ApiError('unavailable', 'x'); return reply([[1], [], []], 50); };
    await expect(runNegotiation({ tasks, costs, chat })).rejects.toMatchObject({ kind: 'unavailable', tokensSoFar: 100 });
  });
  it('worst case grows with rounds and covers max_tokens', () => {
    const w = worstCaseTokens({ tasks, costs });
    expect(w).toBeGreaterThan(9 * 1000);
    expect(worstCaseTokens({ tasks, costs, maxRounds: 1 })).toBeLessThan(w);
  });
});
