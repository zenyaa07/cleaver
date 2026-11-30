// Tests for the GitHub label writer using a recording Fake_Fetch. No real network, no global fetch.
// Validates: Requirements 6.1-6.6, 7.3-7.7, 8.3, 13.4, 13.8

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { sendLabels, reasonFor } from './github-write.js';

const REPO = { owner: 'octo', name: 'hello' };
const API = 'https://api.github.com/repos/octo/hello/issues';
const TOKEN = 'ghp_SECRET_token_123';
const RUNS = { numRuns: 100 };

function resp(status, headers = {}, body = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => lower[String(name).toLowerCase()] ?? null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function fakeFetch(respond = () => resp(200)) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, method: init?.method, headers: init?.headers, body: init?.body });
    return respond(url, init, calls.length);
  };
  fn.calls = calls;
  return fn;
}

const expectedHeaders = (extra = {}) => ({
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  ...extra,
});

function expectedSequence(actions) {
  const out = [];
  for (const a of actions) {
    for (const name of a.removeLabels) {
      out.push({
        url: `${API}/${a.number}/labels/${encodeURIComponent(name)}`,
        method: 'DELETE',
        headers: expectedHeaders(),
        body: undefined,
      });
    }
    out.push({
      url: `${API}/${a.number}/labels`,
      method: 'POST',
      headers: expectedHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ labels: [a.label] }),
    });
  }
  return out;
}

const labelName = fc.string({ minLength: 1, maxLength: 12 }).map((s) => `agent:${s}`);
const actionArb = fc.record({
  number: fc.integer({ min: 1, max: 100000 }),
  label: labelName,
  removeLabels: fc.array(labelName, { maxLength: 3 }),
});
const actionsArb = fc.array(actionArb, { maxLength: 6 });

describe('Property 12: the Writer sends exactly the expected request sequence', () => {
  // Feature: ghostcrew-github-assign, Property 12
  // **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.6**
  it('records the exact url, method, headers and body in order', async () => {
    await fc.assert(
      fc.asyncProperty(actionsArb, async (actions) => {
        const f = fakeFetch();
        const result = await sendLabels(REPO, actions, TOKEN, f);
        expect(result).toEqual({ ok: true, labelled: actions.length });
        expect(f.calls).toEqual(expectedSequence(actions));
        for (const c of f.calls) expect(c.url.startsWith('https://api.github.com/')).toBe(true);
      }),
      RUNS,
    );
  });
});

describe('Property 13: status and headers map to one fixed Failure_Reason', () => {
  const REASONS = ['unauthorized', 'forbidden', 'rate_limit', 'network'];
  const expected = (status, remaining) => {
    if (status === 401) return 'unauthorized';
    if (status === 429) return 'rate_limit';
    if (status === 403) return remaining === '0' ? 'rate_limit' : 'forbidden';
    if (status === 404) return 'forbidden';
    return 'network';
  };

  // Feature: ghostcrew-github-assign, Property 13
  // **Validates: Requirements 7.3, 7.4, 7.5, 7.6**
  it('reasonFor and sendLabels agree with the fixed table', async () => {
    const statusArb = fc.oneof(
      fc.constantFrom(401, 403, 404, 429, 500, 502),
      fc.integer({ min: 300, max: 599 }),
    );
    const remainingArb = fc.constantFrom(undefined, '0', '1', '59', '');
    await fc.assert(
      fc.asyncProperty(statusArb, remainingArb, fc.boolean(), async (status, remaining, onDelete) => {
        const headers = remaining === undefined ? {} : { 'X-RateLimit-Remaining': remaining };
        const r = resp(status, headers);
        expect(reasonFor(status, r.headers)).toBe(expected(status, remaining));
        expect(REASONS).toContain(reasonFor(status, r.headers));

        // POST failure always maps. DELETE failure maps too, except 404 which is skipped.
        const actions = [{ number: 7, label: 'agent:a', removeLabels: onDelete ? ['agent:b'] : [] }];
        const f = fakeFetch(() => r);
        const result = await sendLabels(REPO, actions, TOKEN, f);
        if (onDelete && status === 404) {
          // DELETE skipped, POST then fails with 404 -> forbidden
          expect(result).toEqual({ ok: false, reason: 'forbidden', labelled: 0 });
        } else {
          expect(result).toEqual({ ok: false, reason: expected(status, remaining), labelled: 0 });
        }
      }),
      RUNS,
    );
  });
});

