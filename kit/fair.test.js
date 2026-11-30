import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { cutAndChoose, roundRobin, naiveSplit, describeCut, evaluateAllocation, chooseFor, evaluateEF1, compareSlowest, roundRobinPicks, plateTotals, pickOrder, cutterEnvies, nextCutter, autoFillPlates, totalCost } from './fair.js';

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

// ---------- evaluateEF1 ----------

describe('evaluateEF1', () => {
  // Shuffle items into n bundles by assigning each item to a random agent.
  const bundlesScenario = rrScenario.chain((s) =>
    fc
      .array(fc.integer({ min: 0, max: s.costsPerAgent.length - 1 }), {
        minLength: s.items.length,
        maxLength: s.items.length,
      })
      .map((owners) => {
        const bundles = s.costsPerAgent.map(() => []);
        s.items.forEach((item, i) => bundles[owners[i]].push(item));
        return { ...s, bundles };
      }),
  );

  /** Validates: Requirements 1.1, 16.1 */
  it('is EF1 for every roundRobin result', () => {
    fc.assert(
      fc.property(rrScenario, ({ items, costsPerAgent }) => {
        const result = evaluateEF1(items, costsPerAgent, roundRobin(items, costsPerAgent));
        expect(result.ef1).toBe(true);
        expect(result.pairs.every((p) => p.ef1)).toBe(true);
      }),
    );
  });

  /** Validates: Requirements 1.1 */
  it('totals match an independent sum', () => {
    fc.assert(
      fc.property(bundlesScenario, ({ items, costsPerAgent, bundles }) => {
        const { totals } = evaluateEF1(items, costsPerAgent, bundles);
        expect(totals).toEqual(bundles.map((b, a) => bundleValue(b, items, costsPerAgent[a])));
      }),
    );
  });

  /** Validates: Requirements 1.1, 1.2, 1.3 */
  it('pairs have the specified shape and consistent flags', () => {
    fc.assert(
      fc.property(bundlesScenario, ({ items, costsPerAgent, bundles }) => {
        const n = costsPerAgent.length;
        const r = evaluateEF1(items, costsPerAgent, bundles);
        expect(r.pairs).toHaveLength((n * (n - 1)) / 2);
        const expected = [];
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) expected.push([a, b]);
        expect(r.pairs.map((p) => [p.a, p.b])).toEqual(expected);
        for (const p of r.pairs) {
          expect(Object.keys(p).sort()).toEqual(['a', 'aToB', 'b', 'bToA', 'ef1']);
          for (const d of [p.aToB, p.bToA]) {
            expect(Object.keys(d).sort()).toEqual(['envy', 'ef1', 'otherCost', 'ownCost'].sort());
            expect(d.envy).toBe(d.ownCost > d.otherCost);
            if (!d.envy) expect(d.ef1).toBe(true);
          }
          expect(p.aToB.ownCost).toBe(r.totals[p.a]);
          expect(p.aToB.otherCost).toBe(bundleValue(bundles[p.b], items, costsPerAgent[p.a]));
          expect(p.bToA.ownCost).toBe(r.totals[p.b]);
          expect(p.bToA.otherCost).toBe(bundleValue(bundles[p.a], items, costsPerAgent[p.b]));
          expect(p.ef1).toBe(p.aToB.ef1 && p.bToA.ef1);
        }
        expect(r.ef1).toBe(r.pairs.every((p) => p.ef1));
      }),
    );
  });

  /** Validates: Requirements 1.2 */
  it('flags an allocation where one agent hoards all the work', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 8 }), fc.integer({ min: 1, max: 5 }), (count, cost) => {
        const items = Array.from({ length: count }, (_, i) => i);
        const costsPerAgent = [items.map(() => cost), items.map(() => cost)];
        const r = evaluateEF1(items, costsPerAgent, [items, []]);
        expect(r.ef1).toBe(false);
        expect(r.pairs[0].aToB.envy).toBe(true);
        expect(r.pairs[0].aToB.ef1).toBe(false);
      }),
    );
  });

  /** Validates: Requirements 1.9 */
  it('does not mutate its inputs', () => {
    fc.assert(
      fc.property(bundlesScenario, (s) => {
        const copy = structuredClone(s);
        evaluateEF1(s.items, s.costsPerAgent, s.bundles);
        expect(s).toEqual(copy);
      }),
    );
  });

  /** Validates: Requirements 1.8 */
  describe('validation', () => {
    const items = [1, 2];
    const costs = [[1, 2], [2, 1]];
    it('throws TypeError for non-arrays', () => {
      expect(() => evaluateEF1('x', costs, [[1], [2]])).toThrow(TypeError);
      expect(() => evaluateEF1(items, 'x', [[1], [2]])).toThrow(TypeError);
      expect(() => evaluateEF1(items, costs, 'x')).toThrow(TypeError);
    });
    it('throws RangeError for bad costs or agent count', () => {
      expect(() => evaluateEF1(items, [], [])).toThrow(RangeError);
      expect(() => evaluateEF1(items, [[1], [2, 1]], [[1], [2]])).toThrow(RangeError);
      expect(() => evaluateEF1(items, [[1, -1], [2, 1]], [[1], [2]])).toThrow(RangeError);
      expect(() => evaluateEF1(items, [[1, Infinity], [2, 1]], [[1], [2]])).toThrow(RangeError);
    });
    it('throws RangeError for bad bundles', () => {
      expect(() => evaluateEF1(items, costs, [[1, 2]])).toThrow(RangeError);
      expect(() => evaluateEF1(items, costs, [[1], 2])).toThrow(RangeError);
      expect(() => evaluateEF1(items, costs, [[1], [3]])).toThrow(RangeError);
      expect(() => evaluateEF1(items, costs, [[1], [1]])).toThrow(RangeError);
      expect(() => evaluateEF1(items, costs, [[1], []])).toThrow(RangeError);
    });
  });
});

