# Design: Cut, Pick, Own

Implements `requirements.md` in this folder (R1 to R14). Section 6 covers the editable chore list (R10). Sections 7 to 9 cover auto-fill (R11, R12), pick focus and the narrow dock (R13). Changes `kit/fair.js`, `kit/fair.test.js` and `apps/chores/`. Plain ES modules, no dependencies.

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

Used by Chop (R2.7). The table stores bite labels (R10.17). The first label is the first bite, the second label is the second bite. A chore not in this table is a custom chore and gets the labels `"<Chore> 1"` and `"<Chore> 2"`. The displayed name of a prepared bite is built as `"<chore>: <label>"` from the two fields (section 6.2).

| Chore | Label 1 | Label 2 |
| --- | --- | --- |
| Dishes | Sink | Counters |
| Trash | Bags | Recycling and curb |
| Bathroom | Sink | Toilet |
| Vacuum | Rugs | Hallway and entry |
| Laundry | Towels | Mats and cloths |
| Cooking | Prep | Dinner |
| Groceries | List | Market run |
| Mopping | Kitchen | Bath and floors |

An unchopped chore keeps its chore name ("Dishes"). Skull accessible names read "Rate Bathroom: Sink 3 of 5".

## 3. App state and step flow

```js
state = {
  step: 'home' | 'cut' | 'pick' | 'own',
  n: 2 | 3 | 4,                 // roommates; null until chosen
  cutter: 0,                    // roommate index, rotates via nextCutter
  chores: string[],             // the chore list, 3 to 12 names (section 6); starts as the 8 samples
  chopped: boolean[],           // one flag per chore, same length as chores
  bites: [{ id, chore, label, prepared, rating: null | 1..5, plate: null | 0..n-1 }],
  selectedId: null | string,    // tap-selected bite
  order: number[],              // pickOrder(n, cutter), set when Cut is confirmed
  turn: 0,                      // index into order; the cutter's turn is never tapped
  owner: (number | null)[],     // owner[plate] = roommate index, length n
  agreed: boolean[],            // length n
  busy: false,                  // true during the cut animation
}
```

`bites` is rebuilt from `chores` and `chopped` on every Chop or Undo. Bite ids are the chore name, or `"<Chore>.1"` and `"<Chore>.2"` after a chop. Rebuilding drops the chopped chore's rating and plate (R2.5, R2.9). Other bites keep their rating, plate, label and `prepared` flag, so a rename survives another chore's Chop or Undo (section 6.2). A bite has no stored `name`. Its displayed name is `biteText(bite)` (section 6.2).

Totals are never stored. The app calls `plateTotals(ratings, plateOf, n)` on each render of Cut and Own. The Pick step does not call it, so nothing about totals can leak there.

| Step | What happens | Kit calls | Leaves when |
| --- | --- | --- | --- |
| Who's home | Choose 2, 3 or 4, edit the chore list (section 6), then Confirm. Sets `n`, `cutter = 0`. | none | Confirm: go to Cut |
| Cut | Rate with skull rows, Chop or Undo, place bites on plates (section 4). Live count and total per plate. Cut button is enabled when every bite is rated and placed and no plate is empty. | `plateTotals` | Cut button: set `order = pickOrder(n, cutter)`, play cut animation, go to Pick |
| Pick | Shows N plates with bites and counts only. The picker `order[turn]` taps an untaken plate and sets `owner[plate]`. After `n - 1` taps the last plate goes to the cutter and the app goes to Own. | none after `pickOrder` | Last pick: go to Own |
| Own | Each roommate's plate under "You picked this" and an "I agree" button. The cutter's plate shows "Plate N: X skulls" for every plate (cutter only). The app finds `cutterPlate` as the plate `p` where `owner[p] === cutter`, then calls `cutterEnvies(plateTotals(...), cutterPlate)`. The ghost shows on the cutter's plate when it returns `true`. "Next week" always enabled. | `plateTotals`, `cutterEnvies` | Next week: `cutter = nextCutter(cutter, n)`, keep `chores`, reset `chopped` to all `false` for the same list, clear `bites`, `selectedId`, `order`, `turn`, `owner`, `agreed`, go to Cut |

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

