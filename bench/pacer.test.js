import { describe, it, expect } from 'vitest';
import { createPacer, withPacing } from './pacer.js';

function clock() {
  let t = 0;
  const waits = [];
  return { now: () => t, sleep: async (ms) => { waits.push(ms); t += ms; }, waits, advance: (ms) => { t += ms; } };
}
describe('createPacer', () => {
  it('does not wait on the first call', async () => {
    const c = clock();
    await createPacer(c).wait(500);
    expect(c.waits).toEqual([]);
  });
  it('keeps the minimum gap between calls', async () => {
    const c = clock();
    const p = createPacer(c);
    await p.wait(100); p.record(100);
    await p.wait(100);
    expect(c.waits).toEqual([2500]);
  });
  it('waits for the minute window when tokens would exceed the limit', async () => {
    const c = clock();
    const p = createPacer({ ...c, tokensPerMinute: 1000, minGapMs: 0 });
    await p.wait(100); p.record(900);
    await p.wait(300);
    expect(c.waits).toEqual([60000]);
  });
  it('lets a single oversized call through when the window is empty', async () => {
    const c = clock();
    await createPacer({ ...c, tokensPerMinute: 100, minGapMs: 0 }).wait(500);
    expect(c.waits).toEqual([]);
  });
});
describe('withPacing', () => {
  it('waits, calls, then records real tokens', async () => {
    const c = clock();
    const p = createPacer({ ...c, tokensPerMinute: 1000, minGapMs: 0 });
    const chat = withPacing(async () => ({ content: 'x', usage: { total_tokens: 900 } }), p, () => 200);
    await chat([]);
    await chat([]);
    expect(c.waits).toEqual([60000]);
  });
});
