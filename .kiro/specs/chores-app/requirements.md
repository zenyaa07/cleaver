# Requirements: Cleaver Chores app (`/apps/chores/`)

## Introduction

The Chores app lets two roommates split 8 chores with cut-and-choose. Roommate A rates, cuts. Roommate B rates, chooses. The app shows the result and says "Nobody would swap ✓" only when both roommates would keep their own chores.

Files: `apps/chores/index.html`, `apps/chores/app.js`, `apps/chores/styles.css`, plus small ES modules if `app.js` grows (see design.md). Plain HTML, CSS and JavaScript ES modules. No frameworks, no Tailwind, no Tailwind CDN. All fairness logic comes from `/kit/fair.js` (see `.kiro/steering/cleaver-rules.md`).

Visual reference: `apps/chores/mockups/` (`rate.html`, `cut.html`, `choose.html`, `result.html`, `mascot.svg`). The mockups are a reference for look and layout only. Their Tailwind classes, Tailwind CDN script and `data-*` attributes are not copied.

## Terms

- **chore**: one of the 8 fixed items: Dishes, Trash, Bathroom, Vacuum, Laundry, Cooking, Groceries, Mopping, in that order. Each has a one-line description (design.md).
- **rating**: a dislike score, an integer 1 to 5. 5 means "dread it". Same convention as the kit.
- **ticket**: the card that represents one chore on the Cut and Choose screens.
- **plate**: Plate 1 or Plate 2, a bucket of tickets.
- **placement**: the plate (1, 2, or none yet) of each ticket. `splitByA[i]` is `true` for Plate 1 and `false` for Plate 2.
- **load**: the sum of a roommate's own ratings over the chores they end up with. Shown as "N pts".
- **envy-free**: a roommate would not trade their chores for the other roommate's chores, judged by their own ratings. Equal load counts as envy-free.
- **coach text**: the one or two sentences in the Coach strip.
- **reduced motion**: `prefers-reduced-motion: reduce` matches.

## Requirements

### R1. Page shell, steps and tokens

**User story:** As a roommate, I want to see where I am in the flow, so that I know what to do next.

1. THE APP SHALL provide `apps/chores/index.html` that loads `styles.css` and `app.js` (as `type="module"`), and no framework, no Tailwind and no CDN script.
2. THE APP SHALL show one of four steps at a time: 1 Rate, 2 Cut, 3 Choose, 4 Result.
3. THE APP SHALL show a step label in the header pill in the form "Step N of 4 · <who does what>". The label SHALL read "Step 1 of 4 · Roommate A rates" and "Step 1 of 4 · Roommate B rates" during the two rating passes, "Step 2 of 4 · Roommate A cuts", "Step 3 of 4 · Roommate B chooses", and "Step 4 of 4 · Result".
4. THE APP SHALL define the design tokens as CSS custom properties on `:root` in `styles.css`: colors as `--color-*`, spacing as `--space-*`, and also radius, font size, duration and easing tokens. Values SHALL be taken from the Tailwind config in the mockups (`primary #F1BF68`, `surface #1C110B`, `paper #F6F0E2`, `brass #D3A450`, and so on; spacing `gutter-xs` 4px to `section` 48px).
5. THE APP SHALL NOT use a hard-coded color or spacing value in a rule when a token exists for it.
6. THE APP SHALL match the mockups' layout: header with brand and step pill, title and guidance text; walnut-textured dark background; paper tickets; wooden plates; brass primary buttons; content max width 6xl (1152px) centered. Under 768px wide, multi-column areas SHALL stack in one column.
7. THE APP SHALL keep all state in memory only. Reloading the page SHALL return to Step 1 with no ratings.
8. WHEN the step changes, THE APP SHALL move keyboard focus to the new step's `h1`.
9. THE APP SHALL NOT use an em dash in any UI text.

### R2. Step 1: Rate

**User story:** As a roommate, I want to score how much I dislike each chore, so that the split reflects my own view.

