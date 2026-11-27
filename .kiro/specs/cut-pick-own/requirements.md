# Requirements: Cut, Pick, Own (`/apps/chores/`)
## Introduction
This spec replaces the 2-person cut-and-choose flow in the Chores app with the Cut, Pick, Own rule for 2 to 4 roommates. One roommate (the cutter) rates the chores, chops them into bites and arranges all the bites onto one plate per roommate. The other roommates each take one whole plate in turn, and the cutter takes the plate that is left. Only the cutter has ratings.
It changes `apps/chores/` and adds pure helpers to `kit/fair.js` with tests in `kit/fair.test.js`. It supersedes the chores-app spec's flow (Rate A, Rate B, Cut, Choose, Result, and "Nobody would swap"). It keeps that spec's styles, tokens, mascot, cut animation, coach strip, envy ghost visuals and accessibility rules unless stated here. Plain HTML, CSS and JavaScript ES modules. No new dependencies.
## Terms
- **roommate**: one of A, B, C, D. No names are typed.
- **cutter**: the roommate who rates and cuts. Default A.
- **picker**: any roommate who is not the cutter.
- **chore**: one entry in the chore list. The list starts as the 8 sample chores from the chores-app spec (Dishes, Trash, Bathroom, Vacuum, Laundry, Cooking, Groceries, Mopping) and can be edited on Who's home (R10).
- **sample chore**: one of those 8 chores, while its name is unchanged. It has prepared bite names.
- **custom chore**: any chore the user added or renamed.
- **bite**: a chore, or a part of a chore after it is chopped. Each bite has its own rating.
- **rating**: the cutter's dislike score for a bite, an integer 1 to 5. 5 means "dread it".
- **skull row**: a row of 5 skull icon buttons used to set a rating.
- **plate**: a group of bites. The cut makes N plates, one per roommate, shown as "Plate 1" to "Plate N". Plates may hold different numbers of bites, because an equal count is not equal work.
- **total**: the sum of the cutter's ratings over the bites on a plate, shown as "N skulls".
- **pick order**: the pickers starting from the roommate after the cutter (wrapping from D to A, limited to the N roommates), then the cutter last. With cutter A and 4 roommates: B, C, D, A.
- **envy ghost**: the existing ghost visual and its template.
- **reduced motion**: `prefers-reduced-motion: reduce` matches.
## Requirements
### R1. Who's home
**User story:** As a roommate, I want to say how many of us are splitting chores, so that every roommate gets a plate.
1. THE APP SHALL start on a "Who's home" step that offers exactly three choices: 2, 3 or 4 roommates.
2. WHEN the user chooses N, THE APP SHALL use the first N letters of A to D as the roommates.
3. THE APP SHALL NOT ask for typed names. Roommates are shown as "Roommate A" to "Roommate D".
4. THE APP SHALL set the cutter to A when the app starts.
5. WHEN the user confirms the choice, THE APP SHALL go to the Cut step.
6. THE APP SHALL keep all state in memory only. Reloading SHALL return to Who's home.
### R2. Cut: rate, chop and place
**User story:** As the cutter, I want to rate each chore, chop big chores into smaller bites and arrange all the bites onto plates, so that I can make plates I would be happy to hold whichever one is left to me.
1. THE APP SHALL show every chore in the chore list (3 to 12, R10) to the cutter, each with a skull row and a "Chop" control.
2. THE APP SHALL draw each skull row as 5 skull icon buttons, as inline SVG. WHEN the user activates the Nth skull, THE APP SHALL set that bite's rating to N (1 to 5), show skulls 1 to N filled and skulls N+1 to 5 dimmed, and mark the Nth skull `aria-pressed="true"`.
3. THE APP SHALL give each skull an accessible name in the form "Rate <bite name> N of 5", for example "Rate Sink 3 of 5". THE APP SHALL show the rating as text ("N / 5" or "Unrated") as well, so the state does not rely on dimming alone.
4. WHEN the user activates "Chop" on a chore, THE APP SHALL replace that chore with exactly 2 bites. THE APP SHALL allow one chop per chore. A bite SHALL NOT be chopped again.
5. THE APP SHALL give every new bite no rating. Each bite SHALL be rated on its own. WHEN a chore is chopped, THE APP SHALL discard the chore's own rating.
6. THE APP SHALL offer a way to undo a chop, which restores the original chore as one unrated bite.
7. THE APP SHALL name bites from a prepared list for the sample chores, for example "Bathroom: Sink" and "Bathroom: Toilet". For a custom chore, THE APP SHALL use "<Chore> 1" and "<Chore> 2". THE APP SHALL NOT require typing, but R10.9 lets the user rename a bite. The prepared list belongs in design.md.
8. THE APP SHALL show N plates, where N is the number of roommates, and a tray labelled "Ready to place" for bites not yet on a plate. THE APP SHALL let the cutter place a bite only after it is rated.
9. WHEN a chop or an undo changes a bite that is on a plate, THE APP SHALL return the affected bites to the tray.
10. THE APP SHALL support placing by tap: WHEN the user taps a bite, THE APP SHALL mark it selected, and WHEN the user then taps a plate or the tray, THE APP SHALL move the bite there and clear the selection. Bites and targets SHALL be focusable buttons, so Enter or Space also place a bite from the keyboard. THE APP SHALL allow a placed bite to be moved to another plate or back to the tray. Drag and drop MAY also be offered, and WHERE it is, a drag released outside any target SHALL return the bite to where it came from.
11. THE APP SHALL show on each plate its bite count and its live total, computed from the cutter's ratings, updated on every placement change. THE APP SHALL NOT require plates to hold the same number of bites.
12. WHILE any bite is unrated, any bite is not on a plate, or any plate holds no bite, THE APP SHALL keep the "Cut" button disabled and SHALL say why in its accessible description ("Rate every bite first", "Place every bite on a plate", or "Every plate needs at least one bite").
13. WHEN every bite is rated and placed and every plate holds at least one bite, and the user activates the cut button, THE APP SHALL play the existing cut animation, then go to the Pick step. WHERE reduced motion applies, THE APP SHALL use the existing crossfade of at most 200ms instead.
14. THE APP SHALL NOT show any pickers' ratings, because pickers have none.
### R3. Pick
**User story:** As a picker, I want to take the plate that looks best to me, so that I choose my own share without rating anything.
1. THE APP SHALL show all N plates, each with its bites, and SHALL show whose turn it is.
2. THE APP SHALL follow the pick order (Terms): pickers starting from the roommate after the cutter, then the cutter last.
3. THE APP SHALL compute the pick order with a pure kit helper (R7). THE APP SHALL NOT compute it itself.
4. WHEN it is a picker's turn and the user taps a plate that nobody has taken, THE APP SHALL give that whole plate to that picker, mark it as taken, and pass the turn.
5. WHEN every picker has taken a plate, THE APP SHALL give the one remaining plate to the cutter and go to the Own step.
6. THE APP SHALL show pickers the bites on each plate and the bite count. THE APP SHALL NOT show any skull, rating or total, for any plate, during the Pick step.
7. THE APP SHALL NOT ask pickers to rate anything. Only taps are needed.
8. THE APP SHALL NOT claim that pickers picked fast, picked well or are free of envy.
### R4. Own
**User story:** As a roommate, I want to see what I took and say I accept it, so that everyone owns the outcome.
1. THE APP SHALL show one plate per roommate. Each plate SHALL list that roommate's bites under "You picked this" and SHALL show an "I agree" button for that roommate.
2. WHEN the user activates "I agree", THE APP SHALL mark that roommate as agreed and disable that roommate's button. The agreement SHALL be shown with text, not color alone.
3. THE APP SHALL show the cutter's skull totals for all plates ("Plate 1: N skulls" and so on), and SHALL show them only on the cutter's plate. THE APP SHALL NOT show any total on a picker's plate.
4. THE APP SHALL keep "Next week" available whether or not every roommate has agreed. "I agree" is optional.
5. THE APP SHALL NOT display "Nobody would swap", "nobody envies" or any equivalent claim covering pickers.
### R5. Envy ghost
**User story:** As the cutter, I want to know if I would rather have someone else's plate, so that I can cut differently next time.
1. THE APP SHALL show the envy ghost on the cutter's plate only, and only when, by the cutter's own ratings, at least one other plate has a strictly lower total than the cutter's plate.
2. WHEN no other plate has a strictly lower total, THE APP SHALL show no ghost. Equal totals SHALL NOT trigger it.
3. THE APP SHALL NOT show the envy ghost on any picker's plate.
4. THE APP SHALL decide envy with a pure kit helper (R7). THE APP SHALL NOT compute it itself.
5. THE APP SHALL keep the existing ghost visuals, the existing reduced-motion path for the ghost, and an accessible name. The accessible name SHALL read "Envy ghost: Roommate A would swap" with the cutter's letter.
### R6. Next week
**User story:** As a household, we want the cutter role to rotate, so that the burden of cutting is shared.
1. THE APP SHALL show a "Next week" button on the Own step. It SHALL be enabled whether or not any roommate has agreed.
2. WHEN the user activates "Next week", THE APP SHALL make the next roommate in A to D order the cutter, wrapping from the last roommate to A, limited to the N roommates chosen in R1.
3. THE APP SHALL then clear all ratings, bites (including renamed bites), placements, picks and agreements, and go to the Cut step with the same roommates and the same edited chore list (R10.11).
4. THE APP SHALL show who the cutter is on the Cut, Pick and Own steps.
5. THE APP SHALL compute the next cutter with a pure kit helper (R7).
6. THE APP SHALL start every Pick step with the roommate after the current cutter, so that after rotation the pick order starts after the new cutter and ends with the new cutter.
### R7. Kit boundary
**User story:** As a maintainer, I want all fairness logic in `/kit`, so that apps only display results.
1. THE KIT SHALL gain pure functions in `kit/fair.js` for: plate totals (R2.11, R4.3), the pick order, pickers after the cutter and the cutter last (R3.2), the cutter's envy check, which is true when some other plate has a strictly lower total than the cutter's (R5.1), and the next cutter (R6.2). Exact names and signatures belong in design.md.
2. THE KIT functions SHALL NOT mutate their arguments, SHALL NOT use randomness or the DOM, and SHALL throw `TypeError` or `RangeError` on invalid input, like the existing functions.
3. THE KIT SHALL reuse existing helpers where they fit.
4. EVERY new kit function SHALL have unit tests and fast-check property tests in `kit/fair.test.js`. Properties SHALL include: each plate's total equals the sum of the ratings of its bites, and the totals sum to the sum of all ratings; the pick order is a permutation of the roommates with the cutter last and the first picker being the roommate after the cutter; envy, judged on the plate the cutter holds (the cutter's plate index, not the roommate index), is never reported when that plate is a minimum-total plate, and is reported exactly when some other plate's total is strictly lower; and rotation returns to the start after N weeks.
5. THE APP SHALL NOT compute plate totals, pick order, envy or rotation itself.
6. THE existing `cutAndChoose`, `describeCut`, `evaluateAllocation` and `chooseFor` exports SHALL stay unchanged, since other specs and tests use them.
### R8. Coach
**User story:** As a roommate, I want short guidance at each step, so that I know what to do.
1. THE APP SHALL keep the Coach strip, with a "Coach" label and coach text, on Who's home, Cut, Pick and Own.
2. THE APP SHALL compute the coach text locally, with no network call. This computed text is the prepared fallback required by the project rules, and SHALL be rendered first on every update.
3. WHERE an AI rewording is added later, THE APP SHALL swap in the reworded text only if it arrives. IF the request fails, is slow or returns empty text, THEN THE APP SHALL keep the computed text and SHALL NOT show an error. This version SHALL contain only the single function seam, no AI call.
4. THE APP SHALL base the Cut step's coach text on the cutter's own ratings only. THE APP SHALL NOT show a "B's view" figure or any estimate of what pickers think.
5. WHEN the coach text changes, THE APP SHALL crossfade from the old text to the new text, and SHALL expose it in an `aria-live="polite"` region.
6. THE coach text SHALL NOT claim speed or that nobody envies, for pickers, and SHALL NOT use an em dash.

