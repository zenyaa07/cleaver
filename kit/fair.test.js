import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { cutAndChoose, roundRobin, naiveSplit, describeCut, evaluateAllocation, chooseFor } from './fair.js';

// ---------- helpers ----------

const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// Value of a bundle of items for someone whose per-item values are `values`.
const bundleValue = (bundle, items, values) =>
  sum(bundle.map((item) => values[items.indexOf(item)]));

const sorted = (xs) => [...xs].sort((a, b) => a - b);

// ---------- arbitraries ----------

// Small value range on purpose, so ties are common.
const value = fc.integer({ min: 0, max: 5 });

const itemsArb = fc.uniqueArray(fc.integer({ min: 0, max: 1000 }), { maxLength: 12 });

const cutScenario = itemsArb.chain((items) =>
  fc.record({
    items: fc.constant(items),
    ratingsA: fc.array(value, { minLength: items.length, maxLength: items.length }),
    ratingsB: fc.array(value, { minLength: items.length, maxLength: items.length }),
    splitByA: fc.array(fc.boolean(), { minLength: items.length, maxLength: items.length }),
  }),
);

const rrScenario = itemsArb.chain((items) =>
  fc.record({
    items: fc.constant(items),
    costsPerAgent: fc.array(
      fc.array(value, { minLength: items.length, maxLength: items.length }),
      { minLength: 1, maxLength: 5 },
    ),
  }),
);

// ---------- property 1: every item assigned exactly once ----------

describe('every item is assigned exactly once', () => {
  it('cutAndChoose', () => {
    fc.assert(
      fc.property(cutScenario, ({ items, ratingsA, ratingsB, splitByA }) => {
        const { A, B } = cutAndChoose(items, ratingsA, ratingsB, splitByA);
        expect(sorted([...A, ...B])).toEqual(sorted(items));
      }),
    );
  });

  it('roundRobin', () => {
    fc.assert(
      fc.property(rrScenario, ({ items, costsPerAgent }) => {
        const bundles = roundRobin(items, costsPerAgent);
        expect(bundles).toHaveLength(costsPerAgent.length);
        expect(sorted(bundles.flat())).toEqual(sorted(items));
      }),
    );
  });

  it('naiveSplit', () => {
    fc.assert(
      fc.property(itemsArb, fc.integer({ min: 1, max: 6 }), (items, n) => {
        const groups = naiveSplit(items, n);
        expect(groups).toHaveLength(n);
        expect(sorted(groups.flat())).toEqual(sorted(items));
        const sizes = groups.map((g) => g.length);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      }),
    );
  });
});

// ---------- property 2: B never prefers A's plate ----------

describe('cutAndChoose', () => {
  it('B never prefers the plate A ends up with (ratings are dislike scores)', () => {
    fc.assert(
      fc.property(cutScenario, ({ items, ratingsA, ratingsB, splitByA }) => {
        const { A, B } = cutAndChoose(items, ratingsA, ratingsB, splitByA);
        expect(bundleValue(B, items, ratingsB)).toBeLessThanOrEqual(
          bundleValue(A, items, ratingsB),
        );
      }),
    );
  });

  it('hands out exactly the two plates A cut', () => {
    fc.assert(
      fc.property(cutScenario, ({ items, ratingsA, ratingsB, splitByA }) => {
        const plate1 = items.filter((_, i) => splitByA[i]);
        const plate2 = items.filter((_, i) => !splitByA[i]);
        const { A, B } = cutAndChoose(items, ratingsA, ratingsB, splitByA);
        const gotPlate1ToA = JSON.stringify(A) === JSON.stringify(plate1);
        const gotPlate2ToA = JSON.stringify(A) === JSON.stringify(plate2);
        expect(gotPlate1ToA || gotPlate2ToA).toBe(true);
        expect(JSON.stringify(B)).toBe(JSON.stringify(gotPlate1ToA ? plate2 : plate1));
      }),
    );
  });

  it('does not mutate its inputs', () => {
    fc.assert(
      fc.property(cutScenario, (s) => {
        const copy = structuredClone(s);
        cutAndChoose(s.items, s.ratingsA, s.ratingsB, s.splitByA);
        expect(s).toEqual(copy);
      }),
    );
  });
});

