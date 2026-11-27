# Refactor baseline (task 47, R14.1, R14.2)

No source code was changed. Design section 11.2 exists in `design.md` (lines 247 to 267) and its module names are used below.

## 1. Test run

Command: `npx vitest run`, run from the repo root.

| Measure | Result |
| --- | --- |
| Test files | 10 passed (10) |
| Tests | 198 passed (198) |
| Exit code | 0 |
| Matches expected (10 files, 198 tests) | Yes |

This is the reference the refactor must hold. The 198 original tests are not edited.

## 2. Who imports from `app.js` today

No JS file imports any `app.js`. No test imports one. `package.json`, the workflow `test.yml` and `mcp/` do not name one either (searched `.js`, `.html`, `.json`, `.yml`, `.md` outside `node_modules` and `.git`).

The only references are the page entry points:

| File | Reference |
| --- | --- |
| `apps/chores/index.html` line 15 | `<script type="module" src="app.js">` |
| `apps/agents/index.html` line 102 | `<script type="module" src="./app.js">` |
| `apps/_template/index.html` line 54 | `<script type="module" src="app.js">` |

Every `export` in the three files is therefore unused by other files. They are exported by habit, or for tests that do not exist (R14.2: nothing needs re-pointing). Task 53 can drop them or move them with their module.

Exports that exist today:

- `apps/chores/app.js` (13): `rebuildBites`, `state`, `stepLabel`, `renderStepLabel`, `setMascotLabel`, `showStep`, `resetState`, `roommateName`, `turnLine`, `platesLeftText`, `takePlateFor`, `skullTotalText`, `renderOwn`.
- `apps/agents/app.js` (5): `renderNaive`, `renderRight`, `renderHoursTable`, `formatHeadline`, `formatEf1Direction`.
- `apps/_template/app.js`: none.

## 3. `apps/chores/app.js` (1278 lines)

Existing pure modules stay as they are: `bites.js`, `chorelist.js`, `round.js`, `ghost.js`, `coach.js`. `motion.js` is an existing DOM and timing helper module imported by `app.js`. It is not in the 11.2 table, so it stays where it is and is imported by `render.js` and `events.js`.

Each symbol has one home. Where the symbol mixes concerns, the "Split" column says which new function names the other parts become. The split part goes to the module named in brackets.

### 3.1 Imports (re-homed to whichever module uses them)

| Import | Used by |
| --- | --- |
| `plateTotals`, `pickOrder` (`kit/fair.js`) | `state.js` (`cut`), `render.js` (totals) |
| `buildBites` | `state.js` |
| `biteText`, `biteRowLines` | `render.js` |
| `renameBite` | `state.js` |
| `REASONS`, `announce` | `render.js` and `events.js` (texts) |
| `MIN_CHORES`, `MAX_CHORES` | `render.js` |
| `addChore`, `removeChore`, `renameChore` | `state.js` |
| `freshState`, `nextWeekFields` | `state.js` |
| `cutterGhost` | `render.js` |
| `playCutSequence`, `resetCutSequence`, `playCutSound`, `sleep` | `events.js` |
| `reducedMotion`, `flipFrom`, `popIn`, `flyClone`, `attractCoach` | `render.js` |
| `computeCoachText`, `computeHomeCoachText`, `computeStepCoachText` | `render.js` |
| `getCoachText` | `events.js` |

### 3.2 Symbol assignment

