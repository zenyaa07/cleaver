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

// GET answers with the labels in `existing[number]` (names as strings or label objects); other
// methods answer 200. `respond(url, init, n)` may override any call by returning a response.
function fakeFetch(respond = () => undefined, existing = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, method: init?.method, headers: init?.headers, body: init?.body });
    const custom = respond(url, init, calls.length);
    if (custom) return custom;
    if (init?.method === 'GET') {
      const number = Number(url.match(/issues\/(\d+)\/labels$/)?.[1]);
      return resp(200, {}, existing[number] ?? []);
    }
    return resp(200);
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

function expectedSequence(actions, existing) {
  const out = [];
  for (const a of actions) {
    const names = existing[a.number] ?? [];
    out.push({ url: `${API}/${a.number}/labels`, method: 'GET', headers: expectedHeaders(), body: undefined });
    for (const name of names.filter((n) => n.startsWith('agent:') && n !== a.label)) {
      out.push({
        url: `${API}/${a.number}/labels/${encodeURIComponent(name)}`,
        method: 'DELETE',
        headers: expectedHeaders(),
        body: undefined,
      });
    }
    if (!names.includes(a.label)) {
      out.push({
        url: `${API}/${a.number}/labels`,
        method: 'POST',
        headers: expectedHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ labels: [a.label] }),
      });
    }
  }
  return out;
}
const labelName = fc.string({ minLength: 1, maxLength: 12 }).map((s) => `agent:${s}`);
const actionArb = fc.record({
  number: fc.integer({ min: 1, max: 100000 }),
  label: labelName,
});
const actionsArb = fc.array(actionArb, { maxLength: 6 });
// Existing labels per issue: a mix of agent labels, other labels, and sometimes the new label itself.
const otherName = fc.constantFrom('db', 'bug', 'ui', 'agentless', 'x:agent:y');
const existingFor = (actions) =>
  fc.tuple(...actions.map((a) => fc.array(fc.oneof(labelName, otherName, fc.constant(a.label)), { maxLength: 5 }))).map((lists) => {
    const out = {};
    actions.forEach((a, i) => { out[a.number] = [...new Set(lists[i])]; });
    return out;
  });
const actionsWithExisting = actionsArb.chain((actions) => {
  const unique = actions.filter((a, i) => actions.findIndex((b) => b.number === a.number) === i);
  return existingFor(unique).map((existing) => ({ actions: unique, existing }));
});