// ---------- compareSlowest ----------

describe('compareSlowest', () => {
  // Two independent random allocations of the same items.
  const twoBundles = (s, ownersA, ownersB) => {
    const make = (owners) => {
      const bundles = s.costsPerAgent.map(() => []);
      s.items.forEach((item, i) => bundles[owners[i]].push(item));
      return bundles;
    };
    return { ...s, baseline: make(ownersA), fair: make(ownersB) };
  };
  const scenario = rrScenario.chain((s) => {
    const owners = fc.array(fc.integer({ min: 0, max: s.costsPerAgent.length - 1 }), {
      minLength: s.items.length,
      maxLength: s.items.length,
    });
    return fc.tuple(owners, owners).map(([a, b]) => twoBundles(s, a, b));
  });
  const slowest = (bundles, items, costsPerAgent) =>
    Math.max(...bundles.map((b, a) => bundleValue(b, items, costsPerAgent[a])));

  /** Validates: Requirements 1.4, 16.1 */
  it('finishes and percent follow the formula', () => {
    fc.assert(
      fc.property(scenario, ({ items, costsPerAgent, baseline, fair }) => {
        const r = compareSlowest(items, costsPerAgent, baseline, fair);
        const base = slowest(baseline, items, costsPerAgent);
        const fin = slowest(fair, items, costsPerAgent);
        expect(r.baselineFinish).toBe(base);
        expect(r.fairFinish).toBe(fin);
        expect(r.percentSooner).toBe(base === 0 ? 0 : ((base - fin) / base) * 100);
      }),
    );
  });

  /** Validates: Requirements 1.4, 16.1 */
  it('is 0 for equal bundles', () => {
    fc.assert(
      fc.property(scenario, ({ items, costsPerAgent, baseline }) => {
        expect(compareSlowest(items, costsPerAgent, baseline, baseline).percentSooner).toBe(0);
      }),
    );
  });

  /** Validates: Requirements 1.4, 16.1 */
  it('is at most 100', () => {
    fc.assert(
      fc.property(scenario, ({ items, costsPerAgent, baseline, fair }) => {
        expect(compareSlowest(items, costsPerAgent, baseline, fair).percentSooner).toBeLessThanOrEqual(100);
      }),
    );
  });

  /** Validates: Requirements 1.4, 16.1 */
  it('gives 0 when the baseline finish is 0', () => {
    const items = [1, 2];
    const zeros = [[0, 0], [0, 0]];
    expect(compareSlowest(items, zeros, [[1], [2]], [[1, 2], []])).toEqual({
      baselineFinish: 0,
      fairFinish: 0,
      percentSooner: 0,
    });
    expect(compareSlowest([], [[]], [[]], [[]]).percentSooner).toBe(0);
  });

  /** Validates: Requirements 1.4 */
  it('matches a worked example', () => {
    const items = [1, 2, 3, 4];
    const costs = [[4, 4, 4, 4], [1, 1, 1, 1]];
    const r = compareSlowest(items, costs, [[1, 2, 3], [4]], [[1], [2, 3, 4]]);
    expect(r).toEqual({ baselineFinish: 12, fairFinish: 4, percentSooner: (8 / 12) * 100 });
  });

  /** Validates: Requirements 1.8 */
  describe('validation', () => {
    const items = [1, 2];
    const costs = [[1, 2], [2, 1]];
    const ok = [[1], [2]];
    it('throws TypeError for non-arrays', () => {
      expect(() => compareSlowest('x', costs, ok, ok)).toThrow(TypeError);
      expect(() => compareSlowest(items, 'x', ok, ok)).toThrow(TypeError);
      expect(() => compareSlowest(items, costs, 'x', ok)).toThrow(TypeError);
      expect(() => compareSlowest(items, costs, ok, 'x')).toThrow(TypeError);
    });
    it('throws RangeError for bad costs or agent count', () => {
      expect(() => compareSlowest(items, [], [], [])).toThrow(RangeError);
      expect(() => compareSlowest(items, [[1], [2, 1]], ok, ok)).toThrow(RangeError);
      expect(() => compareSlowest(items, [[1, -1], [2, 1]], ok, ok)).toThrow(RangeError);
      expect(() => compareSlowest(items, [[1, Infinity], [2, 1]], ok, ok)).toThrow(RangeError);
    });
    it('throws RangeError for bad bundles in either argument', () => {
      for (const bad of [[[1, 2]], [[1], [3]], [[1], [1]], [[1], []]]) {
        expect(() => compareSlowest(items, costs, bad, ok)).toThrow(RangeError);
        expect(() => compareSlowest(items, costs, ok, bad)).toThrow(RangeError);
      }
    });
  });
});