## 6. Editable chore list (R10)
No change to `kit/`. Nothing here is fairness logic: it validates and stores names. The kit calls in section 1 only ever see ratings and plates, so any list length from 3 to 12 (up to 24 bites) works as before.
### 6.1 New module `apps/chores/chorelist.js`
Pure functions with no DOM, so tests import them directly. They do not mutate their arguments and return new arrays.
```js
export const SAMPLE_CHORES = ['Dishes', 'Trash', 'Bathroom', 'Vacuum', 'Laundry', 'Cooking', 'Groceries', 'Mopping'];
export const MIN_CHORES = 3, MAX_CHORES = 12, MAX_NAME = 24;
export const REASONS = {
  empty: 'Enter a name', long: 'Use 24 characters or fewer', duplicate: 'That name is already in the list',
  full: 'Limit reached: 12 chores', min: 'Keep at least 3 chores',
};
checkName(raw, taken)                 // -> { ok: true, name } | { ok: false, reason }
addChore(chores, raw)                 // -> { ok, chores, name?, reason? }
removeChore(chores, index)            // -> { ok, chores, removed?, reason? }
renameChore(chores, index, raw)       // -> { ok, chores, name?, reason? }
```
- `checkName(raw, taken)` trims `raw`, then fails with `empty` (length 0), `long` (more than 24 code points, counted with `Array.from`) or `duplicate`, in that order. `taken` is a list of other names and ids. Comparison is `trim()` then `toLowerCase()` on both sides.
- `addChore` fails with `full` when the list already has 12 chores, before it checks the name. `removeChore` fails with `min` when the list has 3. A bad index returns `{ ok: false }` with no reason and no change.
- For chores, `taken` is every other chore name plus the reserved ids of the other chores, `"<Other>.1"` and `"<Other>.2"` (R10.8). The new name's own ids, `"<Name>.1"` and `"<Name>.2"`, must also not equal any other chore name. Both directions are checked, so no two entries can share an id.
- `renameChore` with the current name is a successful no-op. A case-only change ("dishes" to "Dishes") is allowed, because the chore being renamed is not in `taken`.
- Names are plain text. `chorelist.js` never splits or parses a name for a colon or any other separator (R10.17). "Fridge: deep clean" is a valid name.
### 6.2 Bite fields and display (`bites.js`)
Each bite stores its parent chore and its own label as separate fields, plus a flag for how to show them.
| Field | Meaning |
| --- | --- |
| `id` | Unchanged: the chore name, or `"<Chore>.1"` and `"<Chore>.2"` |
| `chore` | The parent chore name, exactly as in the list |
| `label` | The bite's own text. Unchopped: the chore name. Prepared bite: `"Sink"`. Custom bite: `"Fridge: deep clean 1"` |
| `prepared` | `true` for a bite from the prepared table, and it stays `true` after a rename. It only decides whether the one-line text adds the chore prefix. Otherwise `false` |
```js
biteText(bite)  // bite.prepared ? `${bite.chore}: ${bite.label}` : bite.label
```
`biteText` is the only place that joins the fields. The colon is a literal in that one template and is never read back out of a name. It is for one-line places only (R10.19): plates, chips, Pick and Own lists, skull and button accessible names, status announcements and the coach `names`. Every place that showed `bite.name` there calls `biteText(bite)` instead, and the `name` field is removed from bites.
The Cut row does not use `biteText`. It reads the fields directly (R10.18): a small `.row-chore` line with `bite.chore` (no trailing separator) above the main `.row-name` line with `bite.label`. The two lines show only for the bites of a chopped chore, which `makeRow` already knows from `state.chopped`. An unchopped chore shows `.row-name` only. The label is never truncated: `.row-name` drops the existing `white-space: nowrap`, `overflow: hidden` and `text-overflow: ellipsis` and wraps instead, and the row grows (`min-height` stays a minimum, as set by the layout pass).
- `biteLabels(chore)` returns `[{ label, prepared }, { label, prepared }]`. For the 8 sample chores it uses the table in section 2 with `prepared: true`. For anything else it returns `"<Chore> 1"` and `"<Chore> 2"` with `prepared: false`. The table is looked up by exact name with `hasOwnProperty`, as today, so a custom chore named "constructor" is safe.
- `biteNames(chore)` stays exported and returns the two `biteText` strings of the default bites, so its existing example tests still pass.
- A sample chore that the user renames is a custom chore (R10.7), because the lookup is by name. Renaming it back to "Dishes" makes it a sample chore again. That needs no extra state.
- `buildBites(chores, chopped, previous)` keeps its signature. For a bite id found in `previous` it keeps `rating`, `plate`, `label` and `prepared`. A new id (a chore just chopped or unchopped) gets default labels from `biteLabels`. An unchopped bite has `label = chore` and `prepared = false`.
### 6.3 Renaming a bite
`renameBite(bites, id, raw)` in `bites.js` returns `{ ok, bites, reason? }`. The user edits the bite's `label`, so the length rule (1 to 24 after trim) applies to the typed label. The duplicate check builds the candidate bite (same `chore` and `prepared`, new `label`) and compares its `biteText` with the `biteText` of every other bite, plus the ids of every bite except this one. It fails with the same three reasons. On success it sets `label` to the trimmed text, keeps `prepared`, `rating`, `plate` and `id`, and returns new bite objects.
If the trimmed text equals the current `label` exactly, it is a no-op. So opening the field on a custom default such as "Mr Fantastic Cleaner Deluxe 1" (over 24 characters) and leaving it does not trigger `long`. An unchanged default is exempt from the length rule (R10.9). All prepared labels are 18 characters or fewer.
Only the two bites of a chopped chore can be renamed. Chore names are edited on Who's home, not on the Cut step.
### 6.4 State and flow
- `state.chores` replaces the module-level `CHORES` constant as the source of truth. `CHORES` stays only as the default data, and `initialState()` copies `SAMPLE_CHORES` into `state.chores`. The `note` strings are not used for custom chores.
- `state.chopped` always has the same length as `state.chores`. Add pushes `false`, remove splices the same index, rename leaves it alone. These edits happen on Who's home, where nothing is chopped yet.
- `rebuildBites()` calls `buildBites(state.chores, state.chopped, state.bites)`. Code that read `CHORES[i].name`, or searched `CHORES` by name, now reads `state.chores[i]` or `state.chores.indexOf(bite.chore)`. Names are unique ignoring case, so `indexOf` is unambiguous.
- `resetState()` copies `SAMPLE_CHORES` again, so Restart and reload give the 8 samples (R1.6, R10.11).
- Next week keeps `state.chores`, sets `chopped` to `Array(state.chores.length).fill(false)` and clears `bites`, so bite renames are dropped (R6.3, R10.11).
- The limits guarantee 3 to 12 chores, so Confirm needs no extra rule.
### 6.5 Who's home markup and behavior
```html
<section class="chore-editor" aria-labelledby="chore-editor-title">
  <h2 id="chore-editor-title">Chores</h2>
  <form id="chore-add-form" novalidate>
    <label for="chore-add-input">New chore</label>
    <input id="chore-add-input" type="text" autocomplete="off" aria-describedby="chore-add-note chore-add-error">
    <button type="submit" id="chore-add-btn" aria-describedby="chore-add-note">Add</button>
  </form>
  <p id="chore-add-note"></p>      <!-- "Limit reached: 12 chores" while full, else empty -->
  <p id="chore-add-error"></p>     <!-- the add input's reason -->
  <ul id="chore-list">
    <li>
      <input class="chore-name" aria-label="Chore name: Dishes" value="Dishes">
      <p class="chore-error"></p>
      <button type="button" class="chore-remove" aria-label="Remove Dishes">x</button>
    </li>
  </ul>
  <p id="chore-remove-note"></p>   <!-- "Keep at least 3 chores" while at 3, else empty -->
  <p id="chore-status" aria-live="polite" class="sr-only"></p>
</section>
```
- **Add.** Enter in the input submits the form, as does the button. A valid name adds the chore, clears the input, keeps focus on the input and announces "Added <name>. <n> chores." An invalid name sets `aria-invalid="true"` on the input, writes the reason into `#chore-add-error` and `#chore-status`, and keeps the text. Typing clears the error.
- **Rename.** Each row is an `<input>`. `change` (Enter or blur) calls `renameChore`. Success announces "Renamed <old> to <new>." Failure sets `aria-invalid`, shows the reason in that row's `.chore-error` (linked with `aria-describedby`), announces it and keeps the typed text. Escape restores the stored name and clears the error. A failure does not re-render the list, so focus and typed text stay.
- **Remove.** Calls `removeChore`, announces "Removed <name>. <n> chores." and moves focus to the next row's name field, or the previous one when the last row was removed. Focus never falls to `body`.
- **Disabled state.** At 12 chores "Add" gets `aria-disabled="true"`, a disabled look (not the `disabled` attribute, so it stays focusable) and `aria-describedby="chore-add-note"`. At 3 chores every remove button gets `aria-disabled="true"` and `aria-describedby="chore-remove-note"`. Activating an `aria-disabled` control does nothing except announce its reason through `#chore-status`. Enter in the add input at 12 chores does the same. The reason is visible text, so the state never depends on color alone (R9.8).
- Add and remove re-render the list from `state.chores`. The roster line, Confirm and the Home coach text are untouched.
- Tab order: add input, Add, then each row's name field and remove button.
- Buttons use `--size-touch` (44px). Focus rings reuse the brass ring. Styles use existing space and font tokens, with a new token only where a size is missing. No em dash in any text.
### 6.6 Cut step: bite rename and layout
- A chopped chore's two rows get a "Rename" button (44px) next to "Undo". It swaps the main label line for an `<input>` holding `bite.label` (the parent line stays). Enter or blur calls `renameBite`, Escape cancels. On failure the input stays open with `aria-invalid`, the reason in an `aria-describedby` message and the text kept. On success it announces "Renamed <old> to <new>." in `#cut-status`, re-renders rows and plates, and returns focus to that row's Rename button.
- Skull accessible names, button labels and chips use `biteText(bite)`, so after a rename the skull reads, for example, "Rate Bathroom: Basin 3 of 5" from the stored fields.
- The tray already sets `--rows` to `Math.ceil(state.bites.length / 2)` and has no `max-height`. 12 chores give 6 rows, or 12 rows when every chore is chopped (24 bites). The page grows instead of scrolling inside the tray.
- Plates, chips, Pick and Own lists show `biteText(bite)`. Long text wraps rather than truncating.
### 6.7 Tests
Property tests use `fast-check` (project rule) in `apps/chores/chorelist.test.js` and `apps/chores/bites.test.js`. Example tests cover the exact reasons and the colon case. Existing assertions on `name` in `bites.test.js` change to `label`, `prepared` and `biteText`.
| Area | Tests |
| --- | --- |
| Limits | Add at 12 fails with `full` and returns the same list. Remove at 3 fails with `min`. Property: for any sequence of add and remove calls starting from 3 to 12 chores, the length stays between 3 and 12. |
| Names | Empty and whitespace-only fail with `empty`. 25 characters fails with `long`, 24 passes, 24 characters padded with spaces passes after trim. A duplicate fails ignoring case ("dishes" against "Dishes"). Property: an accepted name is trimmed, 1 to 24 long, and different ignoring case from every other name. A rejected call returns the list unchanged. |
| Reserved ids | "Dishes.1" is rejected when "Dishes" is in the list. "Dishes" is rejected when "Dishes.1" is in the list. |
| Rename chore | Success changes only that index. The same name is a no-op. A case-only change is allowed. A duplicate of another chore fails. Order and `chopped` are unaffected. |
| Rename bite | Keeps rating, plate, id and `prepared`. Renaming "Sink" to "Basin" gives `biteText` "Bathroom: Basin". A duplicate of another bite's `biteText` fails (for example "Toilet" in Bathroom when another bite already reads "Bathroom: Toilet"). An unchanged label over 24 characters is a no-op. The rename survives a Chop of a different chore and is dropped by Undo of its own chore. |
| Row lines (R10.18) | A row view helper (pure, no DOM) returns `{ parent, main }` from the fields for a chopped bite: `parent` is `chore` (no separator), `main` is `label`, for sample and custom bites alike. For an unchopped chore it returns `main` only. A 24-character label is returned whole, never shortened. |
| Chop a custom chore | `biteLabels('Windows')` gives "Windows 1" and "Windows 2" with `prepared: false`. `buildBites` gives ids "Windows.1" and "Windows.2" with `chore: 'Windows'`. A sample chore keeps its prepared labels with `prepared: true` and `biteText` "Bathroom: Sink". |
| Colon (R10.17) | A custom chore "Fridge: deep clean" is accepted. Its chopped bites have `chore: 'Fridge: deep clean'`, labels "Fridge: deep clean 1" and "Fridge: deep clean 2", `prepared: false`, and `biteText` equal to the label. The row helper gives `parent` "Fridge: deep clean" and `main` "Fridge: deep clean 1". A name with several colons ("A: B: C") stays intact through add, chop and rename. |
| Next week | With `state.chores` edited (one added, one removed, one renamed) and some bites chopped and renamed: after Next week `state.chores` equals the edited list in order, `chopped` is all `false` with the same length, `bites` has no renamed labels and `cutter` advanced. `resetState` gives the 8 samples. |
| Layout | For 3 chores, 12 chores and 12 chores all chopped (24 bites), `--rows` is `ceil(bites / 2)`. The `.cut-list` rule in `styles.css` has no `max-height` or `overflow-y`. The kit tests are unchanged and pass. |