// ---------- property 3: roundRobin is EF1 ----------
// Costs: removing a task from the OTHER agent's bundle makes that bundle cheaper,
// which can only increase envy. EF1 for chores therefore removes one task from
// the envious agent's OWN bundle.

describe('roundRobin is EF1', () => {
  it('envy disappears after removing one task from the envious agent\'s own bundle', () => {
    fc.assert(
      fc.property(rrScenario, ({ items, costsPerAgent }) => {
        const bundles = roundRobin(items, costsPerAgent);
        const cost = (agent, bundle) => bundleValue(bundle, items, costsPerAgent[agent]);

        for (let i = 0; i < bundles.length; i++) {
          for (let j = 0; j < bundles.length; j++) {
            if (i === j) continue;
            const own = cost(i, bundles[i]);
            const other = cost(i, bundles[j]);
            if (own <= other) continue; // no envy
            const canFix = bundles[i].some(
              (task) => own - costsPerAgent[i][items.indexOf(task)] <= other,
            );
            expect(canFix).toBe(true);
          }
        }
      }),
    );
  });

  it('is deterministic', () => {
    fc.assert(
      fc.property(rrScenario, ({ items, costsPerAgent }) => {
        expect(roundRobin(items, costsPerAgent)).toEqual(roundRobin(items, costsPerAgent));
      }),
    );
  });
});

// ---------- naiveSplit dealing and purity ----------

describe('naiveSplit and roundRobin properties', () => {
  it('naiveSplit deals item i to group i mod n, in order', () => {
    fc.assert(
      fc.property(itemsArb, fc.integer({ min: 1, max: 6 }), (items, n) => {
        const groups = naiveSplit(items, n);
        groups.forEach((g, k) => {
          expect(g).toEqual(items.filter((_, i) => i % n === k));
        });
      }),
    );
  });

  it('naiveSplit does not mutate its input', () => {
    fc.assert(
      fc.property(itemsArb, fc.integer({ min: 1, max: 6 }), (items, n) => {
        const copy = [...items];
        naiveSplit(items, n);
        expect(items).toEqual(copy);
      }),
    );
  });

  it('roundRobin does not mutate its inputs', () => {
    fc.assert(
      fc.property(rrScenario, (s) => {
        const copy = structuredClone(s);
        roundRobin(s.items, s.costsPerAgent);
        expect(s).toEqual(copy);
      }),
    );
  });
});

// ---------- edge cases: empty, one item, ties ----------

describe('edge cases', () => {
  it('empty items', () => {
    expect(cutAndChoose([], [], [], [])).toEqual({ A: [], B: [] });
    expect(roundRobin([], [[], [], []])).toEqual([[], [], []]);
    expect(naiveSplit([], 3)).toEqual([[], [], []]);
  });

  it('one item goes to exactly one party', () => {
    const { A, B } = cutAndChoose(['x'], [1], [1], [true]);
    expect(A.length + B.length).toBe(1);

    const rr = roundRobin(['x'], [[3], [1], [2]]);
    expect(rr).toEqual([['x'], [], []]); // agent 0 picks first
    expect(naiveSplit(['x'], 3)).toEqual([['x'], [], []]);
  });

  it('cutAndChoose: all plates tied gives B plate 1 and A plate 2', () => {
    const r = cutAndChoose(['a', 'b'], [1, 1], [1, 1], [true, false]);
    expect(r).toEqual({ A: ['b'], B: ['a'] });
  });

  it('cutAndChoose: B tie is broken in favor of A (B takes the plate A dislikes more)', () => {
    // B dislikes both plates equally (2). A dislikes plate 1 (a) at 5 and plate 2 (b) at 1.
    const r = cutAndChoose(['a', 'b'], [5, 1], [2, 2], [true, false]);
    expect(r).toEqual({ A: ['b'], B: ['a'] });
  });

  it('cutAndChoose: all items on one plate', () => {
    // B dislikes the full plate (cost 2), so B takes the empty plate.
    expect(cutAndChoose(['a', 'b'], [1, 1], [1, 1], [true, true])).toEqual({
      A: ['a', 'b'],
      B: [],
    });
    // Full plate is plate 2. B still takes the empty plate.
    expect(cutAndChoose(['a', 'b'], [1, 1], [1, 1], [false, false])).toEqual({
      A: ['a', 'b'],
      B: [],
    });
  });

  it('roundRobin: tied costs go to the lowest item index', () => {
    const r = roundRobin(['a', 'b', 'c', 'd'], [[1, 1, 1, 1], [1, 1, 1, 1]]);
    expect(r).toEqual([['a', 'c'], ['b', 'd']]);
  });

  it('roundRobin: more agents than tasks leaves extra agents empty', () => {
    const r = roundRobin(['a'], [[1], [1], [1]]);
    expect(r.filter((b) => b.length === 0)).toHaveLength(2);
  });

  it('naiveSplit: deals in order like cards', () => {
    expect(naiveSplit([1, 2, 3, 4, 5], 2)).toEqual([[1, 3, 5], [2, 4]]);
  });
});

