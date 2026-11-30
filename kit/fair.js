// Fair-division kit. Plain ES module, no dependencies.

/**
 * Deal items like cards into n bundles: item i goes to bundle i mod n.
 * Reads no preference data. Does not mutate `items`.
 * @param {Array} items
 * @param {number} n integer >= 1
 * @returns {Array<Array>} n bundles
 */
export function naiveSplit(items, n) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError('n must be an integer >= 1');
  }
  const groups = Array.from({ length: n }, () => []);
  for (let i = 0; i < items.length; i++) {
    groups[i % n].push(items[i]);
  }
  return groups;
}

function checkRatings(name, ratings, length) {
  if (!Array.isArray(ratings)) {
    throw new TypeError(`${name} must be an array`);
  }
  if (ratings.length !== length) {
    throw new RangeError(`${name} must have the same length as items`);
  }
  for (const r of ratings) {
    if (typeof r !== 'number' || !Number.isFinite(r) || r < 0) {
      throw new RangeError(`${name} must contain finite numbers >= 0`);
    }
  }
}

/**
 * A cuts items into two plates, B takes the plate B dislikes less.
 * Plate 1 = items where splitByA[i] is true, plate 2 = false, original order kept.
 * Ratings are dislike scores (higher is worse). B takes the lower ratingsB sum;
 * ties go to the plate with the higher ratingsA sum, then plate 1.
 * Does not mutate its arguments.
 * @param {Array} items
 * @param {number[]} ratingsA
 * @param {number[]} ratingsB
 * @param {boolean[]} splitByA
 * @returns {{A: Array, B: Array}}
 */
export function cutAndChoose(items, ratingsA, ratingsB, splitByA) {
  const { plate1, plate2, bPlate } = planCut(items, ratingsA, ratingsB, splitByA);
  return bPlate === 1 ? { A: plate2, B: plate1 } : { A: plate1, B: plate2 };
}

/**
 * Describe a cut: each person's rating totals per plate, and which plate B takes.
 * `bPlate` comes from the same logic as `cutAndChoose`, tie rules included.
 * Validates like `cutAndChoose`. Does not mutate its arguments.
 * @param {Array} items
 * @param {number[]} ratingsA
 * @param {number[]} ratingsB
 * @param {boolean[]} splitByA
 * @returns {{totalsA: [number, number], totalsB: [number, number], bPlate: 1 | 2}}
 */
export function describeCut(items, ratingsA, ratingsB, splitByA) {
  const { a1, a2, b1, b2, bPlate } = planCut(items, ratingsA, ratingsB, splitByA);
  return { totalsA: [a1, a2], totalsB: [b1, b2], bPlate };
}

/**
 * Judge a two-person allocation. Loads are each person's own dislike totals
 * for their own bundle. A person is envy-free when their own bundle costs them
 * no more than the other bundle does (by their own ratings).
 * Items are matched to ratings by index in `items`. Does not mutate its arguments.
 * @param {Array} items
 * @param {number[]} ratingsA
 * @param {number[]} ratingsB
 * @param {{A: Array, B: Array}} allocation
 * @returns {{loadA: number, loadB: number, envyFreeA: boolean, envyFreeB: boolean, envyFree: boolean}}
 */
export function evaluateAllocation(items, ratingsA, ratingsB, allocation) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }
  checkRatings('ratingsA', ratingsA, items.length);
  checkRatings('ratingsB', ratingsB, items.length);
  if (allocation === null || typeof allocation !== 'object' ||
    !Array.isArray(allocation.A) || !Array.isArray(allocation.B)) {
    throw new TypeError('allocation must be an object with array fields A and B');
  }
  const total = (ratings, bundle) =>
    bundle.reduce((sum, item) => {
      const i = items.indexOf(item);
      if (i === -1) throw new RangeError('allocation holds an item that is not in items');
      return sum + ratings[i];
    }, 0);

  const loadA = total(ratingsA, allocation.A);
  const loadB = total(ratingsB, allocation.B);
  const envyFreeA = loadA <= total(ratingsA, allocation.B);
  const envyFreeB = loadB <= total(ratingsB, allocation.A);
  return { loadA, loadB, envyFreeA, envyFreeB, envyFree: envyFreeA && envyFreeB };
}