| Symbol (line) | Kind | Module | Split (other parts) |
| --- | --- | --- | --- |
| `rebuildBites` (17) | export fn | state.js | none |
| `initialState` (21) | fn | state.js | none |
| `START_STEP` (24) | const | data.js | none |
| `state` (27) | export const | state.js | none |
| `STEP_SECTION_IDS` (30) | const | data.js | none |
| `STEP_SLOT_KEYS` (36) | const | data.js | none |
| `MASCOT_LABEL_READY` (38) | const | data.js | none |
| `$` (40) | const fn | render.js | exported for `events.js` |
| `ROOMMATE_LETTERS` (42) | const | data.js | none |
| `stepLabel` (45) | export fn | render.js | pure string builder, takes args |
| `renderStepLabel` (49) | export fn | render.js | none |
| `setMascotLabel` (54) | export fn | render.js | none |
| `moveMascotToStep` (58) | fn | render.js | none |
| `showStep` (68) | export fn | events.js | `state.setStep(step)` [state.js] sets `state.step`; `renderStep(step)` [render.js] shows and hides sections, label, mascot, calls the step renderer, `animateStepIn`; `events.js` keeps `showStep`: the call order, the `h1` focus and `scheduleHint()` |
| `animateStepIn` (90) | fn | render.js | none |
| `resetState` (99) | export fn | state.js | the `showStep(START_STEP)` call moves to `events.js` |
| `HOME_CHOICES` (106) | const | data.js | none |
| `homeChoice` (107) | let | state.js | UI selection with no DOM, set by `state.setHomeChoice(n)` |
| `roommateName` (109) | export fn | render.js | pure string builder |
| `renderHome` (113) | fn | render.js | takes `homeChoice` as an argument |
| home-body click listener (125) | listener | events.js | calls `state.setHomeChoice`, then `renderHome` |
| `home-confirm` click listener (134) | listener | events.js | `state.confirmRoommates()` [state.js] sets `n` and `cutter` |
| `announceChores` (143) | fn | render.js | the `setTimeout` makes it timed; keep it in `events.js` if the split test flags `setTimeout` in render (see 6.3) |
| `choreEditing` (150) | let | state.js | none |
| `renderChoreEditor` (151) | fn | render.js | its `focus` callback argument is supplied by `events.js` (`render.js` must not call `focus()` itself; it calls the callback) |
| `chipName` (199) | const fn | render.js | none |
| `showChoreError` (200) | fn | render.js | `announceChores` call moves to `events.js` |
| `clearChoreError` (206) | fn | render.js | none |
| chore-add `submit` listener (212) | listener | events.js | `state.addChore(value)` [state.js], then render, then focus |
| chore-add `input` listener (235) | listener | events.js | none |
| chore-list `click` listener (240) | listener | events.js | `state.startChoreEdit(i)`, `state.removeChore(i)` [state.js] |
| `commitChoreRename` (269) | fn | events.js | `state.renameChore(i, value)` [state.js] |
| `cancelChoreRename` (284) | fn | events.js | `state.cancelChoreEdit()` [state.js] |
| chore-list `keydown` listener (289) | listener | events.js | none |
| chore-list `focusout` listener (296) | listener | events.js | none |
| `plural` (303) | const fn | render.js | none |
| `prefersReducedMotion` (304) | const | render.js | alias of `reducedMotion` |
| `tokenMs` (306) | fn | render.js | none |
| `setText` (311) | fn | render.js | none |
| `setBanner` (320) | fn | render.js | none |
| `react` (325) | fn | render.js | timer is DOM class cleanup only |
| `celebrate` (333) | fn | render.js | none |
| `shownTotal` (339) | const | render.js | DOM display cache |
| `countFrames` (340) | const | render.js | none |
| `stopCount` (341) | fn | render.js | none |
| `countTo` (346) | fn | render.js | none |
| `coachSeq` (363) | let | events.js | async ordering token |
| `showCoachText` (365) | fn | render.js | none |
| `coachParts` (378) | fn | render.js | none |
| `updateStepCoach` (383) | fn | events.js | `showCoachText` call stays [render.js]; the `getCoachText` promise and `coachSeq` stay here |
| `HINT_MS` (392) | const | data.js | none |
| `hintTimer` (393) | let | events.js | none |
| `clearHint` (394) | fn | events.js | none |
| `scheduleHint` (399) | fn | events.js | none |
| `NUDGE_IDLE_MS`, `NUDGE_REPEAT_MS`, `NUDGE_MAX` (407 to 409) | const | data.js | none |
| `nudgeTimer`, `nudgeCount` (410, 411) | let | events.js | none |
| `nudgeCoach` (412) | fn | events.js | none |
| `showHint` (419) | fn | events.js | none |
| capture listeners on `document` (423) | listeners | events.js | none |
| `byBite` (426) | const fn | render.js | none |
| `hintTarget` (428) | fn | render.js | reads DOM and state, returns an element |
| `plateCount` (449) | const fn | state.js | pure on state; `render.js` and `events.js` receive or import it |
| `platePlacement` (451) | const fn | state.js | pure on a bite and `plateCount` |
| `SCORES` (457) | const | data.js | none |
| `DRAG_THRESHOLD` (458) | const | data.js | none |
| `RATE_FIRST` (459) | const | data.js | none |
| `drag` (460) | let | events.js | pointer drag session |
| `suppressClick` (461) | let | events.js | none |
| `poppedId` (462) | let | state.js | set by `rate`, read by render; cleared by `startCut` |
| `SKULL_PATH` (463) | const | data.js | the skull SVG markup constant |
| `SVG_NS` (465) | const | data.js | none |
| `skullIcon` (466) | fn | render.js | none |
| `el` (478) | const fn | render.js | none |
| `button` (484) | const fn | render.js | none |
| `makeSkullRow` (490) | fn | render.js | none |
| `makeRow` (507) | fn | render.js | none |
| `renameId` (572) | let | state.js | none |
| `renameField` (573) | fn | render.js | none |
| `startRename` (587) | fn | events.js | `state.startRename(id)` [state.js]; `renderCut`, `select()` of the input |
| `endRename` (593) | fn | events.js | `state.endRename()` [state.js] |
| `commitRename` (597) | fn | events.js | `state.renameBite(id, value)` [state.js] returns `{ ok, reason, old, now }`; error text to render |
| cut-list `keydown` listener (617) | listener | events.js | none |
| cut-list `focusout` listener (624) | listener | events.js | none |
| `makeChip` (629) | fn | render.js | none |
| `buildPlates` (642) | fn | render.js | none |
| `focusKey` (676) | const fn | events.js | reads `document.activeElement` |
| `restoreFocus` (677) | fn | events.js | calls `focus()` |
| `CUT_REASONS` (682) | const | data.js | none |
| `cutBlocker` (689) | fn | state.js | pure |
| `startCut` (695) | fn | events.js | `state.startCut()` [state.js] (`rebuildBites`, `renameId`, `busy`, `poppedId`); `buildPlates`, `renderCut`, status clear [render.js]; `resetCutSequence` stays here |
| `renderCut` (707) | fn | render.js | takes `focus` key as an argument; the `restoreFocus` call moves to `events.js` |
| `rateBite` (778) | fn | events.js | `state.rate(id, score)` [state.js] |
| `setChopped` (785) | async fn | events.js | `state.setChopped(i, value)` [state.js]; FLIP and `popIn` stay [render.js]; the await sequencing and focus stay here |
| `selectBite` (812) | fn | events.js | `state.select(id)` [state.js] |
| `placeBite` (830) | fn | events.js | `state.place(id, plate)` [state.js]; flight and render [render.js] |
| `#step-cut` `click` listener (849) | listener | events.js | none |
| `#step-cut` `keydown` listener (888) | listener | events.js | none |
| `#step-cut` `pointerdown` listener (900) | listener | events.js | none |
| `dropTargetAt` (917) | fn | events.js | pointer hit test |
| `dropValue` (920) | const fn | events.js | none |
| `onDragMove` (921) | fn | events.js | none |
| `markTargets` (954) | fn | render.js | none |
| `onDragUp` (962) | fn | events.js | none |
| `onDragCancel` (967) | fn | events.js | none |
| `endDrag` (971) | fn | events.js | none |
| `cutEls` (998) | const fn | render.js | collects DOM nodes for `motion.js` |
| `runCut` (1006) | async fn | events.js | `state.cut()` [state.js] sets `order` via `pickOrder`; animation sequencing stays here |
| `cut-btn` `click` listener (1029) | listener | events.js | none |
| `turnLine` (1032) | export fn | render.js | pure string builder |
| `platesLeftText` (1035) | export fn | render.js | pure string builder |
| `justTaken` (1038) | let | state.js | set by `takePlate`, read by render |
| `takePlateFor` (1042) | export fn | events.js | `state.takePlate(p)` [state.js] returns `{ ok, picker, finalPlate }`; `renderPick` and `flyToChip` [render.js]; sequencing and focus stay here (design 11.2) |
| `deliverLast` (1069) | async fn | events.js | `state.giveLastPlate(plate)` [state.js] |
| `flyToChip` (1082) | fn | render.js | none |
| `#pick-body` `click` listener (1089) | listener | events.js | none |
| `queueChipText` (1097) | fn | render.js | none |
| `renderPick` (1106) | fn | render.js | none |
| `skullTotalText` (1165) | export fn | render.js | none |
| `ownProgress` (1168) | fn | render.js | none |
| `renderOwn` (1172) | export fn | render.js | none |
| `makeCheck` (1234) | fn | render.js | none |
| `#own-body` `click` listener, next week (1241) | listener | events.js | `state.nextWeek()` [state.js] wraps `nextWeekFields`; `justTaken = null` is part of it |
| `#own-body` `click` listener, agree (1252) | listener | events.js | `state.agree(r)` [state.js]; button text and `celebrate` [render.js] |
| `showKitError` (1267) | fn | render.js | `state.busy = false` and `coachSeq++` and `clearHint()` move to `events.js` (`handleKitError` calls both) |
| `error-restart` `click` listener (1277) | listener | events.js | none |
| `showStep(START_STEP, { moveFocus: false })` (1278) | call | app.js | first render, via `events.js` |

