// Example tests for the Issue_Loader using a Fake_Fetch. No real network, no global fetch.
// Validates: Requirements 3.1-3.8, 4.1, 16.3, 16.4, 16.6

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { fetchOpenIssues } from './github.js';
import { issuesToCrewData, createCrewData } from './crew.js';
import { TASK_MAX, TASK_MIN } from './data.js';

const SLUG = 'octo/hello';
const URL = 'https://api.github.com/repos/octo/hello/issues?state=open&per_page=30';

// Builds a fake response and records every call made to the fake fetch.
function fakeResponse(status, body) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

function fakeFetch(respond) {
  const calls = [];
  const fn = async (...args) => {
    calls.push(args);
    return respond(...args);
  };
  fn.calls = calls;
  return fn;
}

const issue = (number, title, extra = {}) => ({ number, title, ...extra });

describe('fetchOpenIssues with Fake_Fetch', () => {
  it('returns { number, title } only and drops extra fields', async () => {
    const f = fakeFetch(() =>
      fakeResponse(200, [
        issue(1, 'One', { body: 'x', user: { login: 'a' }, labels: [] }),
        issue(2, 'Two', { state: 'open' }),
      ]),
    );
    const result = await fetchOpenIssues(SLUG, f);
    expect(result).toEqual({
      ok: true,
      issues: [
        { number: 1, title: 'One' },
        { number: 2, title: 'Two' },
      ],
    });
    for (const i of result.issues) expect(Object.keys(i).sort()).toEqual(['number', 'title']);
  });

  it('skips pull requests', async () => {
    const f = fakeFetch(() =>
      fakeResponse(200, [
        issue(1, 'A'),
        issue(2, 'PR', { pull_request: { url: 'u' } }),
        issue(3, 'B'),
      ]),
    );
    const result = await fetchOpenIssues(SLUG, f);
    expect(result.issues.map((i) => i.number)).toEqual([1, 3]);
  });

  it('maps 404 to not_found', async () => {
    expect(await fetchOpenIssues(SLUG, fakeFetch(() => fakeResponse(404, {})))).toEqual({
      ok: false,
      reason: 'not_found',
    });
  });

  it.each([403, 429])('maps %i to rate_limit', async (status) => {
    expect(await fetchOpenIssues(SLUG, fakeFetch(() => fakeResponse(status, {})))).toEqual({
      ok: false,
      reason: 'rate_limit',
    });
  });

  it('maps a rejected fetch to network', async () => {
    const f = fakeFetch(() => Promise.reject(new Error('down')));
    expect(await fetchOpenIssues(SLUG, f)).toEqual({ ok: false, reason: 'network' });
  });

  it('maps a synchronously thrown fetch to network', async () => {
    const f = () => {
      throw new Error('boom');
    };
    expect(await fetchOpenIssues(SLUG, f)).toEqual({ ok: false, reason: 'network' });
  });

  it('maps 500 to network', async () => {
    expect(await fetchOpenIssues(SLUG, fakeFetch(() => fakeResponse(500, [])))).toEqual({
      ok: false,
      reason: 'network',
    });
  });

  it('maps a non-array body to network', async () => {
    const f = fakeFetch(() => fakeResponse(200, { message: 'nope' }));
    expect(await fetchOpenIssues(SLUG, f)).toEqual({ ok: false, reason: 'network' });
  });

  it('returns too_few when fewer than 2 issues remain after dropping pull requests', async () => {
    const f = fakeFetch(() =>
      fakeResponse(200, [issue(1, 'A'), issue(2, 'PR', { pull_request: {} }), issue(3, 'PR2', { pull_request: {} })]),
    );
    expect(await fetchOpenIssues(SLUG, f)).toEqual({ ok: false, reason: 'too_few' });
  });

  it('requests the exact URL with no headers or options argument', async () => {
    const f = fakeFetch(() => fakeResponse(200, [issue(1, 'A'), issue(2, 'B')]));
    await fetchOpenIssues(SLUG, f);
    expect(f.calls).toEqual([[URL]]);
    expect(f.calls[0]).toHaveLength(1);
  });

  it('caps at TASK_MAX issues in response order', async () => {
    const body = Array.from({ length: TASK_MAX + 8 }, (_, i) => issue(i + 1, `Issue ${i + 1}`));
    const result = await fetchOpenIssues(SLUG, fakeFetch(() => fakeResponse(200, body)));
    expect(result.issues).toHaveLength(TASK_MAX);
    expect(result.issues.map((i) => i.number)).toEqual(body.slice(0, TASK_MAX).map((i) => i.number));
  });

  it('keeps every task name at most 40 characters after conversion', async () => {
    const long = 'Very long issue title '.repeat(10);
    const f = fakeFetch(() =>
      fakeResponse(200, [issue(123456, long), issue(2, long), issue(3, 'short')]),
    );
    const result = await fetchOpenIssues(SLUG, f);
    expect(result.ok).toBe(true);
    const crew = issuesToCrewData(result.issues, createCrewData());
    expect(crew.tasks).toHaveLength(3);
    for (const name of crew.tasks) expect(name.length).toBeLessThanOrEqual(40);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests. Fake_Fetch only, never the real network.
// Validates: Requirements 2.1-2.3, 3.2-3.4, 3.8, 3.9
// ---------------------------------------------------------------------------

const REASONS = ['invalid', 'not_found', 'rate_limit', 'network', 'too_few'];

// Issue arrays with unique numbers (so order can be checked) and optional pull_request markers.
const issueArrayArb = fc
  .array(
    fc.record({
      title: fc.string({ maxLength: 60 }),
      isPr: fc.boolean(),
      extra: fc.string({ maxLength: 10 }),
    }),
    { maxLength: 60 },
  )
  .map((rows) =>
    rows.map((r, i) =>
      r.isPr
        ? { number: i + 1, title: r.title, body: r.extra, pull_request: { url: r.extra } }
        : { number: i + 1, title: r.title, body: r.extra },
    ),
  );

// Each behaviour builds a fake fetch plus the issue array it serves (null when not an array body).
const behaviourArb = fc.oneof(
  issueArrayArb.map((body) => ({ body, make: () => fakeFetch(() => fakeResponse(200, body)) })),
  fc
    .oneof(fc.constant(null), fc.constant({ message: 'x' }), fc.string(), fc.integer())
    .map((body) => ({ body: null, make: () => fakeFetch(() => fakeResponse(200, body)) })),
  fc
    .integer({ min: 100, max: 599 })
    .filter((s) => s < 200 || s > 299)
    .map((status) => ({ body: null, make: () => fakeFetch(() => fakeResponse(status, [])) })),
  fc.constant({
    body: null,
    make: () => {
      const fn = () => {
        throw new Error('boom');
      };
      fn.calls = [];
      return fn;
    },
  }),
  fc.constant({ body: null, make: () => fakeFetch(() => Promise.reject(new Error('down'))) }),
);

describe('Issue_Loader properties', () => {
  it('Property 4: output is a filtered, capped, order-preserving, total view of the response', async () => {
    // Feature: ghostcrew-import-share, Property 4
    await fc.assert(
      fc.asyncProperty(behaviourArb, async ({ body, make }) => {
        const result = await fetchOpenIssues(SLUG, make());
        expect(typeof result.ok).toBe('boolean');
        if (result.ok) {
          expect(body).not.toBeNull();
          const expected = body
            .filter((i) => !('pull_request' in i))
            .slice(0, TASK_MAX)
            .map((i) => ({ number: i.number, title: i.title }));
          expect(result.issues.length).toBeLessThanOrEqual(TASK_MAX);
          expect(result.issues.length).toBeGreaterThanOrEqual(TASK_MIN);
          expect(result.issues).toEqual(expected);
          const prNumbers = new Set(body.filter((i) => 'pull_request' in i).map((i) => i.number));
          for (const i of result.issues) expect(prNumbers.has(i.number)).toBe(false);
          const nums = result.issues.map((i) => i.number);
          expect(nums).toEqual([...nums].sort((a, b) => a - b));
        } else {
          expect(REASONS).toContain(result.reason);
          if (body) {
            expect(result.reason).toBe('too_few');
            expect(body.filter((i) => !('pull_request' in i)).length).toBeLessThan(TASK_MIN);
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('Property 8: only a valid Repo_Slug triggers a request', async () => {
    // Feature: ghostcrew-import-share, Property 8
    const GRAMMAR = /^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})$/;
    const slugChars = 'abcXYZ019-._/ \t\n!@#';
    const slugLike = fc.string({ unit: fc.constantFrom(...slugChars),  maxLength: 30 });
    const validish = fc
      .tuple(
        fc.string({ unit: fc.constantFrom(...'abcXYZ019-'),  minLength: 0, maxLength: 42 }),
        fc.string({ unit: fc.constantFrom(...'abcXYZ019-._'),  minLength: 0, maxLength: 104 }),
        fc.constantFrom('', ' ', '\t', '  \n'),
        fc.constantFrom('', ' ', '\n'),
      )
      .map(([o, r, pre, post]) => `${pre}${o}/${r}${post}`);
    await fc.assert(
      fc.asyncProperty(fc.oneof(fc.string(), slugLike, validish), async (text) => {
        const f = fakeFetch(() => fakeResponse(200, [issue(1, 'A'), issue(2, 'B')]));
        const result = await fetchOpenIssues(text, f);
        const valid = GRAMMAR.test(text.trim());
        expect(f.calls.length).toBe(valid ? 1 : 0);
        if (!valid) expect(result).toEqual({ ok: false, reason: 'invalid' });
      }),
      { numRuns: 100 },
    );
  });
});
