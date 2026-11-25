# Design: fair-division kit

## Module

`/kit/fair.js`, plain ES module, no dependencies. Exports `cutAndChoose`, `roundRobin`, `naiveSplit`.

## Decisions

| Topic | Decision | Reason |
| --- | --- | --- |
| Return shape | `cutAndChoose` returns `{ A, B }`. The other two return arrays of bundles. | Named parties for a two-person cut, indexed parties for n agents. |
| Item identity | Bundles hold the original item values. Internally the code works on indices. | Items may be any value. Distinctness is the caller's duty. |
| `splitByA` | Boolean array parallel to `items`. | Easy for a UI to build and easy to generate in tests. |
| `naiveSplit` grouping | Card dealing, item `i` goes to group `i mod n`. | "Equal-size" is impossible when `items.length % n != 0`. Dealing keeps sizes within one. |
| Rating convention | `ratingsA` and `ratingsB` are dislike scores, higher is worse, like `costsPerAgent`. | One convention across the kit. Chores are the use case. |
| Choice in `cutAndChoose` | B takes the plate with the lower `ratingsB` sum. | B picks the lighter chore load. |
| Ties in `cutAndChoose` | Higher `ratingsA` sum goes to B, then plate 1. | A keeps the plate A dislikes less. Favors the person who cut. Deterministic. |
| Ties in `roundRobin` | Lowest item index. | Deterministic. |
| EF1 direction | Remove a task from the envious agent's own bundle. | Costs: removing from the other bundle increases envy. |

## Why roundRobin is EF1 (sketch)

Take agents `i` and `j`.

- If `i` picks before `j` in each cycle, each of `i`'s picks costs `i` no more than `j`'s pick in the same cycle, because it was still available. `i` has no envy.
- If `j` picks before `i`, then `i`'s pick in cycle `k` costs `i` no more than `j`'s pick in cycle `k+1`. Summing, `i`'s own bundle minus its last pick costs no more than `j`'s bundle. Removing one own task removes the envy.

## Algorithms

- `cutAndChoose`: sum `ratingsB` and `ratingsA` over each plate (plate costs), pick B's plate by R1.3 to R1.5 (lower `ratingsB` cost, then higher `ratingsA` cost, then plate 1), return the plates in original order.
- `roundRobin`: keep a `remaining` index list. Loop `turn = 0..items.length-1`, agent `turn mod n` removes its lowest-cost index (first on ties).
- `naiveSplit`: `groups[i % n].push(items[i])`.

## Packaging note

`package.json` has `"type": "commonjs"`. Vitest transforms ES modules, so the tests run as is. Importing `/kit/fair.js` straight from Node would need `"type": "module"` or a `.mjs` name. Browsers are unaffected. This is left unchanged until requested.

## Testing

Runner: `vitest`. Property library: `fast-check`. Arbitraries use `fc.uniqueArray` for items and small integer ranges (0 to 5) for dislike ratings and costs, so ties are frequent.