// ---------- roundRobinPicks ----------

describe('roundRobinPicks', () => {
  // **Validates: Requirements 1.5, 1.6, 1.7, 1.9**
  it('regrouped picks equal roundRobin, agent = turn mod n, every item once', () => {
    fc.assert(
      fc.property(rrScenario, ({ items, costsPerAgent }) => {
        const n = costsPerAgent.length;
        const picks = roundRobinPicks(items, costsPerAgent);
        expect(picks).toHaveLength(items.length);
        const grouped = Array.from({ length: n }, () => []);
        picks.forEach((p, t) => {
          expect(p.turn).toBe(t);
          expect(p.agent).toBe(t % n);
          grouped[p.agent].push(p.item);
        });
        expect(grouped).toEqual(roundRobin(items, costsPerAgent));
        expect(sorted(picks.map((p) => p.item))).toEqual(sorted(items));
      }),
    );
  });

  // **Validates: Requirements 1.7**
  it('only the picker\'s total changes, by its cost; totals never decrease; last equals evaluateEF1', () => {
    fc.assert(
      fc.property(rrScenario, ({ items, costsPerAgent }) => {
        const n = costsPerAgent.length;
        const picks = roundRobinPicks(items, costsPerAgent);
        let prev = new Array(n).fill(0);
        for (const p of picks) {
          expect(p.totals).toHaveLength(n);
          for (let a = 0; a < n; a++) {
            const expected = a === p.agent
              ? prev[a] + costsPerAgent[a][items.indexOf(p.item)]
              : prev[a];
            expect(p.totals[a]).toBe(expected);
            expect(p.totals[a]).toBeGreaterThanOrEqual(prev[a]);
          }
          prev = p.totals;
        }
        const bundles = roundRobin(items, costsPerAgent);
        expect(prev).toEqual(evaluateEF1(items, costsPerAgent, bundles).totals);
      }),
    );
  });

  // **Validates: Requirements 1.9**
  it('returns separate totals arrays and does not mutate its arguments', () => {
    fc.assert(
      fc.property(rrScenario, ({ items, costsPerAgent }) => {
        const itemsCopy = structuredClone(items);
        const costsCopy = structuredClone(costsPerAgent);
        const picks = roundRobinPicks(items, costsPerAgent);
        expect(items).toEqual(itemsCopy);
        expect(costsPerAgent).toEqual(costsCopy);
        const arrays = picks.map((p) => p.totals);
        expect(new Set(arrays).size).toBe(arrays.length);
        const snapshot = structuredClone(arrays);
        arrays.forEach((t) => t.fill(-1));
        expect(roundRobinPicks(items, costsPerAgent).map((p) => p.totals)).toEqual(snapshot);
      }),
    );
  });

  // **Validates: Requirements 1.5, 1.7**
  it('handles more agents than items, and no items', () => {
    const picks = roundRobinPicks(['a', 'b'], [[1, 2], [2, 1], [5, 5], [0, 0]]);
    expect(picks.map((p) => [p.turn, p.agent, p.item])).toEqual([[0, 0, 'a'], [1, 1, 'b']]);
    expect(picks[1].totals).toEqual([1, 1, 0, 0]);
    expect(roundRobinPicks([], [[], []])).toEqual([]);
  });

  // **Validates: Requirements 1.8**
  it('validates like roundRobin', () => {
    expect(() => roundRobinPicks('x', [[1]])).toThrow(TypeError);
    expect(() => roundRobinPicks([1], 'x')).toThrow(TypeError);
    expect(() => roundRobinPicks([1], [])).toThrow(RangeError);
    expect(() => roundRobinPicks([1], [[1, 2]])).toThrow(RangeError);
    expect(() => roundRobinPicks([1], [[-1]])).toThrow(RangeError);
    expect(() => roundRobinPicks([1], [[Infinity]])).toThrow(RangeError);
  });
});