/**
 * The allocation when B takes plate `bPlate` of a cut, whatever the ratings.
 * Plate 1 = items where splitByA[i] is true, plate 2 = false, original order kept.
 * Does not mutate its arguments.
 * @param {Array} items
 * @param {boolean[]} splitByA
 * @param {1 | 2} bPlate
 * @returns {{A: Array, B: Array}}
 */
export function chooseFor(items, splitByA, bPlate) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }
  if (bPlate !== 1 && bPlate !== 2) {
    throw new RangeError('bPlate must be 1 or 2');
  }
  const zeros = items.map(() => 0);
  const { plate1, plate2 } = planCut(items, zeros, zeros, splitByA);
  return bPlate === 1 ? { A: plate2, B: plate1 } : { A: plate1, B: plate2 };
}

// Shared by cutAndChoose, describeCut and chooseFor: validate, build plates, sum ratings, pick B's plate.
function planCut(items, ratingsA, ratingsB, splitByA) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }
  if (!Array.isArray(splitByA)) {
    throw new TypeError('splitByA must be an array');
  }
  const n = items.length;
  if (splitByA.length !== n) {
    throw new RangeError('splitByA must have the same length as items');
  }
  checkRatings('ratingsA', ratingsA, n);
  checkRatings('ratingsB', ratingsB, n);

  const plate1 = [];
  const plate2 = [];
  let b1 = 0;
  let b2 = 0;
  let a1 = 0;
  let a2 = 0;
  for (let i = 0; i < n; i++) {
    if (splitByA[i]) {
      plate1.push(items[i]);
      b1 += ratingsB[i];
      a1 += ratingsA[i];
    } else {
      plate2.push(items[i]);
      b2 += ratingsB[i];
      a2 += ratingsA[i];
    }
  }

  let bTakesPlate1;
  if (b1 !== b2) bTakesPlate1 = b1 < b2;
  else if (a1 !== a2) bTakesPlate1 = a1 > a2;
  else bTakesPlate1 = true;

  return { plate1, plate2, a1, a2, b1, b2, bPlate: bTakesPlate1 ? 1 : 2 };
}

/**
 * Agents take turns (agent t mod n on turn t), each taking the remaining task
 * with the lowest cost in its row; ties go to the lowest item index.
 * Bundles hold original item values in pick order. Does not mutate its arguments.
 * @param {Array} items
 * @param {number[][]} costsPerAgent one row of costs per agent
 * @returns {Array<Array>} one bundle per agent
 */
export function roundRobin(items, costsPerAgent) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }
  if (!Array.isArray(costsPerAgent)) {
    throw new TypeError('costsPerAgent must be an array');
  }
  if (costsPerAgent.length === 0) {
    throw new RangeError('costsPerAgent must have at least one agent');
  }
  costsPerAgent.forEach((row, a) => checkRatings(`costsPerAgent[${a}]`, row, items.length));

  const agents = costsPerAgent.length;
  const bundles = Array.from({ length: agents }, () => []);
  const remaining = items.map((_, i) => i);
  for (let turn = 0; turn < items.length; turn++) {
    const agent = turn % agents;
    const row = costsPerAgent[agent];
    let best = 0;
    for (let k = 1; k < remaining.length; k++) {
      if (row[remaining[k]] < row[remaining[best]]) best = k;
    }
    const [index] = remaining.splice(best, 1);
    bundles[agent].push(items[index]);
  }
  return bundles;
}

/**
 * The picks of `roundRobin`, one entry per task in turn order. `totals` holds
 * every agent's running total right after that pick (a fresh array per pick).
 * Same rules as `roundRobin`. Does not mutate its arguments.
 * @param {Array} items
 * @param {number[][]} costsPerAgent one row of costs per agent
 * @returns {Array<{turn: number, agent: number, item: *, totals: number[]}>}
 */
