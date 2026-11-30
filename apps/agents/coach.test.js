import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { coachStep } from './coach.js';
import { COACH_LINES } from './data.js';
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
