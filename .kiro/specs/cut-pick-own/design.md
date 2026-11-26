# Design: Cut, Pick, Own

Implements `requirements.md` in this folder. Changes `kit/fair.js`, `kit/fair.test.js` and `apps/chores/`. Plain ES modules, no dependencies.

## 1. Kit helpers (`kit/fair.js`)

Roommates and plates are 0-based indexes in the kit (A = 0). The app shows letters and "Plate 1" to "Plate N" by adding 1 or mapping to a letter. All four are pure, do not mutate arguments, and reuse the existing `checkRatings` for rating arrays.

Error rule, same as the existing functions: a value of the wrong container type throws `TypeError`; a scalar or element that is out of range, not an integer, or not finite throws `RangeError`.

```js
plateTotals(ratings, plateOf, n)      // -> number[] (length n)
pickOrder(n, cutter)                  // -> number[] (length n)
cutterEnvies(totals, cutterPlate)     // -> boolean
nextCutter(cutter, n)                 // -> number
```

| Function | Behavior | Checks and errors |
| --- | --- | --- |
| `plateTotals(ratings, plateOf, n)` | `result[p]` is the sum of `ratings[i]` over every `i` with `plateOf[i] === p`. A `plateOf[i]` of `null` means "still in the tray" and counts nowhere. Plates with no bites total 0. | `ratings` or `plateOf` not an array: `TypeError`. `ratings` not finite numbers >= 0 or length differs from `plateOf`: `RangeError` (via `checkRatings('ratings', ratings, plateOf.length)`). `n` not an integer >= 1: `RangeError`. A `plateOf` entry that is neither `null` nor an integer in `0..n-1`: `RangeError`. |
| `pickOrder(n, cutter)` | `[cutter+1, cutter+2, ..., cutter-1, cutter]`, all mod `n`. The cutter is last. For `n = 1` it returns `[0]`. | `n` not an integer >= 1: `RangeError`. `cutter` not an integer in `0..n-1`: `RangeError`. |
| `cutterEnvies(totals, cutterPlate)` | `cutterPlate` is the index of the plate the cutter holds, not the cutter's roommate index. `true` exactly when some `j !== cutterPlate` has `totals[j] < totals[cutterPlate]`. Equal totals return `false`. | `totals` not an array: `TypeError`. `totals` empty or not finite numbers >= 0: `RangeError`. `cutterPlate` not an integer in `0..totals.length-1`: `RangeError`. |
| `nextCutter(cutter, n)` | `(cutter + 1) % n`. | `n` not an integer >= 1: `RangeError`. `cutter` not an integer in `0..n-1`: `RangeError`. |

The app passes unrated bites as `0` in `ratings` only while they are in the tray (`plateOf` is `null`), because the Cut button needs every bite rated and placed anyway.

Tests in `kit/fair.test.js`: unit tests for each error above, plus the fast-check properties listed in R7.4. One `cutterEnvies` unit test uses cutter = roommate 0 holding plate 2 with `totals = [5, 4, 1]`: `cutterEnvies(totals, 2)` is `false`, while the roommate index `0` would wrongly give `true`. The test proves the function reads the plate. The R7.4 envy property reads: envy is never reported when `totals[cutterPlate]` is a minimum of `totals`, and is reported exactly when some other plate's total is strictly lower, for any `cutterPlate`.

The existing four cut-and-choose exports are untouched.

## 2. Prepared bite names

Used by Chop (R2.7). The first name is the first bite, the second name is the second bite. A chore not in this table falls back to `"<Chore> 1"` and `"<Chore> 2"`.

| Chore | Bite 1 | Bite 2 |
| --- | --- | --- |
| Dishes | Dishes: Sink | Dishes: Counters |
| Trash | Trash: Bags | Trash: Recycling and curb |
| Bathroom | Bathroom: Sink | Bathroom: Toilet |
| Vacuum | Vacuum: Rugs | Vacuum: Hallway and entry |
| Laundry | Laundry: Towels | Laundry: Mats and cloths |
| Cooking | Cooking: Prep | Cooking: Dinner |
| Groceries | Groceries: List | Groceries: Market run |
| Mopping | Mopping: Kitchen | Mopping: Bath and floors |

An unchopped chore keeps its chore name ("Dishes"). Skull accessible names read "Rate Bathroom: Sink 3 of 5".

## 3. App state and step flow

```js
state = {
  step: 'home' | 'cut' | 'pick' | 'own',
  n: 2 | 3 | 4,                 // roommates; null until chosen
  cutter: 0,                    // roommate index, rotates via nextCutter
  chopped: boolean[8],          // one flag per chore
  bites: [{ id, chore, name, rating: null | 1..5, plate: null | 0..n-1 }],
  selectedId: null | string,    // tap-selected bite
  order: number[],              // pickOrder(n, cutter), set when Cut is confirmed
  turn: 0,                      // index into order; the cutter's turn is never tapped
  owner: (number | null)[],     // owner[plate] = roommate index, length n
  agreed: boolean[],            // length n
  busy: false,                  // true during the cut animation
}
```