export function roundRobinPicks(items, costsPerAgent) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }
  if (!Array.isArray(costsPerAgent)) {
    throw new TypeError('costsPerAgent must be an array');
  }
  if (costsPerAgent.length === 0) {
    throw new RangeError('costsPerAgent must have at least one agent');
  }
  costsPerAgent.forEach((row, a) => checkRatings(`costsPerAgent[${a}]`, row, items.length));

  const agents = costsPerAgent.length;
  const running = new Array(agents).fill(0);
  const remaining = items.map((_, i) => i);
  const picks = [];
  for (let turn = 0; turn < items.length; turn++) {
    const agent = turn % agents;
    const row = costsPerAgent[agent];
    let best = 0;
    for (let k = 1; k < remaining.length; k++) {
      if (row[remaining[k]] < row[remaining[best]]) best = k;
    }
    const [index] = remaining.splice(best, 1);
    running[agent] += row[index];
    picks.push({ turn, agent, item: items[index], totals: [...running] });
  }
  return picks;
}

/**
 * Judge n bundles with the EF1 test. Agent i judging bundle j envies when
 * i's cost for its own bundle is higher than i's cost for j's bundle. The pair
 * is EF1 when removing one task from i's own bundle ends that envy.
 * Costs are matched to items by `items.indexOf(item)`; items must be distinct.
 * Does not mutate its arguments.
 * @param {Array} items
 * @param {number[][]} costsPerAgent one row of costs per agent
 * @param {Array<Array>} bundles one bundle per agent
 * @returns {{totals: number[], ef1: boolean, pairs: Array<{a: number, b: number, ef1: boolean,
 *   aToB: {ownCost: number, otherCost: number, envy: boolean, ef1: boolean},
 *   bToA: {ownCost: number, otherCost: number, envy: boolean, ef1: boolean}}>}}
 */
export function evaluateEF1(items, costsPerAgent, bundles) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }
  if (!Array.isArray(costsPerAgent)) {
    throw new TypeError('costsPerAgent must be an array');
  }
  if (!Array.isArray(bundles)) {
    throw new TypeError('bundles must be an array');
  }
  if (costsPerAgent.length === 0) {
    throw new RangeError('costsPerAgent must have at least one agent');
  }
  costsPerAgent.forEach((row, a) => checkRatings(`costsPerAgent[${a}]`, row, items.length));
  const agents = costsPerAgent.length;
  if (bundles.length !== agents) {
    throw new RangeError('bundles must hold exactly one array per agent');
  }
  const seen = new Set();
  bundles.forEach((bundle, a) => {
    if (!Array.isArray(bundle)) {
      throw new RangeError(`bundles[${a}] must be an array`);
    }
    for (const item of bundle) {
      if (!items.includes(item)) {
        throw new RangeError('bundles hold an item that is not in items');
      }
      if (seen.has(item)) {
        throw new RangeError('bundles must hold every item exactly once');
      }
      seen.add(item);
    }
  });
  if (seen.size !== items.length) {
    throw new RangeError('bundles must hold every item exactly once');
  }

  const costOf = (agent, item) => costsPerAgent[agent][items.indexOf(item)];
  const load = (agent, bundle) => bundle.reduce((s, item) => s + costOf(agent, item), 0);
  const totals = bundles.map((bundle, a) => load(a, bundle));

  const judge = (i, j) => {
    const ownCost = totals[i];
    const otherCost = load(i, bundles[j]);
    const envy = ownCost > otherCost;
    const ef1 = !envy || bundles[i].some((item) => ownCost - costOf(i, item) <= otherCost);
    return { ownCost, otherCost, envy, ef1 };
  };

  const pairs = [];
  for (let a = 0; a < agents; a++) {
    for (let b = a + 1; b < agents; b++) {
      const aToB = judge(a, b);
      const bToA = judge(b, a);
      pairs.push({ a, b, aToB, bToA, ef1: aToB.ef1 && bToA.ef1 });
    }
  }
  return { totals, pairs, ef1: pairs.every((p) => p.ef1) };
}

