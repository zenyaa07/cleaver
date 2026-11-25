# Requirements: fair-division kit (`/kit/fair.js`)

## Introduction

`/kit/fair.js` is the single home for fairness logic in Cleaver. It is an ES module with three named exports. Apps import it and never compute splits themselves (see `.kiro/steering/cleaver-rules.md`).

## Terms and data shapes

- **items**: array of distinct values (strings or numbers). Items are returned as given, never copied or altered.
- **ratings** (`ratingsA`, `ratingsB`): dislike scores. Array of finite numbers `>= 0`, same length as `items`. `ratings[i]` is how much that person dislikes `items[i]`. Higher is worse, the same convention as `costsPerAgent`.
- **splitByA**: array of booleans, same length as `items`. `true` puts `items[i]` on plate 1, `false` on plate 2. Plates may be empty.
- **costsPerAgent**: array with one row per agent. Each row is an array of finite numbers `>= 0`, same length as `items`. `costsPerAgent[a][i]` is how much agent `a` dislikes task `items[i]`. Lower is better. Agent index order is turn order.
- **bundle**: the array of items given to one party.
- **plate cost**: the sum of a person's ratings (or costs) over the items in a bundle. Lower is better.

## Requirements

### R1. cutAndChoose

**User story:** As a user who splits a set of chores, I want the other person to choose the plate they dislike less, so that neither of us can say the other got a better deal.

1. WHEN `cutAndChoose` is called with valid arguments, THE SYSTEM SHALL return an object `{ A, B }` where `A` and `B` are bundles.
2. THE SYSTEM SHALL form plate 1 from the items whose `splitByA` entry is `true` and plate 2 from the items whose entry is `false`, keeping the original item order within each plate.
3. THE SYSTEM SHALL give B the plate with the lower sum of `ratingsB`, and give A the other plate.
4. WHEN the two plates have equal `ratingsB` sums, THE SYSTEM SHALL give B the plate with the higher sum of `ratingsA`.
5. WHEN the two plates are still tied after R1.4, THE SYSTEM SHALL give B plate 1.
6. THE SYSTEM SHALL assign every item to exactly one of `A` or `B`.
7. THE SYSTEM SHALL ensure that B's plate cost is less than or equal to the plate cost of A's bundle under `ratingsB`.

### R2. roundRobin

**User story:** As a group dividing chores, I want agents to take turns picking the chore they dislike least, so that nobody ends up with a clearly worse load than anyone else.

1. WHEN `roundRobin` is called with valid arguments, THE SYSTEM SHALL return an array of bundles with one bundle per agent, in agent index order.
2. THE SYSTEM SHALL run turns in cycles over agents `0, 1, ..., n-1`, and in each turn the agent SHALL take the remaining task with the lowest cost in that agent's row.
3. WHEN several remaining tasks share the lowest cost for the picking agent, THE SYSTEM SHALL take the one with the lowest index in `items`.
4. THE SYSTEM SHALL continue until no tasks remain.
5. THE SYSTEM SHALL assign every task to exactly one agent.
6. THE SYSTEM SHALL return each bundle in the order its tasks were picked.
7. THE SYSTEM SHALL produce an allocation that is EF1 (envy-free up to one task): for any two agents `i` and `j`, WHEN agent `i` has a higher total cost for its own bundle than for the bundle of agent `j`, THE SYSTEM SHALL ensure that removing one task from agent `i`'s own bundle makes agent `i`'s own total cost less than or equal to its total cost for `j`'s bundle.
8. WHEN the number of agents exceeds the number of tasks, THE SYSTEM SHALL give the extra agents empty bundles.

> Note on R2.7: with costs, removing a task from the *other* agent's bundle lowers that bundle's cost and increases envy, so it cannot remove envy. The removal is therefore taken from the envious agent's own bundle. For goods (higher is better) the removal would come from the other bundle.

### R3. naiveSplit

**User story:** As a developer, I want a preference-blind baseline, so that I can show how much the fair methods improve on it.

1. WHEN `naiveSplit` is called with valid arguments, THE SYSTEM SHALL return an array of `n` bundles.
2. THE SYSTEM SHALL deal `items[i]` to bundle `i mod n`, so items are dealt in order like cards.
3. THE SYSTEM SHALL assign every item to exactly one bundle.
4. THE SYSTEM SHALL produce bundle sizes that differ by at most one. WHEN `items.length` is divisible by `n`, all bundles SHALL have equal size.
5. THE SYSTEM SHALL NOT read any preference data.

### R4. Edge cases

1. WHEN `items` is empty, THE SYSTEM SHALL return empty bundles: `{ A: [], B: [] }` for `cutAndChoose`, `n` empty bundles for `naiveSplit`, and one empty bundle per agent for `roundRobin`.
2. WHEN `items` has one item, THE SYSTEM SHALL assign it to exactly one party and give every other party an empty bundle.
3. WHEN `cutAndChoose` has all-equal ratings, THE SYSTEM SHALL resolve the choice with R1.4 and R1.5, and the result SHALL be deterministic for the same inputs.
4. WHEN `roundRobin` has tied costs, THE SYSTEM SHALL resolve them with R2.3, and the result SHALL be deterministic for the same inputs.
5. WHEN `splitByA` puts all items on one plate, THE SYSTEM SHALL treat the other plate as empty and still satisfy R1. B takes the empty plate (cost 0) unless the full plate also costs B 0, in which case R1.4 and R1.5 decide.

### R5. Input validation and purity