### 3.3 What stays in `app.js`

Only the imports, the first `showStep(START_STEP, { moveFocus: false })` and `bindEvents()` (under 60 lines).

### 3.4 Not needed in `data.js` yet

`apps/chores` has no `data.js`. Task 49 creates it. The sample chore `note` strings named in design 11.2 are not in `app.js`. They are in `round.js` or `bites.js` (pure modules, unchanged). Nothing from them moves.

## 4. `apps/agents/app.js` (506 lines)

`data.js` (`TASKS`, `AGENTS`, `COSTS_PER_AGENT`), `ghosts.js` (`ghostSvg`) and `data.test.js` stay as they are. The kit stays the only place that runs `roundRobin` and the other split functions.

| Symbol (line) | Kind | Module | Split (other parts) |
| --- | --- | --- | --- |
| `$` (3) | const fn | render.js | exported for `events.js` |
| `naiveSplit`, `roundRobin`, `roundRobinPicks`, `evaluateEF1`, `compareSlowest` (8) | let bindings | state.js | assigned by the dynamic `import()` |
| `TASKS`, `AGENTS`, `COSTS_PER_AGENT` (9) | let bindings | state.js | from `data.js`, same dynamic `import()` |
| `ghostSvg` (10) | let binding | render.js | from `ghosts.js`, same dynamic `import()` |
| `importFailed` (11) | let | state.js | none |
| `showKitError` (14) | fn | render.js | none |
| top-level `try { await import(...) }` (24) | statement | state.js | exposes `loadKit()`; `app.js` calls it first and passes a failure to `render.showKitError` |
| `callKit` (33) | fn | state.js | the `showKitError` call becomes a returned error that `events.js` forwards to render |
| `el` (44) | fn | render.js | none |
| `hoursFor` (51) | fn | state.js | lookup in `COSTS_PER_AGENT`, no arithmetic |
| `renderTicket` (57) | fn | render.js | none |
| `renderMeter` (68) | fn | render.js | none |
| `renderAgentRow` (84) | fn | render.js | none |
| `renderNaive` (109) | export fn | render.js | none |
| `renderRight` (123) | export fn | render.js | its `currentState` default argument goes; callers pass state |
| `renderHoursTable` (156) | export fn | render.js | none |
| `buildState` (186) | fn | state.js | wraps kit calls only |
| `currentState` (205) | let | state.js | none |
| `PICK_MS` (209) | const | data.js | none |
| `GAP_MS` (210) | const | data.js | none |
| `NOT_FINISHED_HEADLINE` (214) | const | data.js | none |
| `formatHours` (217) | fn | render.js | pure string builder |
| `formatHeadline` (222) | export fn | render.js | pure string builder |
| `showHeadline` (231) | fn | render.js | none |
| `announceToken` (236) | let | events.js | async ordering token |
| `announce` (239) | fn | events.js | uses `setTimeout`; text write is a render call |
| `clearAnnouncement` (249) | fn | events.js | none |
| `lastPickText` (254) | let | state.js | none |
| `onPickSettled` (256) | fn | events.js | `state.recordPick` [state.js] sets `lastPickText`; `announce` stays here |
| `onFinished` (262) | fn | events.js | none |
| `formatEf1Direction` (276) | export fn | render.js | pure string builder |
| `renderBadge` (280) | fn | render.js | none |
| `showBadges` (310) | fn | render.js | none |
| `hideBadges` (318) | fn | render.js | none |
| `onReset` (325) | fn | events.js | none |
| `player` (332) | const | state.js | `{ run, timers, phase }`; `timers` hold timer ids, no DOM |
| `prefersReducedMotion` (334) | fn | render.js | none |
| `schedule` (338) | fn | events.js | uses `setTimeout` |
| `cancelRun` (346) | fn | events.js | none |
| `setControls` (355) | fn | render.js | none |
| `moveFocusTo` (363) | fn | events.js | calls `focus()` |
| `setCounter` (369) | fn | render.js | none |
| `loadsByAgent` (373) | fn | render.js | reads DOM rows |
| `direction` (381) | fn | render.js | pure helper for the hop; no sums of costs |
| `playPick` (387) | fn | events.js | DOM motion stays in `render.js` helpers |
| `finish` (436) | fn | events.js | none |
| `deal` (444) | fn | events.js | none |
| `skip` (469) | fn | events.js | none |
| `replay` (476) | fn | events.js | none |
| `init` (492) | fn | events.js | listeners become `bindEvents()`; first render stays in `app.js` |
| `init()` call (506) | call | app.js | none |