/**
 * Total cost each agent carries under a split, and the sum over all agents.
 * Validates like `evaluateEF1`, in the same order with the same messages.
 * Costs are matched to items by `items.indexOf(item)`; items must be distinct.
 * Does not mutate its arguments.
 * @param {Array} items
 * @param {number[][]} costsPerAgent one row of costs per agent
 * @param {Array<Array>} bundles one bundle per agent
 * @returns {{perAgent: number[], total: number}}
 */
export function totalCost(items, costsPerAgent, bundles) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }
  if (!Array.isArray(costsPerAgent)) {
    throw new TypeError('costsPerAgent must be an array');
  }
  if (!Array.isArray(bundles)) {
    throw new TypeError('bundles must be an array');
  }
  if (costsPerAgent.length === 0) {
    throw new RangeError('costsPerAgent must have at least one agent');
  }
  costsPerAgent.forEach((row, a) => checkRatings(`costsPerAgent[${a}]`, row, items.length));
  if (bundles.length !== costsPerAgent.length) {
    throw new RangeError('bundles must hold exactly one array per agent');
  }
  const seen = new Set();
  bundles.forEach((bundle, a) => {
    if (!Array.isArray(bundle)) {
      throw new RangeError(`bundles[${a}] must be an array`);
    }
    for (const item of bundle) {
      if (!items.includes(item)) {
        throw new RangeError('bundles hold an item that is not in items');
      }
      if (seen.has(item)) {
        throw new RangeError('bundles must hold every item exactly once');
      }
      seen.add(item);
    }
  });
  if (seen.size !== items.length) {
    throw new RangeError('bundles must hold every item exactly once');
  }
  const perAgent = bundles.map((bundle, a) =>
    bundle.reduce((sum, item) => sum + costsPerAgent[a][items.indexOf(item)], 0));
  const total = perAgent.reduce((sum, v) => sum + v, 0);
  return { perAgent, total };
}

/**
 * Compare how long the slowest agent takes under two allocations. A finish is
 * the highest load among agents. `percentSooner` is unrounded and is 0 when
 * the baseline finish is 0. Validates like `evaluateEF1`, for both bundle sets.
 * Costs are matched to items by `items.indexOf(item)`; items must be distinct.
 * Does not mutate its arguments.
 * @param {Array} items
 * @param {number[][]} costsPerAgent one row of costs per agent
 * @param {Array<Array>} baselineBundles one bundle per agent
 * @param {Array<Array>} fairBundles one bundle per agent
 * @returns {{baselineFinish: number, fairFinish: number, percentSooner: number}}
 */
export function compareSlowest(items, costsPerAgent, baselineBundles, fairBundles) {
  const baselineFinish = Math.max(...evaluateEF1(items, costsPerAgent, baselineBundles).totals);
  const fairFinish = Math.max(...evaluateEF1(items, costsPerAgent, fairBundles).totals);
  const percentSooner =
    baselineFinish === 0 ? 0 : ((baselineFinish - fairFinish) / baselineFinish) * 100;
  return { baselineFinish, fairFinish, percentSooner };
}

/**
 * Sum ratings per plate. `plateOf[i]` is the plate index of bite i, or `null`
 * when the bite is still in the tray (counts nowhere). Empty plates total 0.
 * Does not mutate its arguments.
 * @param {number[]} ratings one rating per bite
 * @param {Array<number|null>} plateOf plate index (0..n-1) or null per bite
 * @param {number} n integer >= 1, the number of plates
 * @returns {number[]} n totals
 */