1. IF `items` is not an array, THEN THE SYSTEM SHALL throw a `TypeError`.
2. IF a ratings array, a costs row, or `splitByA` has a length different from `items.length`, THEN THE SYSTEM SHALL throw a `RangeError`.
3. IF any rating or cost is not a finite number `>= 0`, THEN THE SYSTEM SHALL throw a `RangeError`.
4. IF `costsPerAgent` is empty (zero agents), THEN THE SYSTEM SHALL throw a `RangeError`.
5. IF `n` in `naiveSplit` is not an integer `>= 1`, THEN THE SYSTEM SHALL throw a `RangeError`.
6. THE SYSTEM SHALL NOT mutate any argument.
7. THE SYSTEM SHALL NOT import from, or depend on, any app code, framework, or DOM API, so it runs unchanged in browsers and in Node.

### R6. Testing

1. THE SYSTEM SHALL have property-based tests using `fast-check` in `/kit/fair.test.js`.
2. THE tests SHALL cover: every item assigned exactly once for all three functions (R1.6, R2.5, R3.3); B's plate never costs B more than A's plate (R1.7); `roundRobin` is EF1 (R2.7).
3. THE tests SHALL generate small rating and cost ranges so that ties occur often.
4. THE tests SHALL include example-based cases for empty items, one item, and ties (R4).

### K1. describeCut

**User story:** As an app developer, I want the rating totals of each plate and the plate B takes, so that an app can show a cut without computing any split itself.

1. WHEN `describeCut(items, ratingsA, ratingsB, splitByA)` is called with valid arguments, THE SYSTEM SHALL return `{ totalsA: [p1, p2], totalsB: [p1, p2], bPlate }`, where `p1` is the sum of the ratings over the items whose `splitByA` entry is `true` (plate 1) and `p2` is the sum over the items whose entry is `false` (plate 2).
2. THE SYSTEM SHALL set `bPlate` to `1` or `2`, the number of the plate that `cutAndChoose` gives B for the same arguments, including the tie rules of R1.4 and R1.5.
3. THE SYSTEM SHALL validate its arguments as `cutAndChoose` does (R5.1 to R5.3) and SHALL NOT mutate any argument (R5.6).
4. WHEN `items` is empty, THE SYSTEM SHALL return `totalsA: [0, 0]`, `totalsB: [0, 0]` and `bPlate: 1`.
5. THE tests SHALL cover: totals equal the plate sums; each totals pair adds up to the overall rating sum; B's bundle from `cutAndChoose` equals the plate numbered `bPlate`; empty items; no mutation; validation errors match `cutAndChoose`.

### K2. evaluateAllocation

**User story:** As an app developer, I want each person's load and envy check for a finished split, so that an app can report the result without computing any fairness itself.

1. WHEN `evaluateAllocation(items, ratingsA, ratingsB, { A, B })` is called with valid arguments, THE SYSTEM SHALL return `{ loadA, loadB, envyFreeA, envyFreeB, envyFree }`, where `loadA` is the sum of `ratingsA` over bundle `A` and `loadB` is the sum of `ratingsB` over bundle `B`. Each item is matched to its rating by its index in `items`.
2. THE SYSTEM SHALL set `envyFreeA` to `true` WHEN `loadA` is less than or equal to the sum of `ratingsA` over bundle `B`, and SHALL set `envyFreeB` to `true` WHEN `loadB` is less than or equal to the sum of `ratingsB` over bundle `A`.
3. THE SYSTEM SHALL set `envyFree` to `envyFreeA && envyFreeB`.
4. WHEN the allocation is the `cutAndChoose` result for a cut, THE SYSTEM SHALL return `envyFreeB` as `true` (follows from R1.7). For other allocations `envyFreeB` MAY be `false`.
5. IF a bundle holds an item that is not in `items`, THEN THE SYSTEM SHALL throw a `RangeError`.
6. THE SYSTEM SHALL validate `items` and the ratings as `cutAndChoose` does (R5.1 to R5.3), SHALL throw a `TypeError` WHEN the allocation is not an object with array fields `A` and `B`, and SHALL NOT mutate any argument (R5.6).
7. WHEN `items` is empty and both bundles are empty, THE SYSTEM SHALL return both loads as `0` and all three envy flags as `true`.
8. THE tests SHALL cover: loads and envy flags match their definitions; `envyFreeB` is always `true` after `cutAndChoose`; an example where `envyFreeB` is `false`; empty items; an unknown item; validation errors; no mutation.

### K3. chooseFor

**User story:** As an app developer, I want the allocation for the plate B actually takes, so that an app can let B pick either plate without building the bundles itself.

1. WHEN `chooseFor(items, splitByA, bPlate)` is called with valid arguments, THE SYSTEM SHALL return `{ A, B }`, forming plate 1 from the items whose `splitByA` entry is `true` and plate 2 from the items whose entry is `false`, keeping the original item order within each plate.
2. THE SYSTEM SHALL give B the plate numbered `bPlate` (`1` or `2`) and give A the other plate, whatever the ratings.
3. THE SYSTEM SHALL assign every item to exactly one of `A` or `B`.
4. WHEN `bPlate` equals the `bPlate` from `describeCut` for the same cut, THE SYSTEM SHALL return the same `{ A, B }` as `cutAndChoose`.
5. IF `items` or `splitByA` is not an array, THEN THE SYSTEM SHALL throw a `TypeError`. IF `splitByA` has a length different from `items.length`, or `bPlate` is not `1` or `2`, THEN THE SYSTEM SHALL throw a `RangeError`.
6. THE SYSTEM SHALL NOT mutate any argument (R5.6), and SHALL return `{ A: [], B: [] }` WHEN `items` is empty.
7. THE tests SHALL cover, for both values of `bPlate`: every item assigned exactly once; B's bundle equals the plate numbered `bPlate`; order kept; agreement with `cutAndChoose` (K3.4); no mutation; empty items; validation errors.