## 7. Auto-fill plates (R11, R12)
### 7.1 Kit (`kit/fair.js`)
```js
autoFillPlates(ratings, plateCount)   // -> number[] (length ratings.length), plate index per bite
```
- Validates with `checkRatings('ratings', ratings, ratings.length)` (TypeError for a non-array, RangeError for non-finite or negative values) and `plateCount` an integer >= 1 (RangeError). Empty `ratings` returns `[]`.
- Order: indices `0..n-1` sorted by `ratings[i]` descending, ties by `i` ascending (explicit tie-break, so it does not rely on engine sort stability).
- Loop: keep `totals = Array(plateCount).fill(0)`. For each index in that order, pick the plate with the smallest `totals[p]`, lowest `p` on ties, set `result[i] = p`, add the rating.
- Why the spread bound holds: each bite goes on a minimum plate. By induction, max minus min never exceeds the largest rating placed so far. Equal ratings on 2 plates alternate 0, 1, 0, 1, so an even count gives equal totals.
- No existing export changes. The import line in `fair.test.js` gains `autoFillPlates`.
### 7.2 Tests (`kit/fair.test.js`)
Unit: `[5,4,3,3,2,1]` with 2 plates gives a fixed expected array; ties by index (`[3,3,3]`, 2 plates gives `[0,1,0]`); empty input; fewer bites than plates leaves a plate empty (`[2,1]`, 4 plates gives `[0,1]`); `TypeError` and `RangeError` cases; input not mutated.
Properties (arbitrary ratings 0 to 5, up to 24 bites, 1 to 4 plates): same length and every index an integer in range; calling twice gives equal arrays; `max(totals) - min(totals) <= max(ratings)` using `plateTotals`, for 2 or more plates and non-empty input; for 2 plates, `k` bites all equal to `v` with `k` even gives equal totals.
### 7.3 App (`apps/chores/app.js`, `index.html`, `styles.css`)
- Markup: `<button type="button" class="btn btn-secondary" id="autofill-btn" aria-describedby="autofill-caption">Auto-fill plates</button>` in the Cut dock next to `#cut-btn`, with a short caption element for the reason. Uses the existing secondary button style if one exists, else a new `.btn-secondary` that reuses tokens. Height and width at least `--size-touch`. On narrow screens it is full width like `.cut-action`.
- State: no new state. Enabled when `state.bites.length > 0` and every `bite.rating !== null`. Disabled uses `aria-disabled="true"` and the caption "Rate every bite first". The enabled check re-runs wherever the Cut button state is refreshed, so it follows every rating, chop and undo.
- Action: `autoFillPlates(ratings, plateCount())` over `state.bites` in list order, assign `bite.plate`, clear `selectedId`, re-render rows and plates, then call `plateTotals` and write "Plates filled. Plate totals 7, 7, 6, 6." (totals joined with ", ") to `#cut-status`. Focus stays on the Auto-fill button.
- Coach: a new computed line in `coach.js` for the "just auto-filled" case: "Plates filled. You can still move any bite to adjust." When bites are fewer than plates: "Every plate needs a bite. Chop a chore, then fill again." The text has no em dash and is computed locally (R8). It is shown once after the action and then the normal Cut coach text resumes on the next change.
- Motion: reuse the existing FLIP placement animation if it is used for placement, and skip it under `prefersReducedMotion()`. No new keyframes.
- Tests (`apps/chores/`, node, no DOM): the coach helper returns the two texts and neither has an em dash; the announcement string builder returns "Plates filled. Plate totals 7, 7, 6, 6." for totals `[7,7,6,6]`; the enabled check is false with any unrated bite. The helper functions live in `bites.js` or `coach.js` so they can be imported.