export function plateTotals(ratings, plateOf, n) {
  if (!Array.isArray(ratings)) {
    throw new TypeError('ratings must be an array');
  }
  if (!Array.isArray(plateOf)) {
    throw new TypeError('plateOf must be an array');
  }
  checkRatings('ratings', ratings, plateOf.length);
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError('n must be an integer >= 1');
  }
  const totals = new Array(n).fill(0);
  for (let i = 0; i < plateOf.length; i++) {
    const p = plateOf[i];
    if (p === null) continue;
    if (!Number.isInteger(p) || p < 0 || p >= n) {
      throw new RangeError('plateOf must hold null or an integer in 0..n-1');
    }
    totals[p] += ratings[i];
  }
  return totals;
}

/**
 * The order roommates pick plates in: the roommate after the cutter first,
 * wrapping around, with the cutter last. For n = 1 it returns [0].
 * @param {number} n integer >= 1, the number of roommates
 * @param {number} cutter integer in 0..n-1
 * @returns {number[]} n roommate indexes
 */
export function pickOrder(n, cutter) {
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError('n must be an integer >= 1');
  }
  if (!Number.isInteger(cutter) || cutter < 0 || cutter >= n) {
    throw new RangeError('cutter must be an integer in 0..n-1');
  }
  return Array.from({ length: n }, (_, k) => (cutter + 1 + k) % n);
}

/**
 * Whether the cutter would swap plates: true exactly when some other plate has
 * a strictly lower total than the cutter's own. Equal totals return false.
 * `cutterPlate` is the index of the plate the cutter holds, not the cutter's
 * roommate index. Does not mutate `totals`.
 * @param {number[]} totals one total per plate
 * @param {number} cutterPlate integer in 0..totals.length-1
 * @returns {boolean}
 */
export function cutterEnvies(totals, cutterPlate) {
  if (!Array.isArray(totals)) {
    throw new TypeError('totals must be an array');
  }
  if (totals.length === 0) {
    throw new RangeError('totals must not be empty');
  }
  checkRatings('totals', totals, totals.length);
  if (!Number.isInteger(cutterPlate) || cutterPlate < 0 || cutterPlate >= totals.length) {
    throw new RangeError('cutterPlate must be an integer in 0..totals.length-1');
  }
  return totals.some((t, j) => j !== cutterPlate && t < totals[cutterPlate]);
}

/**
 * The next cutter: `(cutter + 1) % n`, wrapping from the last roommate to 0.
 * @param {number} cutter integer in 0..n-1
 * @param {number} n integer >= 1, the number of roommates
 * @returns {number}
 */
export function nextCutter(cutter, n) {
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError('n must be an integer >= 1');
  }
  if (!Number.isInteger(cutter) || cutter < 0 || cutter >= n) {
    throw new RangeError('cutter must be an integer in 0..n-1');
  }
  return (cutter + 1) % n;
}

/**
 * Fill plates greedily: bites go in order of rating, highest first (ties by
 * lower index), each onto the plate with the lowest running total (ties to
 * the lowest plate index). Returns the plate index of every bite.
 * Does not mutate `ratings`.
 * @param {number[]} ratings one rating per bite
 * @param {number} plateCount integer >= 1
 * @returns {number[]} plate index (0..plateCount-1) per bite
 */
export function autoFillPlates(ratings, plateCount) {
  if (!Array.isArray(ratings)) {
    throw new TypeError('ratings must be an array');
  }
  checkRatings('ratings', ratings, ratings.length);
  if (!Number.isInteger(plateCount) || plateCount < 1) {
    throw new RangeError('plateCount must be an integer >= 1');
  }
  const order = ratings.map((_, i) => i).sort((a, b) => ratings[b] - ratings[a] || a - b);
  const totals = new Array(plateCount).fill(0);
  const result = new Array(ratings.length);
  for (const i of order) {
    let best = 0;
    for (let p = 1; p < plateCount; p++) {
      if (totals[p] < totals[best]) best = p;
    }
    result[i] = best;
    totals[best] += ratings[i];
  }
  return result;
}