describe('Property 12: the Writer sends exactly the expected request sequence', () => {
  // Feature: ghostcrew-github-assign, Property 12
  // **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.6**
  it('records the exact GET, DELETE, POST requests in order', async () => {
    await fc.assert(
      fc.asyncProperty(actionsWithExisting, async ({ actions, existing }) => {
        const f = fakeFetch(() => undefined, existing);
        const result = await sendLabels(REPO, actions, TOKEN, f);
        expect(result).toEqual({ ok: true, labelled: actions.length });
        expect(f.calls).toEqual(expectedSequence(actions, existing));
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
      fc.asyncProperty(statusArb, remainingArb, fc.constantFrom('get', 'delete', 'post'), async (status, remaining, failAt) => {
        const headers = remaining === undefined ? {} : { 'X-RateLimit-Remaining': remaining };
        const r = resp(status, headers);
        expect(reasonFor(status, r.headers)).toBe(expected(status, remaining));
        expect(REASONS).toContain(reasonFor(status, r.headers));
        // The issue holds agent:b, so the sequence is GET, DELETE agent:b, POST agent:a.
        const actions = [{ number: 7, label: 'agent:a' }];
        const method = failAt.toUpperCase();
        const f = fakeFetch((url, init) => (init.method === method ? r : undefined), { 7: ['agent:b'] });
        const result = await sendLabels(REPO, actions, TOKEN, f);
        if (failAt === 'delete' && status === 404) {
          // DELETE skipped, POST then succeeds
          expect(result).toEqual({ ok: true, labelled: 1 });
        } else if (failAt === 'get' && status >= 200 && status < 300) {
          // a successful GET answers with the label list, so the send goes on
          expect(result.ok).toBe(true);
        } else if (status >= 200 && status < 300) {
          expect(result.ok).toBe(true);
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
          if (init.method === 'GET') return resp(200, {}, [{ name: 'agent:old' }, { name: token }]);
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
  const one = (label = 'agent:pixel', number = 5) => [{ number, label }];
  it('on a clean issue sends GET then one POST with full url, method, headers and body', async () => {
    const f = fakeFetch();
    const result = await sendLabels(REPO, one(), TOKEN, f);
    expect(result).toEqual({ ok: true, labelled: 1 });
    expect(f.calls).toEqual([
      { url: `${API}/5/labels`, method: 'GET', headers: expectedHeaders(), body: undefined },
      {
        url: `${API}/5/labels`,
        method: 'POST',
        headers: expectedHeaders({ 'Content-Type': 'application/json' }),
        body: '{"labels":["agent:pixel"]}',
      },
    ]);
  });
  it('regression: ["db","agent:sage"] sent agent:echo gives DELETE agent:sage then POST agent:echo, db untouched', async () => {
    const f = fakeFetch(() => undefined, { 5: ['db', 'agent:sage'] });
    const result = await sendLabels(REPO, one('agent:echo'), TOKEN, f);
    expect(result).toEqual({ ok: true, labelled: 1 });
    expect(f.calls.map((c) => `${c.method} ${c.url.replace(API, '')}`)).toEqual([
      'GET /5/labels',
      'DELETE /5/labels/agent%3Asage',
      'POST /5/labels',
    ]);
    expect(f.calls[2].body).toBe('{"labels":["agent:echo"]}');
    expect(f.calls.some((c) => c.url.includes('db'))).toBe(false);
  });
  it('reads label objects as returned by the real API', async () => {
    const f = fakeFetch(() => undefined, { 5: [{ name: 'db' }, { name: 'agent:sage' }] });
    await sendLabels(REPO, one('agent:echo'), TOKEN, f);
    expect(f.calls.map((c) => c.method)).toEqual(['GET', 'DELETE', 'POST']);
  });
  it('removes every stale agent label, not just one', async () => {
    const f = fakeFetch(() => undefined, { 5: ['agent:pixel', 'agent:sage', 'ui'] });
    await sendLabels(REPO, one('agent:echo'), TOKEN, f);
    expect(f.calls.map((c) => c.method)).toEqual(['GET', 'DELETE', 'DELETE', 'POST']);
  });
  it('an issue that already has exactly the new label gets no DELETE and no POST, and still counts', async () => {
    const f = fakeFetch(() => undefined, { 5: ['db', 'agent:echo'] });
    const result = await sendLabels(REPO, one('agent:echo'), TOKEN, f);
    expect(result).toEqual({ ok: true, labelled: 1 });
    expect(f.calls.map((c) => c.method)).toEqual(['GET']);
  });
  it('an issue with the new label plus a stale one only loses the stale one', async () => {
    const f = fakeFetch(() => undefined, { 5: ['agent:sage', 'agent:echo'] });
    const result = await sendLabels(REPO, one('agent:echo'), TOKEN, f);
    expect(result).toEqual({ ok: true, labelled: 1 });
    expect(f.calls.map((c) => c.method)).toEqual(['GET', 'DELETE']);
  });
  it('encodes the label name in the DELETE url', async () => {
    const f = fakeFetch(() => undefined, { 5: ['agent:mo li'] });
    await sendLabels(REPO, one('agent:new'), TOKEN, f);
    expect(f.calls[1].url).toBe(`${API}/5/labels/agent%3Amo%20li`);
    expect(f.calls[1].headers).toEqual(expectedHeaders());
  });
  it('skips a DELETE 404 and still sends the POST', async () => {
    const f = fakeFetch((url, init) => (init.method === 'DELETE' ? resp(404) : undefined), { 5: ['agent:old'] });
    const result = await sendLabels(REPO, one('agent:new'), TOKEN, f);
    expect(result).toEqual({ ok: true, labelled: 1 });
    expect(f.calls.map((c) => c.method)).toEqual(['GET', 'DELETE', 'POST']);
  });
  it('a GET failure stops with the mapped reason and nothing else is sent', async () => {
    const cases = [
      [() => resp(401), 'unauthorized'],
      [() => resp(403), 'forbidden'],
      [() => resp(403, { 'x-ratelimit-remaining': '0' }), 'rate_limit'],
      [() => resp(404), 'forbidden'],
      [() => resp(429), 'rate_limit'],
      [() => resp(500), 'network'],
      [() => { throw new Error('offline'); }, 'network'],
    ];
    for (const [respond, reason] of cases) {
      const f = fakeFetch(respond);
      expect(await sendLabels(REPO, one(), TOKEN, f)).toEqual({ ok: false, reason, labelled: 0 });
      expect(f.calls).toHaveLength(1);
    }
  });
  it('a GET failure on a later issue reports the labelled count so far', async () => {
    const actions = [1, 2, 3].map((n) => ({ number: n, label: 'agent:a' }));
    for (const [respond, reason] of [[() => resp(401), 'unauthorized'], [() => resp(429), 'rate_limit'], [() => { throw new Error('x'); }, 'network']]) {
      const f = fakeFetch((url, init) => (init.method === 'GET' && url.includes('/3/') ? respond() : undefined));
      expect(await sendLabels(REPO, actions, TOKEN, f)).toEqual({ ok: false, reason, labelled: 2 });
    }
  });
  it('a GET that answers something other than a list maps to network', async () => {
    const f = fakeFetch((url, init) => (init.method === 'GET' ? resp(200, {}, { message: 'odd' }) : undefined));
    expect(await sendLabels(REPO, one(), TOKEN, f)).toEqual({ ok: false, reason: 'network', labelled: 0 });
  });
  it('maps POST failures 401, 403, 403 with rate-limit header, 404, 429, 500 and a thrown error', async () => {
    const run = (respond) => sendLabels(REPO, one('agent:a', 1), TOKEN, fakeFetch((u, init) => (init.method === 'POST' ? respond() : undefined)));
    expect((await run(() => resp(401))).reason).toBe('unauthorized');
    expect((await run(() => resp(403))).reason).toBe('forbidden');
    expect((await run(() => resp(403, { 'x-ratelimit-remaining': '0' }))).reason).toBe('rate_limit');
    expect((await run(() => resp(404))).reason).toBe('forbidden');
    expect((await run(() => resp(429))).reason).toBe('rate_limit');
    expect((await run(() => resp(500))).reason).toBe('network');
    expect((await run(() => { throw new Error('offline'); })).reason).toBe('network');
  });
  it('stops at the first failure and reports the labelled count', async () => {
    const actions = [1, 2, 3, 4].map((n) => ({ number: n, label: 'agent:a' }));
    const f = fakeFetch((url) => (url.includes('/3/') ? resp(403) : undefined));
    const result = await sendLabels(REPO, actions, TOKEN, f);
    expect(result).toEqual({ ok: false, reason: 'forbidden', labelled: 2 });
    expect(f.calls).toHaveLength(5); // GET+POST for 1 and 2, GET for 3
  });
  it('reports the real labelled count when fetch throws mid-send', async () => {
    const actions = [1, 2, 3].map((n) => ({ number: n, label: 'agent:a' }));
    const f = fakeFetch((url) => {
      if (url.includes('/3/')) throw new Error('down');
      return undefined;
    });
    expect(await sendLabels(REPO, actions, TOKEN, f)).toEqual({ ok: false, reason: 'network', labelled: 2 });
  });
  it('sends nothing for an empty action list', async () => {
    const f = fakeFetch();
    expect(await sendLabels(REPO, [], TOKEN, f)).toEqual({ ok: true, labelled: 0 });
    expect(f.calls).toHaveLength(0);
  });
});
