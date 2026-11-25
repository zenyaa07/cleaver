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