// ---------- plateTotals ----------

describe('plateTotals', () => {
  it('sums ratings per plate, skips null, empty plates are 0', () => {
    expect(plateTotals([1, 2, 3, 4], [0, 2, null, 0], 3)).toEqual([5, 0, 2]);
    expect(plateTotals([], [], 2)).toEqual([0, 0]);
  });

  it('throws TypeError for non-array ratings or plateOf', () => {
    expect(() => plateTotals('x', [], 1)).toThrow(TypeError);
    expect(() => plateTotals([], undefined, 1)).toThrow(TypeError);
  });

  it('throws RangeError for bad ratings or length mismatch', () => {
    expect(() => plateTotals([1], [0, 0], 1)).toThrow(RangeError);
    expect(() => plateTotals([-1], [0], 1)).toThrow(RangeError);
    expect(() => plateTotals([NaN], [0], 1)).toThrow(RangeError);
    expect(() => plateTotals([Infinity], [0], 1)).toThrow(RangeError);
  });

  it('throws RangeError for bad n', () => {
    expect(() => plateTotals([], [], 0)).toThrow(RangeError);
    expect(() => plateTotals([], [], 1.5)).toThrow(RangeError);
    expect(() => plateTotals([], [], '2')).toThrow(RangeError);
  });

  it('throws RangeError for bad plateOf entries', () => {
    expect(() => plateTotals([1], [2], 2)).toThrow(RangeError);
    expect(() => plateTotals([1], [-1], 2)).toThrow(RangeError);
    expect(() => plateTotals([1], [0.5], 2)).toThrow(RangeError);
    expect(() => plateTotals([1], [undefined], 2)).toThrow(RangeError);
  });

  // **Validates: Requirements 2.11, 7.1, 7.2, 7.4**
  it('totals equal per-plate sums, add up to the placed ratings, ignore null, and do not mutate', () => {
    const scenario = fc.integer({ min: 1, max: 5 }).chain((n) =>
      fc.array(
        fc.record({
          r: fc.integer({ min: 0, max: 100 }),
          p: fc.option(fc.integer({ min: 0, max: n - 1 }), { nil: null }),
        }),
        { maxLength: 20 },
      ).map((bites) => ({ n, ratings: bites.map((b) => b.r), plateOf: bites.map((b) => b.p) })),
    );
    fc.assert(
      fc.property(scenario, ({ n, ratings, plateOf }) => {
        const r0 = [...ratings];
        const p0 = [...plateOf];
        const totals = plateTotals(ratings, plateOf, n);
        expect(totals).toHaveLength(n);
        for (let p = 0; p < n; p++) {
          expect(totals[p]).toBe(ratings.reduce((s, r, i) => (plateOf[i] === p ? s + r : s), 0));
        }
        const placed = ratings.reduce((s, r, i) => (plateOf[i] === null ? s : s + r), 0);
        expect(totals.reduce((s, t) => s + t, 0)).toBe(placed);
        expect(ratings).toEqual(r0);
        expect(plateOf).toEqual(p0);
      }),
    );
  });
});

// ---------- pickOrder ----------