Check for task 54: `direction` (lines 381 to 384) is a threshold on a pixel delta, not fairness maths. No symbol here runs `roundRobin` or sums costs. `buildState` only calls the kit.

## 5. `apps/_template/app.js` (112 lines)

| Symbol (line) | Kind | Module | Split (other parts) |
| --- | --- | --- | --- |
| imports `plateTotals`, `pickOrder`, `cutterEnvies`, `nextCutter` (1) | import | state.js | `render()` also reads the results, so it receives them as arguments |
| `CUTTER` (3) | const | data.js | none |
| `$` (5) | const fn | render.js | exported for `events.js` |
| `items` (6) | let | state.js | none |
| `n` (7) | let | state.js | none |
| `ratings` (8) | let | state.js | none |
| `plateOf` (9) | let | state.js | none |
| `picks` (10) | let | state.js | none |
| `option` (12) | fn | render.js | none |
| `select` (19) | fn | render.js | the `addEventListener('change')` call moves to `events.js`; `select` takes no callback and returns the element |
| `setup` (27) | fn | events.js | `state.setup(text, people)` [state.js] parses items and fills `items`, `n`, `ratings`, `plateOf`, `picks`; `renderRows`, `renderPicks` [render.js] build the DOM; `preventDefault` and the change listeners stay here |
| `render` (96) | fn | render.js | takes state as an argument; kit calls (`plateTotals`, `cutterEnvies`, `nextCutter`) move to `state.js` as `derive()` returning totals, `taken`, `cutterPlate`, `envies`, `nextCutter` |
| `$('setup')` submit listener (112) | listener | events.js | none |

