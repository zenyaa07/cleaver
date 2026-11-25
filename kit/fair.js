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

  return bTakesPlate1 ? { A: plate2, B: plate1 } : { A: plate1, B: plate2 };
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