describe('pickOrder', () => {
  it('n = 1 gives [0]', () => {
    expect(pickOrder(1, 0)).toEqual([0]);
  });

  it('n = 2 gives the other roommate, then the cutter', () => {
    expect(pickOrder(2, 0)).toEqual([1, 0]);
    expect(pickOrder(2, 1)).toEqual([0, 1]);
  });

  it('n = 4 walks forward from the cutter and ends on the cutter', () => {
    expect(pickOrder(4, 0)).toEqual([1, 2, 3, 0]);
    expect(pickOrder(4, 1)).toEqual([2, 3, 0, 1]);
  });

  it('wraps from D to A when D cuts', () => {
    expect(pickOrder(4, 3)).toEqual([0, 1, 2, 3]);
  });

  it('rejects bad input', () => {
    for (const n of [0, -1, 1.5, NaN, Infinity, '2', undefined, null]) {
      expect(() => pickOrder(n, 0)).toThrow(RangeError);
    }
    for (const cutter of [-1, 2, 1.5, NaN, '0', undefined, null]) {
      expect(() => pickOrder(2, cutter)).toThrow(RangeError);
    }
  });

  // **Validates: Requirements 3.2, 3.3**
  it('is a permutation of 0..n-1, starts after the cutter, cutter last', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }).chain((n) =>
          fc.record({ n: fc.constant(n), cutter: fc.integer({ min: 0, max: n - 1 }) }),
        ),
        ({ n, cutter }) => {
          const order = pickOrder(n, cutter);
          expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
          expect(order[n - 1]).toBe(cutter);
          if (n > 1) expect(order[0]).toBe((cutter + 1) % n);
        },
      ),
    );
  });
});

// ---------- cutterEnvies ----------

describe('cutterEnvies', () => {
  it('equal totals give false', () => {
    expect(cutterEnvies([3, 3, 3], 1)).toBe(false);
    expect(cutterEnvies([0, 0], 0)).toBe(false);
  });

  it('true when another plate is strictly lower, false when own is the minimum', () => {
    expect(cutterEnvies([2, 5], 1)).toBe(true);
    expect(cutterEnvies([2, 5], 0)).toBe(false);
    expect(cutterEnvies([7], 0)).toBe(false);
  });

  it('uses the plate index, not the roommate index', () => {
    const totals = [5, 4, 1];
    expect(cutterEnvies(totals, 2)).toBe(false);
    expect(cutterEnvies(totals, 0)).toBe(true);
  });

  it('rejects bad input', () => {
    for (const totals of [undefined, null, 'abc', 5, {}]) {
      expect(() => cutterEnvies(totals, 0)).toThrow(TypeError);
    }
    for (const totals of [[], [-1, 2], [NaN], [Infinity, 1], ['1', 2]]) {
      expect(() => cutterEnvies(totals, 0)).toThrow(RangeError);
    }
    for (const cutterPlate of [-1, 2, 1.5, NaN, '0', undefined, null]) {
      expect(() => cutterEnvies([1, 2], cutterPlate)).toThrow(RangeError);
    }
  });

  // **Validates: Requirements 5.1, 5.2, 5.4**
  it('never true when own plate is a minimum, true exactly when another is strictly lower', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 20 }), { minLength: 1, maxLength: 8 }).chain((totals) =>
          fc.record({
            totals: fc.constant(totals),
            cutterPlate: fc.integer({ min: 0, max: totals.length - 1 }),
          }),
        ),
        ({ totals, cutterPlate }) => {
          const copy = [...totals];
          const result = cutterEnvies(totals, cutterPlate);
          expect(totals).toEqual(copy);
          if (totals[cutterPlate] === Math.min(...totals)) expect(result).toBe(false);
          expect(result).toBe(totals.some((t, j) => j !== cutterPlate && t < totals[cutterPlate]));
        },
      ),
    );
  });
});

// ---------- nextCutter ----------

describe('nextCutter', () => {
  it('moves to the next roommate', () => {
    expect(nextCutter(0, 4)).toBe(1);
    expect(nextCutter(2, 4)).toBe(3);
  });
  it('wraps from the last roommate to 0', () => {
    expect(nextCutter(3, 4)).toBe(0);
    expect(nextCutter(1, 2)).toBe(0);
  });
  it('returns 0 for n = 1', () => {
    expect(nextCutter(0, 1)).toBe(0);
  });
  it('throws RangeError for a bad n or cutter', () => {
    for (const n of [0, -1, 1.5, NaN, Infinity, '3', undefined, null]) {
      expect(() => nextCutter(0, n)).toThrow(RangeError);
    }
    for (const cutter of [-1, 3, 1.5, NaN, '0', undefined, null]) {
      expect(() => nextCutter(cutter, 3)).toThrow(RangeError);
    }
  });
  // **Validates: Requirements 6.2, 6.5**
  it('stays in 0..n-1 and returns to the start after n weeks', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }).chain((n) =>
          fc.record({ n: fc.constant(n), start: fc.integer({ min: 0, max: n - 1 }) }),
        ),
        ({ n, start }) => {
          let c = start;
          for (let k = 0; k < n; k++) {
            c = nextCutter(c, n);
            expect(c).toBeGreaterThanOrEqual(0);
            expect(c).toBeLessThan(n);
          }
          expect(c).toBe(start);
        },
      ),
    );
  });
});