### R9. Keep the look
1. THE APP SHALL keep the existing styles, tokens, mascot and cut animation.
2. THE APP SHALL add no dependency and no framework.
3. EVERY button SHALL be at least 44px by 44px, including its touch target.
4. WHEN the step changes, THE APP SHALL move keyboard focus to the new step's `h1`.
5. THE APP SHALL NOT use an em dash in any UI text.
6. THE APP SHALL stay usable at widths under 768px, with plates stacked in one column.
7. THE APP SHALL be fully usable with the keyboard alone, with a visible brass focus ring on every interactive element, and SHALL keep body text contrast at least 4.5:1.
8. THE APP SHALL NOT rely on color alone for a selected rating, a selected bite, a taken plate, an agreed roommate or a disabled button.
9. THE APP SHALL announce the number of plates left and whose turn it is through `aria-live="polite"`.
10. THE APP SHALL draw all icons as inline SVG, with no icon font, and SHALL work from a local static server.

### R10. Edit the chore list
**User story:** As a household, we want to change the list of chores before we cut, so that the plates cover the jobs we really have.
1. THE APP SHALL show the chore list on Who's home, below the roommate choice. It SHALL start as the 8 sample chores in their usual order.
2. THE APP SHALL let the user add a chore by typing a name in an input and pressing Enter or activating an "Add" button. A new chore goes at the end of the list and the input is cleared and keeps focus.
3. THE APP SHALL let the user remove a chore with an "x" button on its row. The accessible name SHALL include the chore, for example "Remove Dishes".
4. THE APP SHALL let the user rename a chore in place. Each chore name SHALL be an editable text field. WHEN the user presses Enter or leaves the field, THE APP SHALL apply the new name if it is valid. WHEN the user presses Escape, THE APP SHALL restore the previous name.
5. THE APP SHALL keep the list between 3 and 12 chores. WHILE the list holds 12 chores, THE APP SHALL disable "Add" and show the reason "Limit reached: 12 chores". WHILE the list holds 3 chores, THE APP SHALL disable every remove button and show the reason "Keep at least 3 chores".
6. THE APP SHALL accept a chore name only when, after trimming leading and trailing spaces, it is 1 to 24 characters long and it differs, ignoring case, from every other chore name in the list. WHEN a name is rejected, THE APP SHALL keep the list unchanged, keep the user's text in the field, and show the reason next to the field: "Enter a name", "Use 24 characters or fewer" or "That name is already in the list".
7. THE APP SHALL treat a custom chore like any other chore on the Cut step: it has a skull row, a "Chop" control and a place on the plates. WHEN a custom chore is chopped, THE APP SHALL name its bites "<Name> 1" and "<Name> 2". A sample chore SHALL keep its prepared bite names (R2.7). IF the user renames a sample chore, THEN THE APP SHALL treat it as a custom chore.
8. THE APP SHALL NOT use a chore name that would give a bite the same internal identifier as another entry, such as a chore named "Dishes.1" next to a chopped "Dishes". THE APP SHALL reject such a name with the duplicate reason in R10.6.
9. WHEN a chore is chopped, THE APP SHALL let the user rename either of its bites in place on the Cut step, with the same rules as R10.4 and R10.6 (1 to 24 characters after trimming, no duplicate, ignoring case, among all bite names in the list). The user edits the bite's own label (the main line of the row, R10.17). The duplicate check uses the full one-line name the bite would have. IF the user does not rename a bite, THEN it SHALL keep its default name. An unchanged default label is exempt from the length rule, because a custom default such as "<Name> 1" can be longer than 24 characters. WHEN a chop is undone, THE APP SHALL discard the bite names.
10. WHEN a bite is renamed, THE APP SHALL keep its rating and plate, and SHALL use the new name everywhere the bite is shown, including skull accessible names ("Rate <name> N of 5"), the plates, the Pick and Own steps and the status announcements.
11. WHEN the user activates "Next week", THE APP SHALL keep the edited chore list, in its order. THE APP SHALL discard the bite renames, because bites are cleared (R6.3). Reloading the page SHALL restore the 8 sample chores (R1.6).
12. THE APP SHALL announce each list change through an `aria-live="polite"` region on Who's home, for example "Added Windows. 9 chores.", "Removed Dishes. 7 chores.", "Renamed Dishes to Plates." and rejected names. THE APP SHALL announce a bite rename through the existing `aria-live="polite"` `#cut-status`.
13. THE APP SHALL make every control of the list reachable and operable by keyboard alone, in reading order: name input and "Add", then for each chore its name field and its remove button. A disabled "Add" or remove button SHALL stay focusable (`aria-disabled="true"`), SHALL not act when activated, and SHALL point to its reason with `aria-describedby`.
14. THE APP SHALL lay out 3 to 12 chores (up to 24 bites after chopping) on the Cut step with no inner scrollbar. The page grows instead (R9.6 still applies on narrow screens).
15. THE APP SHALL keep chore-name validation, list editing and bite naming outside `kit/`, in `apps/chores/`, because they are not fairness logic. THE APP SHALL NOT change `kit/` or the fairness maths, and the rating, plate totals, pick order, envy and rotation behave exactly as before for any list length.
16. THE APP SHALL keep every button in the editor at least 44px by 44px, a visible focus ring, no em dash in its text, and no reliance on color alone for an error or a disabled state (R9.3, R9.5, R9.7, R9.8).
17. THE APP SHALL store on each bite its parent chore and its own label as separate fields, and SHALL build every displayed bite name from those fields. THE APP SHALL NOT split, search or otherwise parse a chore name or a label for a colon or any other separator. A colon typed in a name is plain text.
18. On the Cut step, each row of a chopped chore SHALL show two lines read directly from the fields: a small line with the parent chore name only, with no trailing separator (for example "Bathroom" or "Dishes"), above the main line with the bite's label (for example "Sink"). This holds for sample and custom bites alike, so the two bites of a chore always read as a pair. THE APP SHALL wrap the main label and SHALL NOT truncate it. An unchopped chore shows its name as the main line only.
19. In one-line places (the plates, chips, Pick and Own lists, accessible names such as "Rate Bathroom: Sink 3 of 5", and status announcements), THE APP SHALL show one built name: for a sample bite "<chore>: <label>" (for example "Bathroom: Sink"), and for a custom bite its label (for example "Fridge: deep clean 1"). The prefix is added from the stored fields, never read back from a name.

