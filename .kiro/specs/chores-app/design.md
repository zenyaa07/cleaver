# Design: Cleaver Chores app

## Files

| File | Role |
| --- | --- |
| `apps/chores/index.html` | Shell, the four step sections, the single inline mascot `<svg>`, `<link>` to `styles.css`, `<script type="module" src="app.js">`. |
| `apps/chores/styles.css` | Tokens on `:root`, layout, components, keyframes, one `prefers-reduced-motion` block. |
| `apps/chores/app.js` | State, step rendering, events. Imports `describeCut`, `chooseFor`, `evaluateAllocation` from `../../kit/fair.js`. |
| `apps/chores/coach.js` | `computeCoachText(ctx)` (pure) and `getCoachText(ctx)` (the AI seam). |
| `apps/chores/motion.js` | `prefersReducedMotion()`, `countTo`, `flip`, `playCutSequence`, `playCutSound`. |

`coach.js` and `motion.js` are optional splits. If `app.js` stays under about 400 lines, keep them in it.

## Decisions

| Topic | Decision | Reason |
| --- | --- | --- |
| Kit helpers | Add `describeCut`, `evaluateAllocation` and `chooseFor` to the kit. | `cutAndChoose` returns bundles only. Plate numbers, B's totals, envy checks and "B takes plate N" are fairness logic and must not live in the app. |
| B's tap | B may take either plate. `chooseFor(items, splitByA, bPlate)` builds the allocation, `evaluateAllocation` judges it. | B's choice is a real choice. `cutAndChoose` stays the kit's reference for what B is likely to take (via `describeCut.bPlate`, used by the Coach). |
| Drag | Pointer Events for mouse and pen, tap-select for touch and keyboard. | HTML5 drag and drop does not work on touch and its drag ghost cannot be styled for the lift effect. |
| Mascot | One inline `<svg>` moved into the active step's slot. | Gradient ids stay unique. State of its parts carries over. |
| Pointing | `arm-right` rotates about the shoulder (about 214, 312 in the SVG's 360 by 440 viewBox). For Plate 1 (left) the arm group is mirrored with `scale(-1, 1)` about the figure's center axis (x 180). | The mascot's pointing arm only points right. |
| Chop | `body` rotates about the handle base (about 184, 380) and translates down. Pivot set with `transform-origin` in SVG user units (`transform-box: fill-box` avoided, set the origin by `style`). | Reads as a cleaver strike. |
| Cut sound | Web Audio: 120ms white-noise burst through a high-pass filter plus a 90 Hz sine thump with a 150ms decay. | No asset to load or license. |
| Motion engine | CSS transitions and keyframes with classes, JS only for sequencing, count-up and FLIP. | Keeps reduced-motion handling in one CSS block. |
| Icons | Inline SVG for scissors, bulb, arrow, sparkle, check. | No Material Symbols font. |
| Persistence | None. | Simplest. Reload resets. |
| Easing and duration tokens | `--ease-out: cubic-bezier(0.2, 0, 0, 1)`, `--duration-fast: 150ms`, `--duration-base: 240ms`, `--duration-slow: 400ms`. | The mockups' 120ms state change is below the 150ms floor in R9. |

## Tokens (from the mockups' Tailwind config)

```css
:root {
  --color-primary: #F1BF68;          --color-on-primary: #422C00;
  --color-primary-container: #B58938; --color-on-primary-container: #271900;
  --color-secondary: #D2C4B2;
  --color-surface: #1C110B;          --color-on-surface: #F5DED4;
  --color-surface-container-low: #251913;
  --color-surface-container: #291D17;
  --color-surface-container-high: #342721;
  --color-surface-container-highest: #3F322B;
  --color-on-surface-variant: #D2C4B2;
  --color-outline: #9B8F7E;          --color-outline-variant: #4F4538;
  --color-paper: #F6F0E2;            --color-on-paper: #1D1C13;
  --color-paper-dim: #E8E2D4;        --color-on-paper-dim: #49473D;
  --color-paper-outline: #CBC6B9;
  --color-brass: #D3A450;            --color-on-brass: #271900;
  --color-brass-subtle: #5F4100;     --color-on-brass-subtle: #FFDEAA;
  --color-error: #BA1A1A;            --color-on-error: #FFFFFF;

  --space-xs: 4px;  --space-sm: 8px;  --space-md: 16px; --space-lg: 24px;
  --space-xl: 32px; --space-section: 48px; --space-page-margin: 32px;

  --radius-sm: 4px; --radius: 8px; --radius-md: 10px; --radius-lg: 12px;
  --radius-xl: 16px; --radius-full: 9999px;
}
```

Type scale tokens (`--font-size-display-lg: 44px` and so on) mirror the config's `fontSize` map. Fraunces for display and headline, Inter for the rest. The walnut texture is the mockups' `.walnut-grain` gradient stack, rebuilt as one `background-image` rule on the page wrapper using tokens and `rgba()` for the purple and teal glows.

## Chore data

```js
const CHORES = [
  { name: 'Dishes',    note: 'Sink, drying rack, and kitchen counters.' },
  { name: 'Trash',     note: 'Tie bags, sort recycling, and haul to curb.' },
  { name: 'Bathroom',  note: 'Mirror, vanity, shower tile, and toilet.' },
  { name: 'Vacuum',    note: 'Living room rugs, hallway, and entry mat.' },
  { name: 'Laundry',   note: 'Shared towels, bath mats, and dish cloths.' },
  { name: 'Cooking',   note: 'Weeknight shared dinners and prep.' },
  { name: 'Groceries', note: 'Weekly staples list and market run.' },
  { name: 'Mopping',   note: 'Kitchen, bath, and hardwood floors.' },
];
const items = CHORES.map(c => c.name);
```

## State

```js
const state = {
  step: 1,                 // 1..4
  rater: 'A',              // who is rating in step 1
  ratingsA: Array(8).fill(null),
  ratingsB: Array(8).fill(null),
  placement: Array(8).fill(null),   // null | 1 | 2
  selected: null,          // ticket index selected by tap
  chosenPlate: null,       // 1 | 2 after B's tap
  busy: false,             // true during the CUT moment
};
```

`splitByA` is `placement.map(p => p === 1)`. It is built only when every entry is non-null, except for the coach preview (below).

## Kit calls

| When | Call | Used for |
| --- | --- | --- |
| Every placement change | `describeCut(placedItems, placedRatingsA, placedRatingsB, placedSplit)` where the `placed*` arrays hold only placed tickets (data selection, not a decision) | Running totals (`totalsA`), coach figures (`totalsB`, `bPlate`) |
| CUT activated | `describeCut(...)` on all 8 | `totalsB` per plate for Step 3 |
| B taps plate N | `chooseFor(items, splitByA, N)` | `allocation = { A, B }` |
| Step 4 | `evaluateAllocation(items, ratingsA, ratingsB, allocation)` | Loads, envy, headline |

Kit call errors go through one `try/catch` at the step transition (R10.7).

## Coach

```js
// coach.js
export function computeCoachText({ ratingsB, totalsB, bPlate, placedCount }) { /* pure, sync */ }
export async function getCoachText(ctx) {
  return computeCoachText(ctx);   // later: race an AI reword against a timeout, fall back on any failure
}
```

`app.js` calls `computeCoachText` synchronously and renders it. A later AI version renders the computed text first, then calls the reword and swaps only when a non-empty result arrives before a timeout (suggested 2s). It never throws into the UI. Only `getCoachText` changes.

Template: see R7.5 to R7.7. B's two top chores are taken from `ratingsB` by value, ties by list order. This is wording only, not an allocation decision.

## Screen layout (after the mockups)

- **Header (all steps):** brand ("Cleaver", "Fair chore splitting") left, step pill right (brass dot plus label), then `h1` and guidance `p`. On Rate, the logo-size mascot sits left of the brand text.
- **Rate:** 4-column ticket grid, footer bar with the rated summary and "Next" button.
- **Cut:** tray (dashed border, 4-column grid), then a 3-column grid `1fr auto 1fr`: Plate 1, center column (large mascot, "Ready to slice", CUT button), Plate 2. Each plate has a header (dot, name, count), a drop area (wooden-plate inset shadow) and a running-total line. Coach strip is the footer.
- **Choose:** same 3-column grid. Each plate lists tickets with B's rating and has a footer with "Take Plate N". Mascot in the center column.
- **Result:** centered large mascot with sparkle icons, `h1` with the check, support text, two sections side by side (A left, B right) each with a load footer, then "Split again".

## Animation recipes

| Requirement | Technique |
| --- | --- |
| R9.1.1 Rate stagger | `.ticket` has `animation: rise var(--duration-base) var(--ease-out) both`, `animation-delay: calc(var(--i) * 40ms)`. `--i` is set inline from the index. |
| R9.1.2 Score press | `.score[aria-pressed="true"]` gets the brass fill via transition. A `press` keyframe (scale 1, 0.96, 1) runs 150ms through a class added on click. |
| R9.2 Lift and settle | While dragging: `.is-dragging { box-shadow: ...; transform: scale(1.04) }`. On drop, FLIP: measure the first rect, move the node to its target, invert with a transform, play to identity in 240ms. |
| R9.3.1 Count | `countTo(el, from, to, 240)` using `requestAnimationFrame`, writes `"N pts"`. Under reduced motion it writes the final value at once. |
| R9.3.2 Coach crossfade | Two stacked text layers. New text goes into the hidden layer, then layers swap `opacity` over 240ms. Only the live layer is in the `aria-live` region. |
| R4 / R9.4 CUT | `playCutSequence()` adds classes in turn and awaits `transitionend` or a timer: `.mascot--raise` (250ms), `.mascot--chop` (150ms), then at impact `.plates--apart` (300ms, plates translate `-24px` and `+24px` on x) and `.page--shake` (250ms, keyframes of at most 6px). |
| R9.5.1 Hover lift | `.plate:hover, .plate:focus-within { transform: translateY(-6px) }`, transition 240ms. |
| R9.5.2 Point and dim | `.mascot[data-point="1"|"2"]` sets the arm rotation. `.plate.is-dimmed { opacity: .45 }`. |
| R9.6.1 Slide in | `.result-a { animation: from-left 400ms }`, `.result-b { animation: from-right 400ms }`. |
| R9.6.2 Check draw | SVG `path` with `stroke-dasharray` and `stroke-dashoffset` animated from the path length to 0, delayed until the headline fades in. |
| R9.6.3 Hop | `.mascot--hop { animation: hop 400ms var(--ease-out) }` (translateY 0, -16px, 0). |

Reduced motion in CSS:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-delay: 0ms !important;
    animation-iteration-count: 1 !important;
    transition-property: opacity !important;
    transition-duration: 150ms !important;
  }
  .check path { stroke-dashoffset: 0; }
}
```

JS checks `matchMedia('(prefers-reduced-motion: reduce)').matches` at each animation start and skips count-up, FLIP and `playCutSequence` (it crossfades screens instead).

## Cut sequence timing

| Phase | Start | Length |
| --- | --- | --- |
| Raise | 0 | 250 ms |
| Chop (sound starts here) | 250 | 150 ms |
| Impact: plates apart, shake | 400 | 300 ms and 250 ms |
| Hand over to Choose | 700 | crossfade 240 ms, ends by 940 ms |

Total about 950 ms, under the 1200 ms cap in R4.3.

## Testing

The kit helpers carry the fast-check properties (K1, K2, K3 in requirements). The app has no fairness logic to test. Checks for the app:

- A DOM-level test or manual script for the flow: rate 8 and 8, place 8, CUT enabled only at 8 placed, tap the kit's plate, result text.
- Coach text: example tests of `computeCoachText` for no placement, partial, tie and normal cases, plus a check that no output contains an em dash.
- Manual: keyboard-only run, touch run on a phone, reduced-motion on (OS setting) for every step, sound blocked (no `AudioContext`).