// ---------- autoFillPlates ----------
describe('autoFillPlates', () => {
  it('gives a fixed array for [5,4,3,3,2,1] on 2 plates', () => {
    const plateOf = autoFillPlates([5, 4, 3, 3, 2, 1], 2);
    expect(plateOf).toEqual([0, 1, 1, 0, 1, 0]);
    expect(plateTotals([5, 4, 3, 3, 2, 1], plateOf, 2)).toEqual([9, 9]);
  });
  it('breaks ties by index', () => {
    expect(autoFillPlates([3, 3, 3], 2)).toEqual([0, 1, 0]);
  });
  it('returns [] for empty input', () => {
    expect(autoFillPlates([], 3)).toEqual([]);
  });
  it('leaves plates empty when there are fewer bites than plates', () => {
    expect(autoFillPlates([2, 1], 4)).toEqual([0, 1]);
  });
  it('throws TypeError for a non-array', () => {
    expect(() => autoFillPlates('123', 2)).toThrow(TypeError);
    expect(() => autoFillPlates(null, 2)).toThrow(TypeError);
  });
  it('throws RangeError for bad ratings or plate counts', () => {
    expect(() => autoFillPlates([1, NaN], 2)).toThrow(RangeError);
    expect(() => autoFillPlates([1, Infinity], 2)).toThrow(RangeError);
    expect(() => autoFillPlates([1, -1], 2)).toThrow(RangeError);
    expect(() => autoFillPlates([1], 0)).toThrow(RangeError);
    expect(() => autoFillPlates([1], 1.5)).toThrow(RangeError);
    expect(() => autoFillPlates([1], '2')).toThrow(RangeError);
  });
  it('does not mutate its input', () => {
    const ratings = [1, 5, 3, 3];
    const copy = [...ratings];
    autoFillPlates(ratings, 2);
    expect(ratings).toEqual(copy);
  });
  const ratingsArb = fc.array(fc.integer({ min: 0, max: 5 }), { maxLength: 24 });
  const platesArb = fc.integer({ min: 1, max: 4 });
  it('places every bite once with an in-range index', () => {
    fc.assert(fc.property(ratingsArb, platesArb, (ratings, n) => {
      const plateOf = autoFillPlates(ratings, n);
      expect(plateOf).toHaveLength(ratings.length);
      expect(plateOf.every((p) => Number.isInteger(p) && p >= 0 && p < n)).toBe(true);
    }));
  });
  it('is deterministic', () => {
    fc.assert(fc.property(ratingsArb, platesArb, (ratings, n) => {
      expect(autoFillPlates(ratings, n)).toEqual(autoFillPlates(ratings, n));
    }));
  });
  it('keeps max total minus min total within the largest rating', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 5 }), { minLength: 1, maxLength: 24 }), fc.integer({ min: 2, max: 4 }), (ratings, n) => {
      const totals = plateTotals(ratings, autoFillPlates(ratings, n), n);
      expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(Math.max(...ratings));
    }));
  });
  it('gives equal totals on 2 plates for an even count of equal ratings', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 12 }), (v, half) => {
      const ratings = Array(half * 2).fill(v);
      const totals = plateTotals(ratings, autoFillPlates(ratings, 2), 2);
      expect(totals[0]).toBe(totals[1]);
    }));
  });
});

// ---------- totalCost ----------