## 8. Pick focus (R13.1 to R13.3)
Today `takePlateFor` ends with `$('pick-body').querySelector('.take-btn')?.focus(...)`. It runs before the flight animation ends and the re-render may leave focus on a removed node. Change:
- After `renderPick()`, find the next untaken plate by plate order and focus its `.take-btn` (`[data-plate]` of the button, or its card). The "first untaken" in the DOM is the same thing, so the selector stays but is done after the re-render and guarded with a fallback to the `#pick-body` heading, so focus never falls to `body`.
- When the final plate is delivered (`deliverLast`), `showStep('own')` is called with a flag that skips the `h1` focus, then focus goes to the first enabled "I agree" button (`#own-body .agree-btn:not([aria-disabled="true"])`). If none exists, it falls back to the `h1`. `showStep` gains an optional `focusTarget` argument, default is the `h1`, so all other step changes are unchanged.
- Extract the choice into a pure helper `nextPickFocus(owner)` returning the next untaken plate index or `null`, for a node test: with `owner = [1, null, null]` it returns 1; with all taken it returns `null`.

## 9. Narrow dock (R13.4, R13.5)
In `styles.css` add at the end of the dock rules:
```css
@media (max-width: 479.98px) {
  .dock { flex-direction: column; align-items: stretch; }
  .mascot-slot--dock { align-self: center; }
  .dock .coach { width: 100%; flex: none; }
}
```
The speech-tail `.dock .coach::before` is already hidden under 768px. The existing `flex-wrap` rule at 768px stays. A node test in `layout.test.js` reads `styles.css` and asserts the 480px block exists with `flex-direction: column` for `.dock`.