`bites` is rebuilt from `CHORES` and `chopped` on every Chop or Undo. Bite ids are the chore name, or `"<Chore>.1"` and `"<Chore>.2"` after a chop. Rebuilding drops the chopped chore's rating and plate (R2.5, R2.9). Other bites keep their rating and plate.

Totals are never stored. The app calls `plateTotals(ratings, plateOf, n)` on each render of Cut and Own. The Pick step does not call it, so nothing about totals can leak there.

| Step | What happens | Kit calls | Leaves when |
| --- | --- | --- | --- |
| Who's home | Choose 2, 3 or 4, then Confirm. Sets `n`, `cutter = 0`. | none | Confirm: go to Cut |
| Cut | Rate with skull rows, Chop or Undo, place bites on plates (section 4). Live count and total per plate. Cut button is enabled when every bite is rated and placed and no plate is empty. | `plateTotals` | Cut button: set `order = pickOrder(n, cutter)`, play cut animation, go to Pick |
| Pick | Shows N plates with bites and counts only. The picker `order[turn]` taps an untaken plate and sets `owner[plate]`. After `n - 1` taps the last plate goes to the cutter and the app goes to Own. | none after `pickOrder` | Last pick: go to Own |
| Own | Each roommate's plate under "You picked this" and an "I agree" button. The cutter's plate shows "Plate N: X skulls" for every plate (cutter only). The app finds `cutterPlate` as the plate `p` where `owner[p] === cutter`, then calls `cutterEnvies(plateTotals(...), cutterPlate)`. The ghost shows on the cutter's plate when it returns `true`. "Next week" always enabled. | `plateTotals`, `cutterEnvies` | Next week: `cutter = nextCutter(cutter, n)`, clear `chopped`, `bites`, `selectedId`, `order`, `turn`, `owner`, `agreed`, go to Cut |

The step pill reads "Step X of 4 · Roommate L is the cutter". Focus moves to the new step's `h1` on every step change. Reload returns to Who's home.

## 4. Tap-to-place with keyboard

Every bite is a `<button aria-pressed>`. Every target (each plate and the tray) holds one `<button class="place-btn">` labelled "Place on Plate 2" or "Return to tray". These buttons exist for pointers and keyboard alike, so there is one code path.

1. Enter, Space or a tap on a bite sets `selectedId` to it. Activating the selected bite again clears the selection. The selected bite shows a brass outline and `aria-pressed="true"`. A selected bite also shows a "Selected" text tag, so the state does not rely on color.
2. While a bite is selected, the place buttons are enabled. Other bites stay focusable. Selecting a different bite moves the selection.
3. Activating a place button moves the bite to that target, clears `selectedId`, announces "Bathroom: Sink moved to Plate 2" in the `aria-live="polite"` `#cut-status`, and puts focus on the moved bite in its new spot.
4. Escape clears the selection and keeps focus where it is.
5. An unrated bite cannot be selected. It uses `aria-disabled="true"` (so it stays focusable and readable) with the description "Rate this bite first". Activating it announces that same text.
6. A placed bite can be selected again and moved to another plate or the tray. A bite already on a target has that target's place button disabled.
7. Tab order follows the page: tray, tray place button, then each plate's bites and place button. Pointer drag stays as in the existing code (pointer events, released outside a target returns the bite).

## 5. Existing parts of `apps/chores`

| Part | Fate |
| --- | --- |
| `CHORES`, `items`, `$`, `plural`, `showStep` focus-to-h1 behavior, mascot slot move | Reused. `showStep` takes a step name instead of a number 1 to 4. |
| `motion.js` (`playCutSequence`, `resetCutSequence`, `sleep`, cut sound) | Reused unchanged. It acts on a plates container, so it works with N plates. |
| Tokens, mascot SVG, coach strip markup, envy ghost template, check template, reduced-motion CSS | Reused. |
| Skull row, tickets rendering, Pointer Events drag, tap-select, `placeTicket`, FLIP, count-up | Changed: rate and place happen on one Cut screen, bites replace tickets, two plates become N, plates are built from `n`. |
| `coach.js` | Changed: `computeCoachText` rewritten for the cutter's own totals only. `getCoachText` seam kept, with its em dash check. Unchanged rule: computed text renders first. |
| `index.html` | Changed: step sections become Who's home, Cut, Pick, Own. Plate markup is generated by JS for N plates. Pick and Own cards are generated per roommate. |
| `styles.css` | Changed: add a plate grid for 2 to 4 plates (one column under 768px), chop and skull-row styles, selected-bite tag. Existing classes stay. |
| `state` fields `rater`, `ratingsA`, `ratingsB`, `placement`, `chosenPlate`, `cut`, `allocation`; "Rate A" and "Rate B" steps; Choose step; "Take Plate" buttons | Removed. |
| `describeCut`, `chooseFor`, `evaluateAllocation` imports in the app; `describeFullCut`; `renderEnvyGhost` and `renderResult` logic for A and B; "Nobody would swap" copy and `split-again` | Removed from the app. The kit exports stay. `renderEnvyGhost` is rewritten to show one ghost on the cutter's plate with the label "Envy ghost: Roommate A would swap". |
| `coachFigure` and the "B's view" element in the strip | Removed. |
| `mockups/rate.html`, `choose.html`, `result.html` | Left as reference. Not wired in. |
