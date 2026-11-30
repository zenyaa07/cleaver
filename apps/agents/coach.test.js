import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { coachStep, coachTarget } from './coach.js';
import { COACH_LINES, COACH_STEP1_BY_SOURCE, COACH_STEP4_GITHUB, COACH_TARGET_SOURCE, COACH_TARGET_BY_STEP } from './data.js';
const flags = fc.record({
  imported: fc.boolean(), touched: fc.boolean(), reviewed: fc.boolean(), dealReady: fc.boolean(), dealt: fc.boolean(),
});
describe('coachStep', () => {
  it('picks each step from its snapshot', () => {
    expect(coachStep({}).step).toBe(1);
    expect(coachStep({ imported: true }).step).toBe(2);
    expect(coachStep({ touched: true }).step).toBe(2);
    expect(coachStep({ touched: true, dealReady: true }).step).toBe(2);
    expect(coachStep({ touched: true, dealReady: true, reviewed: true }).step).toBe(3);
    expect(coachStep({ touched: true, reviewed: true }).step).toBe(2);
    expect(coachStep({ dealt: true }).step).toBe(4);
  });
  it('returns the matching line', () => {
    for (let step = 1; step <= 4; step += 1) expect(coachStep({ step }).text).toBe(COACH_LINES[step - 1]);
  });
  it('never goes backwards from the step already shown', () => {
    fc.assert(fc.property(flags, fc.integer({ min: 1, max: 4 }), (f, step) => {
      expect(coachStep({ ...f, step }).step).toBeGreaterThanOrEqual(step);
    }));
  });
  it('a growing history of flags never lowers the step', () => {
    fc.assert(fc.property(fc.array(flags, { maxLength: 12 }), (history) => {
      let step = 1;
      for (const f of history) {
        const next = coachStep({ ...f, step }).step;
        expect(next).toBeGreaterThanOrEqual(step);
        step = next;
      }
    }));
  });
  it('unknown input returns step 1 and never throws', () => {
    fc.assert(fc.property(fc.anything(), (input) => {
      const result = coachStep(input);
      expect(result.step).toBeGreaterThanOrEqual(1);
      expect(result.step).toBeLessThanOrEqual(4);
    }));
    for (const input of [undefined, null, 5, 'x', [], () => 1, { step: 'a' }, { step: 99 }, { step: -1 }, { dealt: 'yes' }]) {
      expect(coachStep(input).step).toBe(1);
    }
  });
  it('does not throw on hostile objects', () => {
    const trap = new Proxy({}, { get() { throw new Error('no'); } });
    expect(coachStep(trap).step).toBe(1);
  });
});
describe('step 1 follows the source', () => {
  it('no source or the sample: the pick-a-source line', () => {
    for (const source of [undefined, null, 'sample', 'nonsense', 3]) {
      expect(coachStep({ source }).text).toBe(COACH_LINES[0]);
      expect(coachTarget({ source })).toBe(COACH_TARGET_SOURCE.none);
    }
  });
  it('GitHub chosen: the owner/name line and the repo input', () => {
    expect(coachStep({ source: 'github' }).text).toBe(COACH_STEP1_BY_SOURCE.github);
    expect(coachStep({ source: 'github' }).text).toContain('vitest-dev/vitest');
    expect(coachTarget({ source: 'github' })).toBe('#import-repo');
  });
  it('Kiro chosen: the paste line and the textarea', () => {
    expect(coachStep({ source: 'kiro' }).text).toContain('untick Only unfinished tasks');
    expect(coachTarget({ source: 'kiro' })).toBe('#kiro-textarea');
  });
  it('later steps ignore the source and have a fixed target', () => {
    expect(coachStep({ source: 'kiro', touched: true }).text).toBe(COACH_LINES[1]);
    expect(coachTarget({ source: 'kiro', touched: true })).toBe(COACH_TARGET_BY_STEP[1]);
    expect(coachTarget({ dealt: true })).toBe('#copy-link-btn');
    expect(coachTarget({ touched: true, dealReady: true, reviewed: true })).toBe('#deal-btn');
  });
  it('labels every step "Step N of 4", and the text never repeats it', () => {
    for (let step = 1; step <= 4; step += 1) {
      expect(coachStep({ step }).label).toBe(`Step ${step} of 4`);
      expect(coachStep({ step }).text).not.toMatch(/^Step /);
    }
  });
  it('target never throws', () => {
    fc.assert(fc.property(fc.anything(), (input) => { coachTarget(input); }));
  });
});

describe('step 4 follows the GitHub_Import flag', () => {
  // Feature: ghostcrew-github-assign, Property 17
  // **Validates: Requirements 10.1, 10.2**
  it('shows the GitHub line only at step 4, and the flag changes nothing at steps 1-3', () => {
    const snapshot = fc.record({
      step: fc.integer({ min: 1, max: 4 }),
      source: fc.constantFrom('github', 'kiro', null),
      imported: fc.boolean(), touched: fc.boolean(), reviewed: fc.boolean(), dealReady: fc.boolean(), dealt: fc.boolean(),
    });
    fc.assert(
      fc.property(snapshot, (snap) => {
        const off = coachStep({ ...snap, githubImport: false });
        const on = coachStep({ ...snap, githubImport: true });
        expect(on.step).toBe(off.step);
        expect(on.label).toBe(off.label);
        if (on.step === 4) {
          expect(on.text).toBe(COACH_STEP4_GITHUB);
          expect(off.text).toBe(COACH_LINES[3]);
        } else {
          expect(on.text).toBe(off.text);
        }
      }),
      { numRuns: 100 },
    );
  });
});
