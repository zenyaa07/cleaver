// Tests for estimate.js (Estimator). Pure: no DOM. The Kit is used only to check the result.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { wordsOf, termsOf, areaFor, hoursFor, hoursMatrix } from './estimate.js';
import { roundRobin, evaluateEF1 } from '../../kit/fair.js';
import { validateCrewData } from './crew.js';
import {
  AREA_KEYS, STRENGTH_KEYS, KEYWORD_TABLE, HOURS_MATCH, HOURS_GENERAL, HOURS_OTHER, HOURS_NO_AREA,
} from './data.js';
const wordArb = fc.stringMatching(/^[a-z0-9]{1,8}$/);
const sepArb = fc.stringMatching(/^[^a-zA-Z0-9]{1,3}$/);
const areaArb = fc.constantFrom(...AREA_KEYS);
const strengthArb = fc.constantFrom(...STRENGTH_KEYS);
const keywordOf = (area) => KEYWORD_TABLE.find((row) => row.area === area).keywords;
describe('areaFor examples', () => {
  it('finds each Area from a keyword', () => {
    expect(areaFor(['Polish the UI'])).toBe('frontend');
    expect(areaFor(['Add API endpoint'])).toBe('backend');
    expect(areaFor(['Fix deploy script'])).toBe('infra');
    expect(areaFor(['Update docs'])).toBe('docs');
    expect(areaFor(['Fix flaky checkout'])).toBe('testing');
  });
  it('returns null for no match and for an empty list', () => {
    expect(areaFor(['Review the thing'])).toBeNull();
    expect(areaFor([])).toBeNull();
  });
  it('compares case-insensitively as whole words', () => {
    expect(areaFor(['FIX THE CSS'])).toBe('frontend');
    expect(areaFor(['Docs'])).toBe('docs');
    expect(areaFor(['css-grid'])).toBe('frontend');
  });
  it('takes the first Area in table order on a tie', () => {
    expect(areaFor(['test the api and the ui'])).toBe('frontend');
    expect(areaFor(['docs for the api'])).toBe('backend');
  });
  it('does not match a keyword inside a longer word', () => {
    expect(areaFor(['build'])).toBe('infra'); // "build" is itself an infra keyword
    expect(areaFor(['quit'])).toBeNull();
    expect(areaFor(['build'])).not.toBe('frontend'); // "ui" is inside "build" but must not match
    expect(areaFor(['decision'])).toBeNull(); // "ci" is inside "decision" but must not match
  });
  it('splits hyphenated labels into words', () => {
    expect(wordsOf('ui-bug')).toEqual(['ui', 'bug']);
    expect(areaFor(['ui-bug'])).toBe('frontend');
    expect(wordsOf('good first issue')).toEqual(['good', 'first', 'issue']);
  });
  it('joins neighbouring words, so spaced and hyphenated spellings match', () => {
    expect(wordsOf('front-end')).toEqual(['front', 'end']);
    expect(termsOf('front-end')).toEqual(['front', 'end', 'frontend']);
    expect(areaFor(['front-end'])).toBe('frontend');
    expect(areaFor(['Fix front-end form'])).toBe('frontend');
    expect(areaFor(['back end api'])).toBe('backend');
    expect(areaFor(['back-end'])).toBe('backend');
    expect(areaFor(['frontend'])).toBe('frontend');
    expect(areaFor(['backend'])).toBe('backend');
  });
  it('never joins words across two strings', () => {
    expect(areaFor(['front', 'end'])).toBeNull();
  });
  it('accepts the side effect that two short words can spell a keyword', () => {
    expect(areaFor(['u i'])).toBe('frontend');
    expect(areaFor(['c i'])).toBe('infra');
  });
});
describe('hoursFor examples', () => {
  it('gives the rule table values', () => {
    expect(hoursFor('frontend', 'frontend')).toBe(HOURS_MATCH);
    expect(hoursFor('frontend', 'general')).toBe(HOURS_GENERAL);
    expect(hoursFor('frontend', 'docs')).toBe(HOURS_OTHER);
    expect(hoursFor(null, 'docs')).toBe(HOURS_NO_AREA);
  });
});
describe('properties', () => {
  // Feature: ghostcrew-strengths, Property 1
  it('wordsOf returns the joined words, lower-cased; termsOf adds neighbour pairs in order', () => {
    fc.assert(
      fc.property(fc.array(wordArb, { minLength: 1, maxLength: 6 }), fc.array(sepArb, { minLength: 6, maxLength: 6 }), (words, seps) => {
        const text = words.map((w, i) => w + seps[i]).join('');
        expect(wordsOf(text)).toEqual(words);
        const terms = termsOf(text);
        expect(terms.slice(0, words.length)).toEqual(words);
        expect(terms.slice(words.length)).toEqual(words.slice(1).map((w, i) => words[i] + w));
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 2
  it('areaFor returns the earliest table-order Area that contributed a keyword, or null', () => {
    const pick = fc.record({ area: areaArb, index: fc.nat(10), upper: fc.boolean() });
    const quiet = wordArb.filter((w) => areaFor([w]) === null);
    fc.assert(
      fc.property(fc.array(pick, { maxLength: 4 }), fc.array(quiet, { maxLength: 3 }), (picks, fillers) => {
        const parts = picks.map(({ area, index, upper }) => {
          const words = keywordOf(area);
          const word = words[index % words.length];
          return upper ? word.toUpperCase() : word;
        });
        const expected = AREA_KEYS.find((a) => picks.some((p) => p.area === a)) ?? null;
        expect(areaFor([...parts, ...fillers])).toBe(expected);
      }),
    );
  });
  it('a two-part spelling joined by a hyphen or spaces matches like the keyword itself', () => {
    const quiet = wordArb.filter((w) => areaFor([w]) === null);
    fc.assert(
      fc.property(fc.constantFrom(['front', 'end', 'frontend'], ['back', 'end', 'backend']), fc.constantFrom('-', ' ', '  ', ' - '), fc.array(quiet, { maxLength: 2 }), fc.array(quiet, { maxLength: 2 }), ([a, b, whole], sep, before, after) => {
        const title = [...before, a + sep + b, ...after].join(' ');
        expect(areaFor([title])).toBe(areaFor([whole]));
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 3
  it('a keyword inside a longer word never matches', () => {
    const inner = fc.constantFrom(...KEYWORD_TABLE.flatMap((row) => row.keywords));
    fc.assert(
      fc.property(inner, fc.constantFrom('x', 'zq', 'xx'), fc.boolean(), (keyword, pad, before) => {
        const word = before ? pad + keyword : keyword + pad;
        const everyKeyword = KEYWORD_TABLE.flatMap((row) => row.keywords);
        fc.pre(!everyKeyword.includes(word));
        expect(areaFor([word])).toBeNull();
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 4
  it('areaFor does not depend on the order of the strings', () => {
    fc.assert(
      fc.property(fc.array(fc.string({ maxLength: 20 }), { maxLength: 5 }), (strings) => {
        expect(areaFor(strings.slice().reverse())).toBe(areaFor(strings));
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 5
  it('never throws, and areaFor returns an Area key or null', () => {
    fc.assert(
      fc.property(fc.anything(), fc.anything(), (a, b) => {
        expect([...AREA_KEYS, null]).toContain(areaFor(a));
        expect(() => hoursFor(a, b)).not.toThrow();
        expect(() => hoursMatrix(a, b)).not.toThrow();
        expect(() => termsOf(a)).not.toThrow();
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 6
  it('hoursFor follows the rule table and hoursMatrix is hoursFor cell by cell', () => {
    fc.assert(
      fc.property(fc.array(fc.option(areaArb, { nil: null }), { maxLength: 12 }), fc.array(strengthArb, { maxLength: 4 }), (areas, strengths) => {
        for (const area of areas) {
          for (const s of strengths) {
            const expected = area === null ? HOURS_NO_AREA : s === area ? HOURS_MATCH : s === 'general' ? HOURS_GENERAL : HOURS_OTHER;
            expect(hoursFor(area, s)).toBe(expected);
          }
        }
        const matrix = hoursMatrix(areas, strengths);
        expect(matrix).toHaveLength(strengths.length);
        matrix.forEach((row, a) => row.forEach((h, t) => expect(h).toBe(hoursFor(areas[t], strengths[a]))));
      }),
    );
  });
  it('an estimated table passes validateCrewData and the Kit round robin result passes EF1', () => {
    fc.assert(
      fc.property(fc.array(fc.option(areaArb, { nil: null }), { minLength: 2, maxLength: 12 }), fc.array(strengthArb, { minLength: 2, maxLength: 4 }), (areas, strengths) => {
        const tasks = areas.map((_, t) => `Task ${t + 1}`);
        const agents = strengths.map((_, a) => `Agent ${a + 1}`);
        const hours = hoursMatrix(areas, strengths);
        expect(validateCrewData({ tasks, agents, hours }).valid).toBe(true);
        expect(evaluateEF1(tasks, hours, roundRobin(tasks, hours)).ef1).toBe(true);
      }),
    );
  });
  it('an agent whose Strength equals the Area never gets more hours than another agent on that task', () => {
    fc.assert(
      fc.property(areaArb, fc.array(strengthArb, { minLength: 2, maxLength: 4 }), (area, strengths) => {
        const matrix = hoursMatrix([area], strengths);
        strengths.forEach((s, a) => {
          if (s !== area) return;
          for (const row of matrix) expect(matrix[a][0]).toBeLessThanOrEqual(row[0]);
        });
      }),
    );
  });
});