### R11. Auto-fill plates
**User story:** As the cutter with many chores, after I rate every bite I want one button that spreads all bites across the plates as evenly as possible, so I only need to adjust instead of placing each bite by hand.
1. THE APP SHALL show a secondary button "Auto-fill plates" next to the Cut button on the Cut step. It SHALL be enabled only when every bite is rated. WHILE any bite is unrated, it SHALL stay focusable with `aria-disabled="true"`, do nothing when activated, and point to the reason "Rate every bite first" with `aria-describedby`.
2. WHEN the user activates the enabled button, THE APP SHALL place ALL bites on plates and SHALL replace the current placement, including bites already placed by hand. It SHALL clear any tap selection. The tray SHALL be empty afterwards.
3. AFTER auto-fill, THE APP SHALL let the cutter move bites, chop, undo a chop, rename bites and press Cut exactly as before. R2.9 and R2.12 still apply, so a chop or an undo returns the affected bites to the tray and the Cut button follows the existing rules.
4. THE APP SHALL NOT change anything else in the Cut, Pick, Own rule. The cutter still rates, the cutter still picks last, and the envy ghost logic (R5) is unchanged. Auto-fill uses only the cutter's ratings.
5. THE APP SHALL get the placement from a pure kit function (R12). THE APP SHALL NOT compute it itself, and SHALL get the plate totals for the announcement from `plateTotals`.
6. WHEN auto-fill finishes, THE APP SHALL announce in `#cut-status` (`aria-live="polite"`) the text "Plates filled. Plate totals 7, 7, 6, 6." with one total per plate in plate order, and SHALL show a coach message that says the plates are filled and the cutter can still adjust them. The coach text is computed locally and follows R8.
7. IF there are fewer bites than plates, THEN auto-fill SHALL still place every bite, some plate stays empty, the Cut button stays disabled (R2.12), and the coach message SHALL say that every plate needs a bite and suggest a chop.
8. THE button SHALL be at least 44px by 44px, reachable by keyboard in reading order (after the Cut button's neighbours, never skipped), show the brass focus ring, and not rely on color alone for its disabled state (R9.3, R9.7, R9.8). WHERE reduced motion applies, bites SHALL move to their plates with no animation, or a crossfade of at most 200ms. The text SHALL contain no em dash.

### R12. Kit: auto-fill placement
**User story:** As a maintainer, I want the auto-fill placement to be a pure kit function, so that the app only displays it.
1. THE KIT SHALL gain a pure export `autoFillPlates(ratings, plateCount)` in `kit/fair.js` that returns an array with one plate index (0 to `plateCount - 1`) per bite, in the order of `ratings`.
2. THE function SHALL sort the bites by rating descending, with ties kept in original order (stable), then put each bite on the plate with the lowest current total, with the lowest plate index winning ties. It SHALL be deterministic: the same input always gives the same output.
3. THE function SHALL NOT mutate its arguments, use randomness or the DOM, and SHALL throw `TypeError` or `RangeError` on invalid input like the other kit functions (R7.2).
4. THE existing kit exports SHALL stay unchanged.
5. `kit/fair.test.js` SHALL have unit tests and fast-check property tests. Properties: every bite is placed exactly once (the result has the same length as `ratings`); every index is an integer in range; the same input gives the same output and the input is not mutated; the plate totals (via `plateTotals`) satisfy max minus min <= the largest single rating; and for 2 plates with all ratings equal and an even number of bites, the totals are equal.

### R13. Pick focus and narrow dock
**User story:** As a keyboard user and a phone user, I want focus to stay where I can act, and I want the coach to fit a small screen.
1. WHEN a roommate takes a plate on the Pick step and another plate can still be taken, THE APP SHALL move keyboard focus to the take button of the next plate that nobody has taken, in plate order, after the re-render. Focus SHALL NOT fall to `body`.
2. WHEN the last pick finishes and the app goes to Own, THE APP SHALL move focus to the main button of the Own step, which is the first enabled "I agree" button, instead of the step `h1`. This is the one exception to R9.4. A step change on any other path still focuses the `h1`.
3. THE focus move SHALL happen whether the pick came from a click, Enter or Space, and SHALL NOT scroll the page abruptly (`preventScroll`).
4. AT widths under 480px, THE APP SHALL stack the dock (mascot, coach bubble) in one column: the mascot above the bubble, and the bubble using the full width of the dock. The existing wrap at 768px otherwise stays. The Cut button layout of R11 is unaffected.
5. THE stacked dock SHALL keep the coach text readable (contrast, no truncation) and the `aria-live` region unchanged.

### R14. Separation of concerns
**User story:** As a maintainer, I want each file to do one kind of work, so that logic is testable without a browser and changes stay small.
1. THE apps SHALL be split by concern with no change in behavior. In `apps/chores` and `apps/agents`, and in `apps/_template` where it mixes concerns: `state.js` (state shape and transitions), `render.js` (DOM building from state), `events.js` (listeners, keyboard, pointer, focus, async sequencing), `data.js` (constants and strings), and a thin `app.js` that only wires them.
2. THE pure modules that already exist (`bites.js`, `chorelist.js`, `round.js`, `ghost.js`, `coach.js`, `motion.js` in chores, `data.js` and `ghosts.js` in agents) SHALL stay where they are.
3. `state.js` and every other pure module SHALL NOT use `document`, `window`, timers, `localStorage` or listeners, and SHALL import in plain Node.
4. `render.js` SHALL NOT assign to state, add listeners or call `focus()`. `events.js` calls a state transition, then a render function, then moves focus. `app.js` SHALL hold no state, constants, DOM building or listeners.
5. THE refactor SHALL NOT change behavior, markup, styles or the kit. The existing 198 tests SHALL pass unchanged.
6. A test SHALL check that state and pure modules do not touch `document` or `window`, and that `app.js` stays thin.
7. FOR all later work, no file SHALL mix state, rendering, events and data. New logic goes in a pure module (for example `autofill.js`), never in `app.js`.


### R15. MCP tool
**User story:** As an AI agent user, I want the auto-fill placement over MCP, so that an agent can balance plates without the app.
1. THE MCP server SHALL register `auto_fill_plates` in `mcp/server.js` with a zod schema and error format like `round_robin`, taking `ratings` and `plateCount` and returning `{ plateOf, totals }`.
2. THE tool SHALL call only `autoFillPlates` and `plateTotals` from the kit and SHALL NOT compute the placement itself.
3. THE existing two tools SHALL behave as before. A real call SHALL be tested over stdio, and the README MCP section SHALL list the tool.