Data text strings in the template (`'Pick order: ...'`, `'The cut was fair.'` and the like) are inline and short. They stay in `render.js` as format functions. They are not constants.

## 6. Notes for the split tasks (48 to 55)

1. **Mixed functions.** The ones that need a real split are `showStep`, `startCut`, `takePlateFor`, `deliverLast`, `setChopped`, `placeBite`, `runCut`, `commitRename`, `commitChoreRename`, `showKitError`, and the two `#own-body` handlers (chores); `callKit`, `onPickSettled` (agents); `setup`, `render`, `select` (template).
2. **State holding UI selection.** `homeChoice`, `choreEditing`, `renameId`, `poppedId` and `justTaken` have no DOM but are UI-only. They go to `state.js` so `render.js` can read them as arguments. None is persisted.
3. **Timers in `render.js`.** `react` (class cleanup), `announceChores` (30 ms delay) and `countTo` (`requestAnimationFrame`) use timers or frames. Design 11.2 forbids timers in `state.js` and `focus()` in `render.js`, not timers in `render.js`. The task 48 pure-module check lists `state.js` and not `render.js`, so this is allowed. If you want `render.js` timer-free, move `announceChores` to `events.js`.
4. **Pure text builders** (`stepLabel`, `roommateName`, `turnLine`, `platesLeftText`, `skullTotalText`, `formatHours`, `formatHeadline`, `formatEf1Direction`) are assigned to `render.js`. They take arguments and read no DOM. They could instead sit in a pure module. The table in 11.2 has no home for them, so `render.js` is the minimal choice.
5. **`$` helper.** It is defined once in `render.js`. `events.js` imports it. `state.js` and the pure modules must not use it.
6. **Agents top-level `await import(...)`.** It exists so a failed kit import shows the fallback instead of a blank page. `loadKit()` in `state.js` must keep that behavior, with the `showKitError` call made by `app.js`.
7. **Initial state.** `export const state = initialState()` (chores line 27) is built at import. It stays in `state.js` and needs no DOM.