1. THE APP SHALL show 8 tickets in a grid (1 column under 640px, 2 columns up to 1023px, 4 columns from 1024px), each with the chore name, its index (#01 to #08), its description, a "Dislike" readout and a group of five buttons labelled 1 to 5.
2. WHEN Step 1 starts for a roommate, THE APP SHALL show every ticket as "Unrated" with no button selected.
3. WHEN the user activates a score button, THE APP SHALL set that chore's rating for the current roommate, mark that button `aria-pressed="true"`, clear the others in the group, and show the readout as "N / 5".
4. THE APP SHALL show a rated summary "K of 8 tickets rated · 1 = Don't mind, 5 = Dread it".
5. WHILE fewer than 8 chores are rated, THE APP SHALL keep the next button disabled.
6. WHEN Roommate A has rated all 8 chores and activates "Next: Roommate B", THE APP SHALL reset the grid to all "Unrated" and show Roommate B's pass.
7. WHILE Roommate B is rating, THE APP SHALL NOT display any of Roommate A's ratings.
8. WHEN Roommate B has rated all 8 chores and activates "Next: Cut", THE APP SHALL go to Step 2.
9. THE APP SHALL size every button on every screen (score buttons, next, CUT, plate buttons, split again) at least 44px by 44px, including its touch target.
10. THE APP SHALL show the mascot as a small logo mark beside the "Cleaver" brand text on this screen.
11. THE APP SHALL name each score group for assistive technology, for example "Dishes dislike rating".

### R3. Step 2: Cut

**User story:** As Roommate A, I want to put every chore on one of two plates, so that I can cut in a way I could live with either side of.

1. THE APP SHALL show an unplaced-ticket tray with the label "Ready to place" and a count ("N tickets left"), Plate 1 and Plate 2 as drop areas each with a ticket count and a running total line, the mascot with the CUT button between the plates, and the Coach strip below.
2. WHEN Step 2 starts, THE APP SHALL put all 8 tickets in the tray.
3. THE APP SHALL show on each ticket its chore name, description and Roommate A's rating.
4. WHERE the pointer is a mouse or pen, WHEN the user presses a ticket and moves, THE APP SHALL drag the ticket, and WHEN the user releases it over a plate or the tray, THE APP SHALL place the ticket there.
5. WHERE the pointer is touch, WHEN the user taps a ticket, THE APP SHALL mark it selected, and WHEN the user then taps a plate or the tray, THE APP SHALL move the selected ticket there and clear the selection.
6. THE APP SHALL also support the tap-select-then-tap-target flow with mouse and keyboard. Tickets and targets SHALL be focusable buttons, and Enter or Space SHALL activate them.
7. WHEN a drag is released outside any drop area, THE APP SHALL return the ticket to where it came from.
8. THE APP SHALL allow a placed ticket to be moved to the other plate or back to the tray.
9. WHEN placements change, THE APP SHALL update each plate's ticket count and the "running total" line with Roommate A's own rating sum for that plate, in the form "N pts".
10. WHILE any ticket is in the tray, THE APP SHALL keep the CUT button disabled, and SHALL show why in its accessible description ("Place all tickets first").
11. WHEN every ticket is on a plate, THE APP SHALL enable the CUT button.
12. WHEN the user activates CUT, THE APP SHALL pass the placements to the kit (R10), run the CUT moment (R4), and then go to Step 3.
13. WHILE the CUT moment runs, THE APP SHALL ignore further input on tickets and plates and on the CUT button.

### R4. The CUT moment

**User story:** As a roommate, I want the cut to feel like a real event, so that the handoff to the other person has weight.

1. WHEN the user activates CUT, THE APP SHALL play a short cut sound (R4.5) and this sequence in order: the mascot raises, the mascot chops down, the two plates slide apart slightly while the page shakes briefly on impact.
2. THE APP SHALL show the "Ready to slice" caption before the cut and hide it at the start of the sequence.
3. WHEN the sequence ends, THE APP SHALL go to Step 3. The total sequence time SHALL NOT exceed 1200ms.
4. WHERE reduced motion applies, THE APP SHALL replace the sequence with a crossfade of at most 200ms from the Cut screen to the Choose screen, with no raise, chop, slide or shake.
5. THE APP SHALL synthesize the cut sound with the Web Audio API (a short noise burst plus a low thump, 150ms to 300ms long) after the user gesture, with no audio file.
6. IF the Web Audio API is unavailable or throws, THEN THE APP SHALL continue the flow in silence and SHALL NOT show an error.
7. THE APP SHALL play the sound regardless of reduced motion, because sound is not motion.

### R5. Step 3: Choose

**User story:** As Roommate B, I want to see both plates and take one, so that I end up with the load I prefer.

1. THE APP SHALL show Plate 1 and Plate 2 side by side with the large mascot between them (stacked under 768px).
2. THE APP SHALL list on each plate its tickets with Roommate B's rating ("N / 5") and a header line "K chores · Your dislike: N pts", where N is the sum of B's ratings for that plate.
3. THE APP SHALL show a "Take Plate N" button on each plate.
4. WHEN B taps either plate, THE APP SHALL mark that plate as chosen, get the allocation from the kit (R10.4), point the mascot at that plate, dim the other plate, and go to Step 4 after 900ms. B MAY take the plate with the higher dislike total, and THE APP SHALL NOT warn, block or redirect that choice.
5. WHILE the chosen plate is shown, THE APP SHALL ignore further plate taps.
6. THE APP SHALL show the guidance text "Roommate A made the cut. Hand the device to Roommate B and tap a plate to take it. Roommate A gets the other plate." Wording follows `choose.html` without an em dash.

### R6. Step 4: Result

**User story:** As both roommates, we want to see who does what and whether either of us would swap, so that we can accept the split.

1. THE APP SHALL show two sections, "Roommate A" and "Roommate B", each with its plate number, chore count, the list of chores (name and description) and a load line "N pts load".
2. THE APP SHALL get loads and envy from `evaluateAllocation` (R10.5) on the allocation for B's actual pick, using each roommate's own ratings, and SHALL NOT compute them itself.
3. WHEN the result is envy-free for both roommates, THE APP SHALL show the headline "Nobody would swap ✓" and a one-line support text.
4. IF the result is not envy-free for one or both roommates, THEN THE APP SHALL NOT show "Nobody would swap ✓", and SHALL show the headline "One of you would swap" (or "Both of you would swap") with the support text naming who would swap, and the mascot SHALL NOT celebrate.
5. THE APP SHALL show a "Split again" button.
6. WHEN the user activates "Split again", THE APP SHALL clear all ratings and placements and return to Step 1 for Roommate A.
7. THE APP SHALL show the mascot large above the headline.
8. THE APP SHALL show the "✓" as an inline SVG check (not a font glyph) so it can draw itself (R9.5), with the plain text "Nobody would swap" and a visually hidden "checked" for assistive technology.

### R7. Coach strip

**User story:** As Roommate A, I want a hint on how B sees my cut, so that I can balance it before I commit.

1. THE APP SHALL show the Coach strip on Step 2 with a "Coach" label, the coach text, and a short "B's view: X vs Y" figure.
2. THE APP SHALL compute the coach text locally from the ratings and placements, with no network call. This computed text is the prepared fallback required by the project rules.
3. THE APP SHALL render the computed coach text first on every update, and SHALL NOT wait for any other source.
4. THE APP SHALL take B's totals per plate (X for Plate 1, Y for Plate 2) and B's likely plate from the kit (R10.3). Tickets still in the tray SHALL be left out of the totals.
5. WHEN at least one ticket is placed, THE APP SHALL write the coach text from this template: "Roommate B dislikes <chore 1> (<n>) and <chore 2> (<n>) most. Plate 1 totals X and Plate 2 totals Y for them, so they would likely take Plate N." B's two highest-rated chores, ties by list order.
6. WHEN B's totals are equal, THE APP SHALL replace the last clause with "The plates weigh the same for them, so Cleaver gives them Plate N by its tie rule."
7. WHEN no ticket is placed, THE APP SHALL show "Place a ticket to see how Roommate B weighs each plate."
8. WHEN the coach text changes, THE APP SHALL crossfade from the old text to the new text.
9. THE APP SHALL expose the coach text in an `aria-live="polite"` region.
10. WHERE an AI rewording is added later, THE APP SHALL show the computed text first, SHALL swap in the reworded text only if it arrives, and IF the request fails, is slow or returns empty text, THEN THE APP SHALL keep the computed text and SHALL NOT show an error. This version SHALL contain no AI call, only a single function seam (design.md).
11. THE APP SHALL NOT use an em dash in coach text.

### R8. Mascot

**User story:** As a roommate, I want the knife mascot to react to what is happening, so that the app feels alive.

1. THE APP SHALL inline the contents of `apps/chores/mockups/mascot.svg` into `index.html` as one `<svg>` element, not as an `<img>` or CSS background.
2. THE APP SHALL add `data-part` attributes to the inline copy for the parts that move: `body` (whole figure), `blade`, `arm-left` with the split tickets, `arm-right` with the pointing hand, `hat`, `face`.
3. THE APP SHALL keep one mascot instance and move it into the slot of the active step. Gradient ids SHALL exist once in the document.
4. THE APP SHALL show the mascot at logo size (about 40px tall) on Rate, large (at least 220px tall) on Cut, Choose and Result.
5. THE APP SHALL give the mascot a text alternative through `role="img"` and `aria-label` that matches the step ("Cleaver knife mascot ready to slice", "...pointing at Plate N", "...celebrating a fair split").

### R9. Motion

**User story:** As a roommate, I want motion that explains what changed and never gets in the way.

Each single animation SHALL last 150ms to 400ms, use an ease-out curve (`cubic-bezier(0.2, 0, 0, 1)` or `ease-out`), and animate only `transform` and `opacity` (plus `box-shadow` for lift). Sequences chain these.

1. **Rate.**
   1. WHEN Step 1 shows a pass, THE APP SHALL fade and raise each ticket into place with a stagger of 40ms between tickets.
   2. WHEN a score button is selected, THE APP SHALL press it in (scale to 0.96 and back) and fill it with the brass color.
2. **Cut: tickets.**
   1. WHILE a ticket is dragged, THE APP SHALL lift it with a larger soft shadow and a scale of at most 1.04.
   2. WHEN the ticket is released over a target, THE APP SHALL animate it from its dropped position to its resting slot (settle).
3. **Cut: totals and coach.**
   1. WHEN a plate total changes, THE APP SHALL count the number from the old value to the new value in 240ms.
   2. WHEN the coach text changes, THE APP SHALL crossfade it (R7.8).
4. **CUT moment.** THE APP SHALL animate as in R4. Suggested phases: raise 250ms, chop 150ms, plates slide apart 300ms (at most 24px each), screen shake 250ms with an amplitude of at most 6px, starting at impact.
5. **Choose.**
   1. WHILE a plate is hovered or focused, THE APP SHALL lift it by at most 6px.
   2. WHEN B takes a plate, THE APP SHALL turn the mascot's pointing arm toward that plate in 300ms and dim the other plate to 45% opacity in 240ms.
6. **Result.**
   1. WHEN Step 4 shows, THE APP SHALL slide Roommate A's section in from the left and Roommate B's section in from the right, 400ms.
   2. WHERE the result is envy-free for both, THE APP SHALL draw the "✓" stroke in 400ms after the headline appears.
   3. WHERE the result is envy-free for both, THE APP SHALL make the mascot do one small happy hop (up 16px and back, 400ms total).
7. **Reduced motion.** WHERE reduced motion applies, THE APP SHALL:
   1. remove all translate, scale, rotate, stroke-draw, shake, stagger and count-up animation,
   2. show the end state at once, except that opacity changes SHALL crossfade in at most 150ms,
   3. show the mascot in its static pose for the step (pointing arm turned, no hop),
   4. NOT delay any step transition for animation, except the 900ms hold on Choose (R5.4), which stays so the user sees the choice.
8. THE APP SHALL implement the reduced-motion rule in `styles.css` with a `@media (prefers-reduced-motion: reduce)` block, and in `app.js` by reading `matchMedia` before it starts any scripted animation (count-up, FLIP, sequence timing). The preference SHALL be re-read at each animation start, so a change takes effect without a reload.
9. THE APP SHALL NOT block input for longer than 1200ms in any animation (the CUT moment is the only one that blocks input).

### R10. Kit boundary

**User story:** As the project owner, I want every fairness decision to come from `/kit`, so that one tested module defines fairness.

1. THE APP SHALL import fairness functions from `/kit/fair.js` with an ES module `import` (relative path `../../kit/fair.js`), and SHALL NOT copy or reimplement them.
2. THE APP SHALL pass `items` (the 8 chore names), `ratingsA`, `ratingsB` (arrays of integers 1 to 5 in `items` order) and `splitByA` (booleans, `true` for Plate 1) to the kit, and SHALL NOT mutate them after the call.
3. THE APP SHALL get plate totals and B's likely plate (the plate `cutAndChoose` would give B) from the kit helper `describeCut` (K1). THE APP SHALL use B's likely plate only for the Coach text and SHALL NOT use it to decide the allocation.
4. WHEN B taps a plate, THE APP SHALL get the allocation `{ A, B }` from the kit function `chooseFor(items, splitByA, bPlate)` (K3), where `bPlate` is the plate B tapped.
5. THE APP SHALL get both loads and both envy results from the kit helper `evaluateAllocation` (K2), called with the `{ A, B }` result of `chooseFor` (B's actual pick).
6. THE APP SHALL only do display arithmetic itself: the running totals of A's own ratings on Plate 1 and Plate 2 during the cut may come from `describeCut` (`totalsA`).
7. IF a kit call throws, THEN THE APP SHALL show the prepared message "Something went wrong with the split. Start again." with a "Split again" button, and SHALL log the error to the console.
8. THE APP SHALL NOT compute, compare or sort ratings to decide who gets which chore or whether a result is envy-free.

#### Kit prerequisites

These three functions do not exist in `/kit/fair.js` yet. They SHALL be added to the kit, with fast-check property tests in `/kit/fair.test.js` and a matching update to `.kiro/specs/fair-kit/requirements.md`, before the app tasks that use them.

- **K1. `describeCut(items, ratingsA, ratingsB, splitByA)`** returns `{ totalsA: [p1, p2], totalsB: [p1, p2], bPlate: 1 | 2 }`.
  1. WHEN called with valid arguments, THE SYSTEM SHALL return the sums of `ratingsA` and `ratingsB` over plate 1 and plate 2.
  2. THE SYSTEM SHALL set `bPlate` to the plate that `cutAndChoose` gives B for the same arguments, including its tie rules.
  3. THE SYSTEM SHALL validate arguments as `cutAndChoose` does, and SHALL NOT mutate them.
  4. WHEN `items` is empty, THE SYSTEM SHALL return totals `[0, 0]` and `bPlate` 1.
- **K2. `evaluateAllocation(items, ratingsA, ratingsB, { A, B })`** returns `{ loadA, loadB, envyFreeA, envyFreeB, envyFree }`.
  1. THE SYSTEM SHALL set `loadA` to the sum of `ratingsA` over bundle `A`, and `loadB` to the sum of `ratingsB` over bundle `B`, finding each item by its index in `items`.
  2. THE SYSTEM SHALL set `envyFreeA` to `true` when `loadA` is less than or equal to the sum of `ratingsA` over bundle `B`, and `envyFreeB` likewise for B.
  3. THE SYSTEM SHALL set `envyFree` to `envyFreeA && envyFreeB`.
  4. WHEN the allocation is the `cutAndChoose` result for the same cut, THE SYSTEM SHALL return `envyFreeB` as `true` (property test). For other allocations `envyFreeB` MAY be `false`.
  5. IF a bundle holds an item not in `items`, THEN THE SYSTEM SHALL throw a `RangeError`.
- **K3. `chooseFor(items, splitByA, bPlate)`** returns `{ A, B }`, the allocation when B takes plate `bPlate` (1 or 2).
  1. WHEN called with valid arguments, THE SYSTEM SHALL form plate 1 from the items whose `splitByA` entry is `true` and plate 2 from the items whose entry is `false`, keeping the original item order within each plate.
  2. THE SYSTEM SHALL give B the plate numbered `bPlate` and give A the other plate, whatever the ratings.
  3. THE SYSTEM SHALL assign every item to exactly one of `A` or `B`.
  4. WHEN `bPlate` equals the `bPlate` from `describeCut` for the same cut, THE SYSTEM SHALL return the same `{ A, B }` as `cutAndChoose`.
  5. IF `items` or `splitByA` is not an array, THEN THE SYSTEM SHALL throw a `TypeError`. IF `splitByA` has a length different from `items.length`, or `bPlate` is not 1 or 2, THEN THE SYSTEM SHALL throw a `RangeError`.
  6. THE SYSTEM SHALL NOT mutate its arguments, and SHALL return `{ A: [], B: [] }` for empty `items`.
  7. THE SYSTEM SHALL have fast-check tests in `/kit/fair.test.js` that cover: every item assigned exactly once (the union of `A` and `B` is `items` and they are disjoint), B's bundle equals the plate numbered `bPlate`, order is kept, the agreement with `cutAndChoose` in K3.4, and no mutation. Arguments SHALL be generated for both values of `bPlate`.

### R11. Accessibility and input

1. THE APP SHALL be fully usable with the keyboard alone, with a visible focus ring (brass) on every interactive element.
2. THE APP SHALL keep body text contrast at least 4.5:1 against its background.
3. THE APP SHALL not rely on color alone for the selected rating, selected ticket, chosen plate or disabled CUT button (also use a border, label, or icon change).
4. THE APP SHALL announce count changes in the tray ("N tickets left") and the rated summary through `aria-live="polite"`.
5. THE APP SHALL load fonts Fraunces and Inter with `<link>` and a system serif and sans-serif fallback, and SHALL draw icons as inline SVG, with no icon font.
6. THE APP SHALL work from a local static server (ES modules do not load from `file://`).

## Out of scope

AI rewording of the coach text (R7.10 gives the seam only). Saving or sharing results. More than two roommates, custom chores, or other languages. Sound mute control. Light theme.

## Open questions

1. Resolved: B may take either plate. The kit function `chooseFor` (K3) gives B the tapped plate, and the result is judged on B's actual pick (R5.4, R10.4, R10.5).
2. **Result when not envy-free (R6.4).** A can envy B's plate after an uneven cut, and B can envy A's plate after taking the heavier plate. The mockup only shows the envy-free case, so the "One of you would swap" copy is new.
