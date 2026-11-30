// Tests for share.js (Share_Codec). No DOM, no Kit.
// Validates: Requirements 11.1, 11.2, 11.7, 16.1

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { encodeCrewData, decodeCrewData } from './share.js';
import { HASH_MAX_LENGTH, TASK_MAX, AGENT_MAX, STRENGTH_KEYS } from './data.js';

// Name pieces: ASCII, accents, CJK, astral characters, spaces and URL-reserved characters.
const namePiece = fc.constantFrom(
  'a', 'Z', '7', 'é', 'ñ', '漢', 'ж', '😀', '🧑‍🍳', '\u{1F9E8}', ' ', '&', '#', '?', '/', '%', '=', '"', '\\',
);
const nameArb = fc
  .array(namePiece, { minLength: 1, maxLength: 12 })
  .map((parts) => parts.join(''));

const hourArb = fc.integer({ min: 0, max: 990 }).map((n) => n / 10);

const strengthArb = fc.constantFrom(...STRENGTH_KEYS);
const manualOrigins = (tasks) => tasks.map(() => ({ kind: 'manual' }));
const crewArb = fc
  .record({
    taskCount: fc.integer({ min: 2, max: 12 }),
    agentCount: fc.integer({ min: 2, max: 4 }),
  })
  .chain(({ taskCount, agentCount }) =>
    fc.record({
      tasks: fc.array(nameArb, { minLength: taskCount, maxLength: taskCount }),
      agents: fc.array(nameArb, { minLength: agentCount, maxLength: agentCount }),
      hours: fc.array(fc.array(hourArb, { minLength: taskCount, maxLength: taskCount }), {
        minLength: agentCount,
        maxLength: agentCount,
      }),
      strengths: fc.array(strengthArb, { minLength: agentCount, maxLength: agentCount }),
    }).map((crew) => ({ ...crew, origins: manualOrigins(crew.tasks), repo: null })),
  );

describe('Share_Codec round trip', () => {
  // Feature: ghostcrew-import-share, Property 1
  it('decode(encode(crew)) deeply equals crew, and the hash is URL-safe', () => {
    fc.assert(
      fc.property(crewArb, (crew) => {
        const hash = encodeCrewData(crew);
        expect(hash).toMatch(/^[A-Za-z0-9_-]*$/);
        expect(decodeCrewData(hash)).toEqual(crew);
      }),
      { numRuns: 100 },
    );
  });
});

// Builds a Share_Hash from any payload, bypassing the encoder, so tests can craft bad input.
const hashOf = (payload) => Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
const GOOD = { v: 1, t: ['a', 'b'], a: ['x', 'y'], h: [[1, 2], [3, 4]] };
const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.split('');

const nonStringArb = fc.oneof(
  fc.integer(),
  fc.double(),
  fc.boolean(),
  fc.constant(null),
  fc.constant(undefined),
  fc.array(fc.string()),
  fc.dictionary(fc.string(), fc.string()),
);

const oversizeArb = fc
  .array(fc.constantFrom(...B64_ALPHABET), {
    minLength: HASH_MAX_LENGTH + 1,
    maxLength: HASH_MAX_LENGTH + 100,
  })
  .map((chars) => chars.join(''));

const changedCharArb = fc
  .tuple(crewArb, fc.nat(), fc.nat(B64_ALPHABET.length - 1))
  .map(([crew, pos, pick]) => {
    const hash = encodeCrewData(crew);
    const i = pos % hash.length;
    const other = B64_ALPHABET.filter((c) => c !== hash[i])[pick % (B64_ALPHABET.length - 1)];
    return { crew, tampered: hash.slice(0, i) + other + hash.slice(i + 1) };
  });