## 10. Bug: trailing separator on the parent label (R10.18)
`biteRowLines` returns `parent: bite.chore` for a chopped bite. The "·" is removed from the string and the row shows "Dishes". `bites.test.js` assertions that expect "Bathroom ·" and "Fridge: deep clean ·" change to "Bathroom" and "Fridge: deep clean". R10.18 in `requirements.md` is amended to match.

## 11. Separation of concerns (R14)
### 11.1 Dependency direction
`app.js` imports `events.js` and `render.js`. `events.js` imports `state.js`, `render.js`, `data.js` and the pure modules. `render.js` imports `data.js` and pure modules, and receives state as an argument. `state.js` imports `data.js`, pure modules and `kit/`. Nothing imports `app.js`. No cycles.
### 11.2 Where chores code goes
| Module | Holds | Must not hold |
| --- | --- | --- |
| `data.js` | constants, strings, step ids, note strings | logic, DOM |
| `state.js` | `state`, `initialState`, `resetState`, `rebuildBites`, transitions (confirm, rate, chop, undo, place, select, rename, chore edits, cut, `takePlate`, last plate, agree, next week, `applyAutoFill`) | `document`, `window`, timers, listeners, `focus()` |
| `render.js` | DOM building and updating from state, DOM-effect helpers (`flyToChip`, FLIP) | assigning to state, listeners, `focus()` |
| `events.js` | `bindEvents()`, listeners, keyboard, pointer drag, all `focus()` calls, async sequencing (cut animation, pick flight, `deliverLast`) | state shape, DOM construction beyond a call to `render.js` |
| `app.js` | imports, first render, `bindEvents()` (under 60 lines) | everything else |
| `autofill.js`, `pickfocus.js` (new) | pure helpers for R11 and R13 | DOM, state |
`takePlateFor` is the main mixed function today. It splits into `state.takePlate(p)` (changes `owner` and `turn`, returns `{ ok, picker, finalPlate }`), a `render.js` re-render and flight, and `events.js` sequencing and focus.
### 11.3 Agents and template
`apps/agents` follows the same four modules, with its `data.js` and `ghosts.js` kept. `apps/_template` has state variables, element builders and a listener in 112 lines, so it gets the same split and stays the model for new apps.
### 11.4 Checks
`separation.test.js` per app reads source text and imports modules in Node. It asserts R14.3, R14.4 and the thin `app.js`. The original 198 tests are not edited.

### 11.5 Effect on sections 7 to 9
Wherever sections 7 to 9 say `app.js`, read the module from 11.2: the auto-fill state change is `state.js`, button state and messages are `render.js`, the click handler and focus moves are `events.js`, and the helpers `canAutoFill`, `autoFillMessage`, `autoFillRatings` and `nextPickFocus` live in `autofill.js` and `pickfocus.js`. Coach texts stay in `coach.js`.
