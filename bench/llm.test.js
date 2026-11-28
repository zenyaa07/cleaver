import { describe, it, expect } from 'vitest';
import { createGroqClient, MODEL } from './llm.js';
import { ApiError } from './errors.js';

const ok = (content = 'hi') => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }], usage: { total_tokens: 42 } }) });
const bad = (status, text = '', headers = {}) => ({ ok: false, status, text: async () => text, headers: { get: (k) => headers[k] ?? null } });
const make = (responses, extra = {}) => {
  const calls = [];
  const waits = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    const r = responses.shift();
    if (r instanceof Error) throw r;
    return r;
  };
  return { client: createGroqClient({ apiKey: 'k', fetchFn, sleep: async (ms) => { waits.push(ms); }, ...extra }), calls, waits };
};

describe('createGroqClient', () => {
  it('needs a key', () => {
    expect(() => createGroqClient({ apiKey: '', sleep: async () => {} })).toThrow(ApiError);
  });
  it('sends model, reasoning_effort and max_tokens and returns usage', async () => {
    const { client, calls } = make([ok('yo')]);
    const r = await client.chat([{ role: 'user', content: 'x' }]);
    expect(r).toEqual({ content: 'yo', usage: { total_tokens: 42 } });
    const sent = JSON.parse(calls[0].init.body);
    expect(sent).toMatchObject({ model: MODEL, max_tokens: 1000, reasoning_effort: 'low' });
    expect(calls[0].init.headers.authorization).toBe('Bearer k');
  });
  it('retries 429 using retry-after, then backoff', async () => {
    const { client, waits } = make([bad(429, '', { 'retry-after': '7' }), bad(429), ok()]);
    await client.chat([]);
    expect(waits).toEqual([7000, 4000]);
  });
  it('stops on a daily limit message', async () => {
    const { client } = make([bad(429, 'Rate limit reached ... tokens per day (TPD)')]);
    await expect(client.chat([])).rejects.toMatchObject({ kind: 'daily_limit' });
  });
  it('maps 401 to auth', async () => {
    const { client } = make([bad(401)]);
    await expect(client.chat([])).rejects.toMatchObject({ kind: 'auth' });
  });
  it('retries network errors and 5xx, then reports unavailable', async () => {
    const { client, waits } = make([new Error('down'), bad(503), new Error('down')], { maxRetries: 2 });
    await expect(client.chat([])).rejects.toMatchObject({ kind: 'unavailable' });
    expect(waits).toEqual([2000, 4000, 8000]);
  });
  it('treats other 4xx as unavailable at once', async () => {
    const { client, waits } = make([bad(400)]);
    await expect(client.chat([])).rejects.toMatchObject({ kind: 'unavailable' });
    expect(waits).toEqual([]);
  });
});