describe('Share_Codec invalid, tampered and oversize input', () => {
  // Feature: ghostcrew-import-share, Property 2
  // Validates: Requirements 11.3, 11.4, 11.5, 11.6, 16.2
  it('decode never throws and returns null for non-string input', () => {
    fc.assert(fc.property(nonStringArb, (v) => { expect(decodeCrewData(v)).toBeNull(); }), { numRuns: 100 });
  });

  it('returns null for empty and random strings', () => {
    expect(decodeCrewData('')).toBeNull();
    fc.assert(fc.property(fc.string(), (s) => { expect(decodeCrewData(s)).toBeNull(); }), { numRuns: 100 });
  });

  it('returns null for valid hashes truncated at any point', () => {
    fc.assert(
      fc.property(crewArb, fc.nat(), (crew, n) => {
        const hash = encodeCrewData(crew);
        expect(decodeCrewData(hash.slice(0, n % hash.length))).toBeNull();
      }),
      { numRuns: 100 },
    );
  });

  it('returns null or a different, shape-valid crew when one character changes', () => {
    fc.assert(
      fc.property(changedCharArb, ({ crew, tampered }) => {
        const out = decodeCrewData(tampered);
        if (out === null) return;
        // A changed name character can still be a valid shape. Skip it after checking the shape fully holds.
        expect(out).not.toEqual(crew);
        expect(out.tasks.every((s) => typeof s === 'string')).toBe(true);
        expect(out.agents.every((s) => typeof s === 'string')).toBe(true);
        expect(out.hours).toHaveLength(out.agents.length);
        for (const row of out.hours) {
          expect(row).toHaveLength(out.tasks.length);
          expect(row.every((n) => typeof n === 'number')).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('returns null for strings longer than HASH_MAX_LENGTH', () => {
    fc.assert(fc.property(oversizeArb, (s) => { expect(decodeCrewData(s)).toBeNull(); }), { numRuns: 100 });
  });

  it('sanity: the hand-built GOOD payload decodes', () => {
    expect(decodeCrewData(hashOf(GOOD))).toEqual({
      tasks: GOOD.t, agents: GOOD.a, hours: GOOD.h, strengths: ['general', 'general'], origins: manualOrigins(GOOD.t), repo: null,
    });
  });

  it('returns null when one flipped character breaks the JSON', () => {
    const hash = encodeCrewData({ tasks: ['a', 'b'], agents: ['x', 'y'], hours: [[1, 2], [3, 4]] });
    expect(decodeCrewData('A' + hash.slice(1))).toBeNull();
  });

  it('returns null for a truncated string', () => {
    const hash = hashOf(GOOD);
    expect(decodeCrewData(hash.slice(0, hash.length - 5))).toBeNull();
  });

  it('returns null for a wrong version number', () => {
    for (const v of [0, 4, '2', null]) expect(decodeCrewData(hashOf({ ...GOOD, v, s: ['docs', 'docs'] }))).toBeNull();
  });

  it('returns null for valid JSON with a string hour', () => {
    expect(decodeCrewData(hashOf({ ...GOOD, h: [['1', 2], [3, 4]] }))).toBeNull();
  });

  it('returns null for a row with the wrong length', () => {
    expect(decodeCrewData(hashOf({ ...GOOD, h: [[1], [3, 4]] }))).toBeNull();
  });

  it('returns null for HASH_MAX_LENGTH + 1 characters of valid base64url', () => {
    expect(decodeCrewData('A'.repeat(HASH_MAX_LENGTH + 1))).toBeNull();
  });
});

// Names of exactly 40 UTF-16 code units, mixing ASCII, accents, CJK and astral characters.
const LONG_NAME_LENGTH = 40;
const longNameArb = fc
  .array(fc.constantFrom('a', 'é', '漢', '😀', '\u{1F9E8}'), { minLength: 20, maxLength: 40 })
  .map((parts) => {
    let out = '';
    for (const p of parts) if (out.length + p.length <= LONG_NAME_LENGTH) out += p;
    return out.padEnd(LONG_NAME_LENGTH, '漢');
  });

const worstCaseCrewArb = fc.record({
  tasks: fc.array(longNameArb, { minLength: TASK_MAX, maxLength: TASK_MAX }),
  agents: fc.array(longNameArb, { minLength: AGENT_MAX, maxLength: AGENT_MAX }),
  hours: fc.array(fc.array(hourArb, { minLength: TASK_MAX, maxLength: TASK_MAX }), {
    minLength: AGENT_MAX,
    maxLength: AGENT_MAX,
  }),
  strengths: fc.array(strengthArb, { minLength: AGENT_MAX, maxLength: AGENT_MAX }),
  // Version 3 fields at their largest: an issue number on every row and a maximum-length repo.
  origins: fc.array(
    fc.integer({ min: 100000, max: 9999999 }).map((number) => ({ kind: 'imported', area: null, number, labels: [] })),
    { minLength: TASK_MAX, maxLength: TASK_MAX },
  ),
  repo: fc.constant({ owner: 'o'.repeat(39), name: 'n'.repeat(100) }),
});

describe('Share_Codec worst-case length', () => {
  // Feature: ghostcrew-import-share, Property 3
  // Validates: Requirements 11.9
  it('a maximum-size crew with 40-character names stays within HASH_MAX_LENGTH', () => {
    fc.assert(
      fc.property(worstCaseCrewArb, (crew) => {
        for (const n of [...crew.tasks, ...crew.agents]) expect(n.length).toBe(LONG_NAME_LENGTH);
        expect(encodeCrewData(crew).length).toBeLessThanOrEqual(HASH_MAX_LENGTH);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------- Share_Version 2: Strengths (ghostcrew-strengths) ----------
const GOOD_V2 = { v: 2, t: ['a', 'b'], a: ['x', 'y'], h: [[1, 2], [3, 4]], s: ['docs', 'general'] };
describe('Share_Version 2', () => {
  it('encodes with version 2 and a strengths list', () => {
    const hash = encodeCrewData({ tasks: ['a', 'b'], agents: ['x', 'y'], hours: [[1, 2], [3, 4]], strengths: ['docs', 'general'] });
    expect(JSON.parse(Buffer.from(hash, 'base64url').toString('utf8'))).toEqual({ ...GOOD_V2, v: 3 });
  });
  // Feature: ghostcrew-strengths, Property 25
  it('round trip keeps tasks, agents, hours and Strengths', () => {
    fc.assert(
      fc.property(crewArb, (crew) => {
        const out = decodeCrewData(encodeCrewData(crew));
        expect(out.tasks).toEqual(crew.tasks);
        expect(out.agents).toEqual(crew.agents);
        expect(out.hours).toEqual(crew.hours);
        expect(out.strengths).toEqual(crew.strengths);
      }),
    );
  });
  it('a version 1 link still decodes with every agent General', () => {
    const out = decodeCrewData(hashOf(GOOD));
    expect(out.strengths).toEqual(['general', 'general']);
  });
  // Feature: ghostcrew-strengths, Property 26
  it('decodes any version 1 payload with every agent General', () => {
    fc.assert(
      fc.property(crewArb, (crew) => {
        const out = decodeCrewData(hashOf({ v: 1, t: crew.tasks, a: crew.agents, h: crew.hours }));
        expect(out.strengths).toEqual(crew.agents.map(() => 'general'));
        expect(out.hours).toEqual(crew.hours);
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 27
  it('returns null for a strengths list of the wrong length or with an invalid value', () => {
    fc.assert(
      fc.property(crewArb, fc.oneof(fc.constant(undefined), fc.constant(null), fc.string(), fc.array(fc.oneof(fc.string(), fc.integer(), fc.constant(null)), { maxLength: 6 })), (crew, bad) => {
        const valid = Array.isArray(bad) && bad.length === crew.agents.length && bad.every((k) => STRENGTH_KEYS.includes(k));
        const out = decodeCrewData(hashOf({ v: 2, t: crew.tasks, a: crew.agents, h: crew.hours, s: bad }));
        if (valid) expect(out.strengths).toEqual(bad);
        else expect(out).toBeNull();
      }),
    );
  });
  it('returns null for a version 2 payload with no strengths, or too few', () => {
    expect(decodeCrewData(hashOf({ ...GOOD_V2, s: undefined }))).toBeNull();
    expect(decodeCrewData(hashOf({ ...GOOD_V2, s: ['docs'] }))).toBeNull();
    expect(decodeCrewData(hashOf({ ...GOOD_V2, s: ['docs', 'nope'] }))).toBeNull();
  });
  // Feature: ghostcrew-strengths, Property 28
  it('decode never throws, for any input', () => {
    fc.assert(fc.property(fc.anything(), (value) => { expect(() => decodeCrewData(value)).not.toThrow(); }));
    fc.assert(fc.property(fc.anything(), (value) => { expect(() => decodeCrewData(hashOf({ v: 2, t: value, a: value, h: value, s: value }))).not.toThrow(); }));
  });
  // Feature: ghostcrew-strengths, Property 29
  it('treats every loaded task as a manual row, even when the sender had imported rows', () => {
    fc.assert(
      fc.property(crewArb, (crew) => {
        const sent = { ...crew, origins: crew.tasks.map(() => ({ kind: 'imported', area: 'docs' })) };
        const hash = encodeCrewData(sent);
        expect(JSON.parse(Buffer.from(hash, 'base64url').toString('utf8'))).not.toHaveProperty('origins');
        expect(decodeCrewData(hash).origins).toEqual(manualOrigins(crew.tasks));
      }),
    );
  });
});
// Feature: ghostcrew-strengths, Property 30 is the worst-case length test above, now with Strengths in every crew.

// ---------- Share_Version 3: issue numbers and repo (ghostcrew-github-assign) ----------
const repoPartArb = fc.stringMatching(/^[A-Za-z0-9_.-]{1,40}$/);
const repoArb = fc.record({ owner: repoPartArb, name: repoPartArb });
// A crew where every row is either manual or an issue with a number, and at least one row has a number.
const issueCrewArb = fc
  .tuple(crewArb, repoArb)
  .chain(([crew, repo]) =>
    fc
      .array(fc.option(fc.integer({ min: 1, max: 9999999 }), { nil: null }), {
        minLength: crew.tasks.length,
        maxLength: crew.tasks.length,
      })
      .filter((numbers) => numbers.some((n) => n !== null))
      .map((numbers) => ({
        crew: {
          ...crew,
          repo,
          origins: numbers.map((number) =>
            number === null ? { kind: 'manual' } : { kind: 'imported', area: null, number, labels: [] },
          ),
        },
        numbers,
      })),
  );

describe('Share_Version 3: issue numbers and Repo_Ref', () => {
  // Feature: ghostcrew-github-assign, Property 15
  // Validates: Requirements 11.2
  it('round-trips issue numbers, manual rows and the repo', () => {
    fc.assert(
      fc.property(issueCrewArb, ({ crew, numbers }) => {
        const out = decodeCrewData(encodeCrewData(crew));
        expect(out.repo).toEqual(crew.repo);
        expect(out.origins).toHaveLength(crew.tasks.length);
        out.origins.forEach((origin, i) => {
          if (numbers[i] === null) expect(origin).toEqual({ kind: 'manual' });
          else {
            expect(origin.kind).toBe('imported');
            expect(origin.number).toBe(numbers[i]);
          }
        });
        expect(out.tasks).toEqual(crew.tasks);
        expect(out.hours).toEqual(crew.hours);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: ghostcrew-github-assign, Property 16
  // Validates: Requirements 11.3, 11.4
  it('version 1 and version 2 payloads decode with manual origins and no repo', () => {
    fc.assert(
      fc.property(crewArb, fc.constantFrom(1, 2), (crew, v) => {
        const payload = { v, t: crew.tasks, a: crew.agents, h: crew.hours };
        if (v === 2) payload.s = crew.strengths;
        const out = decodeCrewData(hashOf(payload));
        expect(out.origins).toEqual(manualOrigins(crew.tasks));
        expect(out.repo).toBeNull();
        expect(out.tasks).toEqual(crew.tasks);
        expect(out.hours).toEqual(crew.hours);
      }),
      { numRuns: 100 },
    );
  });

  it('a link without issue numbers decodes with no sendable rows', () => {
    const out = decodeCrewData(encodeCrewData({ tasks: ['a', 'b'], agents: ['x', 'y'], hours: [[1, 2], [3, 4]], repo: { owner: 'o', name: 'n' } }));
    expect(out.origins).toEqual(manualOrigins(['a', 'b']));
    expect(out.origins.some((o) => o.number !== undefined)).toBe(false);
  });

  it('the encoded payload has only known fields and no token-shaped field', () => {
    const hash = encodeCrewData({
      tasks: ['a', 'b'], agents: ['x', 'y'], hours: [[1, 2], [3, 4]], strengths: ['docs', 'general'],
      origins: [{ kind: 'imported', area: null, number: 5, labels: [] }, { kind: 'manual' }],
      repo: { owner: 'o', name: 'n' }, token: 'ghp_secret',
    });
    const payload = JSON.parse(Buffer.from(hash, 'base64url').toString('utf8'));
    expect(Object.keys(payload).sort()).toEqual(['a', 'h', 'o', 'r', 's', 't', 'v']);
    expect(payload.o).toEqual([5, null]);
    expect(payload.r).toEqual(['o', 'n']);
    expect(Buffer.from(hash, 'base64url').toString('utf8')).not.toMatch(/token|ghp_/i);
  });

  it('a bad o array falls back to manual rows and no repo', () => {
    const base = { v: 3, t: ['a', 'b'], a: ['x', 'y'], h: [[1, 2], [3, 4]], s: ['docs', 'general'], r: ['o', 'n'] };
    for (const o of [[1], [1, 'x'], [1.5, 2], [0, 2], 'no', null, [null, null]]) {
      const out = decodeCrewData(hashOf({ ...base, o }));
      expect(out.origins).toEqual(manualOrigins(['a', 'b']));
      expect(out.repo).toBeNull();
    }
    expect(decodeCrewData(hashOf(base)).origins).toEqual(manualOrigins(['a', 'b']));
  });

  it('a bad r keeps the issue numbers but drops the repo', () => {
    const base = { v: 3, t: ['a', 'b'], a: ['x', 'y'], h: [[1, 2], [3, 4]], s: ['docs', 'general'], o: [7, null] };
    for (const r of [['o'], ['o', 5], ['', 'n'], 'o/n', ['o', 'n'.repeat(101)]]) {
      const out = decodeCrewData(hashOf({ ...base, r }));
      expect(out.repo).toBeNull();
      expect(out.origins[0].number).toBe(7);
    }
  });
});
