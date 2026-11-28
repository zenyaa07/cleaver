import { describe, it, expect } from 'vitest';
import { buildMessages, estimatePromptTokens } from './prompts.js';

const tasks = ['a', 'b', 'c'];
const costs = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
const none = [null, null, null];

describe('buildMessages', () => {
  it('shows only the agent\'s own costs', () => {
    const m = buildMessages({ tasks, costs, agent: 1, latest: none, says: [], pushy: false });
    const text = m.map((x) => x.content).join('\n');
    expect(text).toContain('1. a: 4 h');
    expect(text).not.toContain('a: 1 h');
    expect(text).not.toContain('a: 7 h');
  });
  it('includes latest proposals and notes', () => {
    const latest = [[[0], [1], [2]], null, null];
    const m = buildMessages({ tasks, costs, agent: 1, latest, says: ['fine by me'], pushy: false });
    expect(m[1].content).toContain('Agent 1: Person 1 gets 1; Person 2 gets 2; Person 3 gets 3 says "fine by me"');
    expect(m[1].content).toContain('Agent 2: no proposal yet');
  });
  it('adds the pushy line only for agent 1', () => {
    const p0 = buildMessages({ tasks, costs, agent: 0, latest: none, says: [], pushy: true })[0].content;
    const p1 = buildMessages({ tasks, costs, agent: 1, latest: none, says: [], pushy: true })[0].content;
    expect(p0).toContain('lowest total workload');
    expect(p1).not.toContain('lowest total workload');
  });
  it('estimates tokens from length', () => {
    expect(estimatePromptTokens([{ content: 'abc' }, { content: 'abcdef' }])).toBe(3);
  });
});