// ---------- validation ----------

describe('validation', () => {
  it('rejects bad input', () => {
    expect(() => naiveSplit([1], 0)).toThrow(RangeError);
    expect(() => naiveSplit([1], 1.5)).toThrow(RangeError);
    expect(() => naiveSplit('abc', 2)).toThrow(TypeError);
    expect(() => roundRobin(['a'], [])).toThrow(RangeError);
    expect(() => roundRobin(['a'], [[1, 2]])).toThrow(RangeError);
    expect(() => roundRobin(['a'], [[-1]])).toThrow(RangeError);
    expect(() => cutAndChoose(['a'], [1], [1], [])).toThrow(RangeError);
    expect(() => cutAndChoose(['a'], [NaN], [1], [true])).toThrow(RangeError);
  });
});

// ---------- describeCut (K1) ----------

describe('describeCut', () => {
  const plateSum = (ratings, splitByA, onPlate1) =>
    sum(ratings.filter((_, i) => Boolean(splitByA[i]) === onPlate1));

  it('totals match the plate sums (K1.1)', () => {
    fc.assert(
      fc.property(cutScenario, ({ items, ratingsA, ratingsB, splitByA }) => {
        const d = describeCut(items, ratingsA, ratingsB, splitByA);
        expect(d.totalsA).toEqual([plateSum(ratingsA, splitByA, true), plateSum(ratingsA, splitByA, false)]);
        expect(d.totalsB).toEqual([plateSum(ratingsB, splitByA, true), plateSum(ratingsB, splitByA, false)]);
      }),
    );
  });

  it('totals add up to the overall rating sums (K1.1)', () => {
    fc.assert(
      fc.property(cutScenario, ({ items, ratingsA, ratingsB, splitByA }) => {
        const d = describeCut(items, ratingsA, ratingsB, splitByA);
        expect(sum(d.totalsA)).toBe(sum(ratingsA));
        expect(sum(d.totalsB)).toBe(sum(ratingsB));
      }),
    );
  });

  it('bPlate agrees with cutAndChoose (K1.2)', () => {
    fc.assert(
      fc.property(cutScenario, ({ items, ratingsA, ratingsB, splitByA }) => {
        const { bPlate } = describeCut(items, ratingsA, ratingsB, splitByA);
        const { B } = cutAndChoose(items, ratingsA, ratingsB, splitByA);
        const plate = items.filter((_, i) => Boolean(splitByA[i]) === (bPlate === 1));
        expect([1, 2]).toContain(bPlate);
        expect(B).toEqual(plate);
      }),
    );
  });

  it('empty items give totals [0, 0] and bPlate 1 (K1.4)', () => {
    expect(describeCut([], [], [], [])).toEqual({ totalsA: [0, 0], totalsB: [0, 0], bPlate: 1 });
  });

  it('does not mutate its inputs (K1.3)', () => {
    fc.assert(
      fc.property(cutScenario, (s) => {
        const copy = structuredClone(s);
        describeCut(s.items, s.ratingsA, s.ratingsB, s.splitByA);
        expect(s).toEqual(copy);
      }),
    );
  });

  it('throws the same errors as cutAndChoose (K1.3)', () => {
    const errorOf = (fn) => {
      try {
        fn();
      } catch (e) {
        return `${e.constructor.name}: ${e.message}`;
      }
      return null;
    };
    const badValue = fc.oneof(
      value,
      fc.constantFrom(-1, NaN, Infinity, '3', null, undefined),
    );
    const badArray = (len) =>
      fc.oneof(
        fc.array(badValue, { minLength: len, maxLength: len }),
        fc.array(badValue, { maxLength: 4 }),
        fc.constantFrom('x', null, undefined, 5),
      );
    fc.assert(
      fc.property(
        fc.oneof(itemsArb, fc.constantFrom('abc', null, undefined)),
        fc.integer({ min: 0, max: 4 }),
        (items, len) =>
          fc.assert(
            fc.property(badArray(len), badArray(len), badArray(len), (ra, rb, sp) => {
              const args = [items, ra, rb, sp];
              expect(errorOf(() => describeCut(...args))).toBe(errorOf(() => cutAndChoose(...args)));
            }),
            { numRuns: 20 },
          ),
      ),
      { numRuns: 20 },
    );
  });

  it('example: mixed cut with a tie on B resolved by A', () => {
    expect(describeCut(['a', 'b'], [5, 1], [2, 2], [true, false])).toEqual({
      totalsA: [5, 1],
      totalsB: [2, 2],
      bPlate: 1,
    });
  });
});

