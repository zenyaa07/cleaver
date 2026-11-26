# Requirements: Cut, Pick, Own (`/apps/chores/`)
## Introduction
This spec replaces the 2-person cut-and-choose flow in the Chores app with the Cut, Pick, Own rule for 2 to 4 roommates. One roommate (the cutter) rates the chores, chops them into bites and arranges all the bites onto one plate per roommate. The other roommates each take one whole plate in turn, and the cutter takes the plate that is left. Only the cutter has ratings.
It changes `apps/chores/` and adds pure helpers to `kit/fair.js` with tests in `kit/fair.test.js`. It supersedes the chores-app spec's flow (Rate A, Rate B, Cut, Choose, Result, and "Nobody would swap"). It keeps that spec's styles, tokens, mascot, cut animation, coach strip, envy ghost visuals and accessibility rules unless stated here. Plain HTML, CSS and JavaScript ES modules. No new dependencies.
## Terms
- **roommate**: one of A, B, C, D. No names are typed.
- **cutter**: the roommate who rates and cuts. Default A.
- **picker**: any roommate who is not the cutter.
- **chore**: one of the 8 fixed chores from the chores-app spec.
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
1. THE APP SHALL show the 8 chores to the cutter, each with a skull row and a "Chop" control.
2. THE APP SHALL draw each skull row as 5 skull icon buttons, as inline SVG. WHEN the user activates the Nth skull, THE APP SHALL set that bite's rating to N (1 to 5), show skulls 1 to N filled and skulls N+1 to 5 dimmed, and mark the Nth skull `aria-pressed="true"`.
3. THE APP SHALL give each skull an accessible name in the form "Rate <bite name> N of 5", for example "Rate Sink 3 of 5". THE APP SHALL show the rating as text ("N / 5" or "Unrated") as well, so the state does not rely on dimming alone.
4. WHEN the user activates "Chop" on a chore, THE APP SHALL replace that chore with exactly 2 bites. THE APP SHALL allow one chop per chore. A bite SHALL NOT be chopped again.
5. THE APP SHALL give every new bite no rating. Each bite SHALL be rated on its own. WHEN a chore is chopped, THE APP SHALL discard the chore's own rating.
6. THE APP SHALL offer a way to undo a chop, which restores the original chore as one unrated bite.
7. THE APP SHALL name bites from a prepared list for the sample chores, for example "Bathroom: Sink" and "Bathroom: Toilet". For a chore with no prepared names, THE APP SHALL use "<Chore> 1" and "<Chore> 2". THE APP SHALL NOT require typing. The prepared list belongs in design.md.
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
3. THE APP SHALL then clear all ratings, bites, placements, picks and agreements, and go to the Cut step with the same roommates.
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