describe('Property 14: the Token never appears in the Writer output', () => {
  const tokenArb = fc.string({ minLength: 8, maxLength: 30 }).map((s) => `tok_${s}`);

  // Feature: ghostcrew-github-assign, Property 14
  // **Validates: Requirements 8.3, 13.4**
  it('returns no token text for success, error statuses, echoing bodies and thrown errors', async () => {
    const modeArb = fc.constantFrom('ok', 'status', 'echo', 'throw', 'throw-late');
    await fc.assert(
      fc.asyncProperty(tokenArb, actionsArb, modeArb, async (token, actions, mode) => {
        const f = fakeFetch((url, init, n) => {
          if (mode === 'throw' || (mode === 'throw-late' && n >= 2)) {
            throw new Error(`boom ${init.headers.Authorization} ${token}`);
          }
          if (mode === 'echo') {
            return resp(500, { 'x-echo': token }, { message: token, headers: init.headers });
          }
          if (mode === 'status') return resp(403, {}, { message: token });
          return resp(200, {}, { echo: token });
        });
        const progress = [];
        const result = await sendLabels(REPO, actions, token, f, (i, total) => progress.push([i, total]));
        expect(JSON.stringify(result)).not.toContain(token);
        expect(JSON.stringify(progress)).not.toContain(token);
        expect(Object.keys(result).sort()).toEqual(result.ok ? ['labelled', 'ok'] : ['labelled', 'ok', 'reason']);
      }),
      RUNS,
    );
  });
});

describe('sendLabels examples', () => {
  it('sends one POST with full url, method, headers and body', async () => {
    const f = fakeFetch();
    const result = await sendLabels(REPO, [{ number: 5, label: 'agent:pixel', removeLabels: [] }], TOKEN, f);
    expect(result).toEqual({ ok: true, labelled: 1 });
    expect(f.calls).toEqual([
      {
        url: `${API}/5/labels`,
        method: 'POST',
        headers: expectedHeaders({ 'Content-Type': 'application/json' }),
        body: '{"labels":["agent:pixel"]}',
      },
    ]);
  });

  it('sends DELETE before POST with an encoded label name', async () => {
    const f = fakeFetch();
    await sendLabels(REPO, [{ number: 5, label: 'agent:new', removeLabels: ['agent:mo li'] }], TOKEN, f);
    expect(f.calls.map((c) => c.method)).toEqual(['DELETE', 'POST']);
    expect(f.calls[0].url).toBe(`${API}/5/labels/agent%3Amo%20li`);
    expect(f.calls[0].headers).toEqual(expectedHeaders());
  });

  it('skips a DELETE 404 and still sends the POST', async () => {
    const f = fakeFetch((url, init) => (init.method === 'DELETE' ? resp(404) : resp(200)));
    const result = await sendLabels(REPO, [{ number: 5, label: 'agent:new', removeLabels: ['agent:old'] }], TOKEN, f);
    expect(result).toEqual({ ok: true, labelled: 1 });
    expect(f.calls.map((c) => c.method)).toEqual(['DELETE', 'POST']);
  });

  it('maps 401, 403, 403 with rate-limit header, 404, 429 and a thrown error', async () => {
    const one = [{ number: 1, label: 'agent:a', removeLabels: [] }];
    const run = (respond) => sendLabels(REPO, one, TOKEN, fakeFetch(respond));
    expect((await run(() => resp(401))).reason).toBe('unauthorized');
    expect((await run(() => resp(403))).reason).toBe('forbidden');
    expect((await run(() => resp(403, { 'x-ratelimit-remaining': '0' }))).reason).toBe('rate_limit');
    expect((await run(() => resp(404))).reason).toBe('forbidden');
    expect((await run(() => resp(429))).reason).toBe('rate_limit');
    expect((await run(() => resp(500))).reason).toBe('network');
    expect((await run(() => { throw new Error('offline'); })).reason).toBe('network');
  });

  it('stops at the first failure and reports the labelled count', async () => {
    const actions = [1, 2, 3, 4].map((n) => ({ number: n, label: 'agent:a', removeLabels: [] }));
    const f = fakeFetch((url) => (url.includes('/3/') ? resp(403) : resp(200)));
    const result = await sendLabels(REPO, actions, TOKEN, f);
    expect(result).toEqual({ ok: false, reason: 'forbidden', labelled: 2 });
    expect(f.calls).toHaveLength(3);
  });

  it('reports the real labelled count when fetch throws mid-send', async () => {
    const actions = [1, 2, 3].map((n) => ({ number: n, label: 'agent:a', removeLabels: [] }));
    const f = fakeFetch((url) => {
      if (url.includes('/3/')) throw new Error('down');
      return resp(200);
    });
    expect(await sendLabels(REPO, actions, TOKEN, f)).toEqual({ ok: false, reason: 'network', labelled: 2 });
  });

  it('sends nothing for an empty action list', async () => {
    const f = fakeFetch();
    expect(await sendLabels(REPO, [], TOKEN, f)).toEqual({ ok: true, labelled: 0 });
    expect(f.calls).toHaveLength(0);
  });
});