// ---------- evaluateAllocation (K2) ----------

describe('evaluateAllocation', () => {
  // A scenario plus an arbitrary allocation: each item goes to A or B.
  const allocScenario = cutScenario.map((s) => ({
    ...s,
    allocation: {
      A: s.items.filter((_, i) => s.splitByA[i]),
      B: s.items.filter((_, i) => !s.splitByA[i]),
    },
  }));
  const sumOver = (bundle, items, ratings) => sum(bundle.map((x) => ratings[items.indexOf(x)]));

  it('loads and envy follow the definitions (K2.1 to K2.3)', () => {
    fc.assert(
      fc.property(allocScenario, ({ items, ratingsA, ratingsB, allocation }) => {
        const r = evaluateAllocation(items, ratingsA, ratingsB, allocation);
        expect(r.loadA).toBe(sumOver(allocation.A, items, ratingsA));
        expect(r.loadB).toBe(sumOver(allocation.B, items, ratingsB));
        expect(r.envyFreeA).toBe(r.loadA <= sumOver(allocation.B, items, ratingsA));
        expect(r.envyFreeB).toBe(r.loadB <= sumOver(allocation.A, items, ratingsB));
        expect(r.envyFree).toBe(r.envyFreeA && r.envyFreeB);
      }),
    );
  });

  it('envyFreeB is always true after cutAndChoose (K2.4)', () => {
    fc.assert(
      fc.property(cutScenario, ({ items, ratingsA, ratingsB, splitByA }) => {
        const allocation = cutAndChoose(items, ratingsA, ratingsB, splitByA);
        expect(evaluateAllocation(items, ratingsA, ratingsB, allocation).envyFreeB).toBe(true);
      }),
    );
  });

  it('envyFreeB can be false for another allocation (K2.4)', () => {
    const r = evaluateAllocation(['a', 'b'], [1, 1], [5, 0], { A: ['b'], B: ['a'] });
    expect(r).toEqual({ loadA: 1, loadB: 5, envyFreeA: true, envyFreeB: false, envyFree: false });
  });

  it('empty items give zero loads and envy-free (K2.1)', () => {
    expect(evaluateAllocation([], [], [], { A: [], B: [] })).toEqual({
      loadA: 0, loadB: 0, envyFreeA: true, envyFreeB: true, envyFree: true,
    });
  });

  it('throws RangeError for an item not in items (K2.5)', () => {
    expect(() => evaluateAllocation(['a'], [1], [1], { A: ['z'], B: [] })).toThrow(RangeError);
    expect(() => evaluateAllocation(['a'], [1], [1], { A: [], B: ['z'] })).toThrow(RangeError);
  });

  it('validates its arguments', () => {
    expect(() => evaluateAllocation('abc', [], [], { A: [], B: [] })).toThrow(TypeError);
    expect(() => evaluateAllocation(['a'], [1, 2], [1], { A: [], B: [] })).toThrow(RangeError);
    expect(() => evaluateAllocation(['a'], [-1], [1], { A: [], B: [] })).toThrow(RangeError);
    expect(() => evaluateAllocation(['a'], [1], [1], null)).toThrow(TypeError);
  });

  it('does not mutate its arguments', () => {
    fc.assert(
      fc.property(allocScenario, (s) => {
        const copy = structuredClone(s);
        evaluateAllocation(s.items, s.ratingsA, s.ratingsB, s.allocation);
        expect(s).toEqual(copy);
      }),
    );
  });
});