describe('totalCost', () => {
  const items = ['a', 'b', 'c'];
  const costs = [
    [1, 2, 3],
    [4, 5, 6],
  ];

  // **Validates: Requirements 11.2**
  it('known small case: per-agent sums and total', () => {
    // agent 0 holds a and c (1 + 3), agent 1 holds b (5)
    expect(totalCost(items, costs, [['a', 'c'], ['b']])).toEqual({ perAgent: [4, 5], total: 9 });
  });

  // **Validates: Requirements 11.4**
  it('every bundle empty gives zeros and a total of 0', () => {
    expect(totalCost([], [[], []], [[], []])).toEqual({ perAgent: [0, 0], total: 0 });
  });

  // **Validates: Requirements 11.2**
  it('total equals the sum of perAgent', () => {
    const r = totalCost(items, costs, [['b'], ['a', 'c']]);
    expect(r.perAgent).toEqual([2, 10]);
    expect(r.total).toBe(sum(r.perAgent));
  });

  // **Validates: Requirements 11.2, 11.6**
  it('Feature: ghostcrew-custom, Property 1: totalCost sums agent costs per bundle', () => {
    const scenario = fc.integer({ min: 1, max: 5 }).chain((n) =>
      fc.integer({ min: 0, max: 10 }).chain((m) =>
        fc.record({
          n: fc.constant(n),
          m: fc.constant(m),
          costs: fc.array(fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: m, maxLength: m }), { minLength: n, maxLength: n }),
          owners: fc.array(fc.integer({ min: 0, max: n - 1 }), { minLength: m, maxLength: m }),
        }),
      ),
    );
    fc.assert(
      fc.property(scenario, ({ n, m, costs, owners }) => {
        const items = Array.from({ length: m }, (_, i) => i);
        const bundles = Array.from({ length: n }, (_, a) => items.filter((i) => owners[i] === a));
        const r = totalCost(items, costs, bundles);
        expect(r.perAgent).toHaveLength(n);
        for (let a = 0; a < n; a++) {
          expect(r.perAgent[a]).toBe(sum(bundles[a].map((i) => costs[a][i])));
        }
        expect(r.total).toBe(sum(r.perAgent));
      }),
      { numRuns: 100 },
    );
  });

  // **Validates: Requirements 11.4, 11.6**
  it('Feature: ghostcrew-custom, Property 2: Empty bundles give zeros', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 8 }), (n) => {
        const bundles = Array.from({ length: n }, () => []);
        const costRows = Array.from({ length: n }, () => []);
        const r = totalCost([], costRows, bundles);
        expect(r.perAgent).toEqual(Array(n).fill(0));
        expect(r.total).toBe(0);
      }),
      { numRuns: 100 },
    );
  });

  // **Validates: Requirements 11.5, 11.6**
  it('Feature: ghostcrew-custom, Property 3: totalCost is reorder-invariant', () => {
    const scenario = fc.integer({ min: 1, max: 5 }).chain((n) =>
      fc.integer({ min: 0, max: 10 }).chain((m) =>
        fc.record({
          n: fc.constant(n),
          m: fc.constant(m),
          costs: fc.array(fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: m, maxLength: m }), { minLength: n, maxLength: n }),
          owners: fc.array(fc.integer({ min: 0, max: n - 1 }), { minLength: m, maxLength: m }),
          keys: fc.array(fc.integer(), { minLength: n, maxLength: n }),
        }),
      ),
    );
    fc.assert(
      fc.property(scenario, ({ n, m, costs, owners, keys }) => {
        const items = Array.from({ length: m }, (_, i) => i);
        const bundles = Array.from({ length: n }, (_, a) => items.filter((i) => owners[i] === a));
        const perm = Array.from({ length: n }, (_, a) => a).sort((x, y) => keys[x] - keys[y] || x - y);
        const base = totalCost(items, costs, bundles);
        const permuted = totalCost(
          items,
          perm.map((a) => costs[a]),
          perm.map((a) => bundles[a]),
        );
        expect(permuted.total).toBe(base.total);
        expect(permuted.perAgent).toEqual(perm.map((a) => base.perAgent[a]));
      }),
      { numRuns: 100 },
    );
  });

  // **Validates: Requirements 11.3, 11.6**
  it('Feature: ghostcrew-custom, Property 4: totalCost rejects malformed input like evaluateEF1', () => {
    const scenario = fc.integer({ min: 1, max: 5 }).chain((n) =>
      fc.integer({ min: 1, max: 8 }).chain((m) =>
        fc.record({
          n: fc.constant(n),
          m: fc.constant(m),
          costs: fc.array(fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: m, maxLength: m }), { minLength: n, maxLength: n }),
          owners: fc.array(fc.integer({ min: 0, max: n - 1 }), { minLength: m, maxLength: m }),
          kind: fc.constantFrom(
            'itemsNotArray', 'costsNotArray', 'bundlesNotArray', 'noAgents', 'rowNotArray',
            'rowWrongLength', 'negativeCost', 'nanCost', 'extraBundle', 'missingBundle',
            'bundleNotArray', 'foreignItem', 'duplicateItem', 'missingItem',
          ),
          bad: fc.constantFrom(null, undefined, 'x', 42, {}),
          row: fc.nat(),
          col: fc.nat(),
        }),
      ),
    );
    const thrown = (fn, args) => {
      try {
        fn(...args);
      } catch (e) {
        return e;
      }
      return null;
    };
    fc.assert(
      fc.property(scenario, ({ n, m, costs, owners, kind, bad, row, col }) => {
        const items = Array.from({ length: m }, (_, i) => i);
        let rows = costs.map((r) => [...r]);
        let bundles = Array.from({ length: n }, (_, a) => items.filter((i) => owners[i] === a));
        let its = items;
        const r = row % n;
        const c = col % m;
        switch (kind) {
          case 'itemsNotArray': its = bad; break;
          case 'costsNotArray': rows = bad; break;
          case 'bundlesNotArray': bundles = bad; break;
          case 'noAgents': rows = []; bundles = []; break;
          case 'rowNotArray': rows[r] = bad; break;
          case 'rowWrongLength': rows[r] = rows[r].slice(1); break;
          case 'negativeCost': rows[r][c] = -1; break;
          case 'nanCost': rows[r][c] = NaN; break;
          case 'extraBundle': bundles = [...bundles, []]; break;
          case 'missingBundle': bundles = bundles.slice(1); break;
          case 'bundleNotArray': bundles[r] = bad; break;
          case 'foreignItem': bundles[r] = [...bundles[r], 'foreign']; break;
          case 'duplicateItem': bundles[r] = [...bundles[r], c]; break;
          case 'missingItem': bundles = bundles.map((b) => b.filter((i) => i !== c)); break;
        }
        const args = [its, rows, bundles];
        const expected = thrown(evaluateEF1, args);
        const actual = thrown(totalCost, args);
        expect(expected).not.toBeNull();
        expect(actual).not.toBeNull();
        expect(actual.constructor).toBe(expected.constructor);
        expect(actual.message).toBe(expected.message);
      }),
      { numRuns: 100 },
    );
  });

  // **Validates: Requirements 11.3**
  describe('validation table (same class and message as evaluateEF1)', () => {
    const ok = [['a', 'c'], ['b']];
    const rows = [
      ['items not an array', ['x', costs, ok], TypeError, 'items must be an array'],
      ['costsPerAgent not an array', [items, 'x', ok], TypeError, 'costsPerAgent must be an array'],
      ['bundles not an array', [items, costs, 'x'], TypeError, 'bundles must be an array'],
      ['no agents', [items, [], []], RangeError, 'costsPerAgent must have at least one agent'],
      ['cost row not an array', [items, [[1, 2, 3], 'x'], ok], TypeError, 'costsPerAgent[1] must be an array'],
      ['cost row wrong length', [items, [[1, 2], [4, 5, 6]], ok], RangeError, 'costsPerAgent[0] must have the same length as items'],
      ['cost negative', [items, [[1, -2, 3], [4, 5, 6]], ok], RangeError, 'costsPerAgent[0] must contain finite numbers >= 0'],
      ['cost not finite', [items, [[1, 2, 3], [4, NaN, 6]], ok], RangeError, 'costsPerAgent[1] must contain finite numbers >= 0'],
      ['wrong bundle count', [items, costs, [['a', 'b', 'c']]], RangeError, 'bundles must hold exactly one array per agent'],
      ['bundle not an array', [items, costs, [['a', 'b', 'c'], 'x']], RangeError, 'bundles[1] must be an array'],
      ['item not in items', [items, costs, [['a', 'z'], ['b', 'c']]], RangeError, 'bundles hold an item that is not in items'],
      ['item twice', [items, costs, [['a', 'b'], ['b', 'c']]], RangeError, 'bundles must hold every item exactly once'],
      ['item missing', [items, costs, [['a'], ['b']]], RangeError, 'bundles must hold every item exactly once'],
    ];

    it.each(rows)('%s', (_name, args, ErrorClass, message) => {
      expect(() => totalCost(...args)).toThrow(ErrorClass);
      expect(() => totalCost(...args)).toThrow(message);
    });
  });
});