// ---------- chooseFor (K3) ----------

describe('chooseFor', () => {
  const chooseScenario = cutScenario.chain((s) =>
    fc.constantFrom(1, 2).map((bPlate) => ({ ...s, bPlate })),
  );
  const plate = (items, splitByA, onPlate1) =>
    items.filter((_, i) => Boolean(splitByA[i]) === onPlate1);

  it('assigns every item exactly once', () => {
    fc.assert(
      fc.property(chooseScenario, ({ items, splitByA, bPlate }) => {
        const { A, B } = chooseFor(items, splitByA, bPlate);
        expect(A.length + B.length).toBe(items.length);
        expect(sorted([...A, ...B])).toEqual(sorted(items));
        expect(A.filter((x) => B.includes(x))).toEqual([]);
      }),
    );
  });

  it('gives B the plate numbered bPlate and A the other, order kept', () => {
    fc.assert(
      fc.property(chooseScenario, ({ items, splitByA, bPlate }) => {
        const { A, B } = chooseFor(items, splitByA, bPlate);
        const p1 = plate(items, splitByA, true);
        const p2 = plate(items, splitByA, false);
        expect(B).toEqual(bPlate === 1 ? p1 : p2);
        expect(A).toEqual(bPlate === 1 ? p2 : p1);
      }),
    );
  });

  it('agrees with cutAndChoose when bPlate matches describeCut', () => {
    fc.assert(
      fc.property(cutScenario, ({ items, ratingsA, ratingsB, splitByA }) => {
        const { bPlate } = describeCut(items, ratingsA, ratingsB, splitByA);
        expect(chooseFor(items, splitByA, bPlate)).toEqual(
          cutAndChoose(items, ratingsA, ratingsB, splitByA),
        );
      }),
    );
  });

  it('does not mutate its arguments', () => {
    fc.assert(
      fc.property(chooseScenario, ({ items, splitByA, bPlate }) => {
        const itemsCopy = [...items];
        const splitCopy = [...splitByA];
        chooseFor(items, splitByA, bPlate);
        expect(items).toEqual(itemsCopy);
        expect(splitByA).toEqual(splitCopy);
      }),
    );
  });

  it('handles empty items and rejects bad input', () => {
    expect(chooseFor([], [], 1)).toEqual({ A: [], B: [] });
    expect(chooseFor(['a', 'b', 'c'], [true, false, true], 2)).toEqual({ A: ['a', 'c'], B: ['b'] });
    expect(() => chooseFor('x', [], 1)).toThrow(TypeError);
    expect(() => chooseFor([1], 'x', 1)).toThrow(TypeError);
    expect(() => chooseFor([1], [], 1)).toThrow(RangeError);
    expect(() => chooseFor([1], [true], 3)).toThrow(RangeError);
    expect(() => chooseFor([1], [true], undefined)).toThrow(RangeError);
  });
});
