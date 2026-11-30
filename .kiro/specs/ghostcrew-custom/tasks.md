# Implementation Plan: Ghost Crew Custom Tables

## Overview

Make the "Estimated hours per task" table in `apps/agents` editable and add a Cost_Row under the Headline. The Sample stays the default on load. Work goes bottom-up: the Kit function `totalCost` first, then the pure modules (`data.js`, `crew.js`, `format.js`, `ghosts.js`, `state.js`), a checkpoint, then `render.js`, `events.js`, wiring, markup and styles, then the separation guard and the final run. Every split, total and fairness figure comes from `/kit`. Each file keeps one concern (design, "Files and concerns").

## Tasks

- [x] 1. Kit: add `totalCost(items, costsPerAgent, bundles)` to `kit/fair.js`
  - [x] 1.1 Implement `totalCost` returning `{ perAgent, total }` per the design section "totalCost signature". Mirror the `evaluateEF1` validation exactly: same checks, same order, same error classes and messages (the 12-row table), reusing the shared `checkRatings` helper for the cost rows. `perAgent[a]` is the sum of `costsPerAgent[a][items.indexOf(item)]` over `bundles[a]`, and `total` is the sum of `perAgent`. Add it beside the existing exports. Do not change any existing Kit function _Requirements: 11.1, 11.2, 11.3, 11.7, 13.1, 17.6_
  - [x] 1.2 Add one `describe('totalCost', ...)` block to `kit/fair.test.js` and add `totalCost` to its import line. Example tests: a known small case with hand-computed `perAgent` and `total`; every bundle empty gives zeros and a total of 0; `total` equals the sum of `perAgent`; every row of the validation table throws the listed class and message _Requirements: 11.2, 11.3, 11.4, 11.6_
  - [x] 1.3 Property 1: totalCost sums agent costs per bundle (fast-check: `perAgent[i]` equals the sum of that agent's costs over its bundle, `total` equals the sum of `perAgent`) _Requirements: 11.2, 11.6_
  - [x] 1.4 Property 2: Empty bundles give zeros (generator that only produces empty bundles) _Requirements: 11.4, 11.6_
  - [x] 1.5 Property 3: totalCost is reorder-invariant (permute cost rows and bundles together, `total` is unchanged and `perAgent` is permuted the same way) _Requirements: 11.5, 11.6_
  - [x] 1.6 Property 4: totalCost rejects malformed input like evaluateEF1 (same error class and message as `evaluateEF1` for non-array arguments, wrong row counts or lengths, bad costs, foreign items, wrong bundle count) _Requirements: 11.3, 11.6_
  - [x] 1.7 Run `npx vitest run kit` and confirm `git diff` on `kit/` shows only additions: `totalCost` and its tests _Requirements: 11.7, 17.6_

- [x] 2. MCP decision: inspect `mcp/server.js` and `mcp/server.test.js`
  - [x] 2.1 Read how `round_robin` and `auto_fill_plates` are registered (shape, strict input schema, description constant, `registerX(server)`, `makeHandler`, `createServer()` call, test shape). Decide whether `total_cost` is one small tested addition in the same style. The design expects yes. If any part is not small (for example the bundles schema needs more than a schema and a handler), skip the tool, leave `mcp/` unchanged and record the reason for the final report _Requirements: 12.1, 12.2_
  - [x] 2.2 If exposed: add `TOTAL_COST_DESCRIPTION`, a strict input schema reusing the existing items and costs schemas plus a new bundles schema (one array per agent, every item exactly once), and `registerTotalCost(server)`. The handler only calls `totalCost`, no summing in `server.js`. Add one call in `createServer()` _Requirements: 12.1, 13.1_
  - [x] 2.3 If exposed: update the tool-listing test in `mcp/server.test.js`, add one real call asserting `{ perAgent, total }` and one invalid-input case with an `errorResult`-shaped response. Run `npx vitest run mcp`. Do not edit `.kiro/settings/mcp.json` _Requirements: 12.1_

- [x] 3. Update `apps/agents/data.js` (constants only, no functions, no editable state)
  - [x] 3.1 Keep the Sample (`TASKS`, `AGENTS`, `COSTS_PER_AGENT`) unchanged. Add `TASK_MIN = 2`, `TASK_MAX = 12`, `AGENT_MIN = 2`, `AGENT_MAX = 4`, `HOUR_MIN = 0`, `HOUR_MAX = 99`, `HOUR_STEP = 0.5`, `DEFAULT_AGENT_NAMES` (Pixel, Sage, Bolt, Echo) and `DEFAULT_HOUR = 4` _Requirements: 1.1, 1.4, 3.1, 4.7, 5.6, 14.1_
  - [x] 3.2 Add the text constants: the original guidance line and "Simulated" label (moved here if they are in markup today), the edited guidance line "Your tasks, split fairly between your agents.", the edited label "Your estimates", the field messages ("Enter a name.", "Already used. Use a different task name.", "Enter a number from 0 to 99, in steps of 0.5."), the count reasons ("Limit: 12 tasks.", "Keep at least 2 tasks.") and the Deal reason "Fix the highlighted fields to deal.". No "demo" and no mention of a fallback in any string _Requirements: 8.4, 8.6, 9.1, 9.2, 4.5, 4.6, 17.3, 17.4_
  - [x] 3.3 Update `apps/agents/data.test.js` only if the constants change what it asserts. Keep every existing assertion about the Sample _Requirements: 1.1, 1.4_

- [x] 4. Add `apps/agents/crew.js` (pure, no DOM or browser API, no top-level mutable state)
  - [x] 4.1 Define the `CrewData` shape `{ tasks, agents, hours }` with `hours[a][t]` (a `string` entry is an in-progress invalid value). Add `createCrewData()` and `resetToSample()` (both build a fresh copy of the Sample), `setTaskName`, `setAgentName`, `setHour`, each returning a new value and never mutating the argument _Requirements: 1.1, 2.3, 2.4, 3.2, 6.2, 14.2_
  - [x] 4.2 Add `addTask(crew)` (unique default task name, `DEFAULT_HOUR` for every agent, no-op at 12), `removeTask(crew, index)` (no-op at 2) and `setAgentCount(crew, count)` (grow with unique default names and `DEFAULT_HOUR` for every task, shrink from the end) _Requirements: 4.2, 4.4, 4.7, 5.2, 5.3, 5.4, 5.6_
  - [x] 4.3 Add `isEdited(crew)` (false while `crew` equals the Sample in names, counts and hours) and `validateCrewData(crew)` returning `{ valid, fieldMessages: { taskNames, agentNames, hours }, countMessages: { tasks, agents } }`. Rules: empty name after trimming, duplicate task names ignoring case and spaces (message on each duplicate), hour must be a finite number from 0 to 99 and a multiple of 0.5, task count 2 to 12, agent count 2 to 4. Messages are the fixed plain-language strings from `data.js`, never raw error text _Requirements: 3.3, 4.7, 5.6, 8.1, 8.2, 8.3, 8.8, 9.3_
  - [x] 4.4 Add `apps/agents/crew.test.js` (unit tests, no DOM, no Kit): empty task and agent names, duplicate task names with different case and spaces, hours of -0.5, 0, 99, 99.5, 0.25, empty and non-numeric, task counts 1, 2, 12 and 13, agent counts 1, 2, 4 and 5, `resetToSample()` equals the Sample, `isEdited` false after create and reset and true after any single change, `addTask`, `removeTask` and `setAgentCount` give the right row and column counts and unique default names, no mutation of the argument _Requirements: 15.1, 15.2_
  - [x] 4.5 Add `apps/agents/crew-ef1.test.js`. Property 5: Edited tables satisfy EF1 (fast-check: for any valid table with 2 to 12 tasks, 2 to 4 agents and hours from 0 to 99 in 0.5 steps, `evaluateEF1(tasks, hours, roundRobin(tasks, hours))` passes for every agent pair, using only Kit calls) _Requirements: 15.4, 13.1_

- [x] 5. Add `apps/agents/format.js` (pure functions from numbers to strings)
  - [x] 5.1 Add `formatHours(value)` (one decimal via `toFixed(1)`, then " h", for example "41.0 h"), `costRowLines(cost, compare)` returning `{ total, slowest }` and `costRowAnnouncement(headline, lines)`. Line 1 is `Total agent-hours: naive X h, fair Y h`, with ` (Z h less)` appended only when the unrounded fair total is lower than the naive total. Line 2 is `Slowest agent finishes: naive A h, fair B h` from `compare.baselineFinish` and `compare.fairFinish`. X and Y come from `cost.naive.total` and `cost.fair.total`. Rounding is for display only, and no hour is added, sorted or compared here beyond the display comparison the design states. The announcement is `<headline> <total line>. <slowest line>.` _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 16.5_
  - [x] 5.2 Add `apps/agents/format.test.js`: the "Z h less" case, the equal case (no "less" or "more" wording), the fair-greater case (no "less" or "more" wording), one-decimal rounding (`41.0 h`, `12.5 h`), the exact announcement string, and no mention of money or "demo" in any output _Requirements: 10.3, 10.4, 10.7, 10.8, 17.3_
  - [x] 5.3 In the same test file, add the unedited-Sample check: call `totalCost` and `compareSlowest` from the Kit on the Sample (`naiveSplit` and `roundRobin` bundles) and assert the lines equal "Total agent-hours: naive 41.0 h, fair 26.0 h (15.0 h less)" and "Slowest agent finishes: naive 18.0 h, fair 11.0 h". If the Kit returns other numbers, report the real ones instead of editing the expected text to match _Requirements: 10.10, 15.3_

- [x] 6. Update `ghosts.js` and `state.js`
  - [x] 6.1 `ghosts.js`: grow the role labels, accents and arm sides from 3 to 4 entries so `ghostSvg(3)` and `ghostLabel(3)` work. Markup only, no DOM access, no fairness logic _Requirements: 5.5, 17.1_
  - [x] 6.2 `state.js`: add `totalCost` to the Kit handles and a `ui.crew` field. Change `buildState()` to read tasks, agents and hours from `ui.crew`, call `naiveSplit`, `roundRobin`, `roundRobinPicks`, `evaluateEF1`, `compareSlowest` and `totalCost` (for both bundle sets) inside the existing `callKit` wrapper, and return `cost: { naive, fair }` with the rest of the current result shape. `state.js` stays free of DOM references _Requirements: 7.5, 10.6, 13.1, 13.2, 13.3, 14.2_
  - [x] 6.3 Keep an example test that `buildState()` on `createCrewData()` returns `cost.naive.total`, `cost.fair.total` and `compare` equal to direct Kit calls on the Sample, and that the 4th agent's ghost label exists _Requirements: 5.5, 10.10, 15.3_

- [x] 7. Checkpoint: run `npx vitest run kit apps/agents` and confirm the Kit suite, `crew`, `crew-ef1`, `format`, `data` and the existing separation tests are green. Fix any failure before starting the DOM work _Requirements: 15.5_

- [x] 8. Update `apps/agents/render.js` (builds DOM only: no listeners, no import of `events.js`, no top-level mutable state)
  - [x] 8.1 `renderHoursTable(crew, validation)`: task names as text inputs in the task cells, agent names as text inputs in the column headers, hours as number inputs with `min="0"`, `max="99"`, `step="0.5"`. Every input has a visible label or accessible name _Requirements: 2.1, 2.2, 3.1, 16.1_
  - [x] 8.2 Add the "×" button in every task row with the accessible name "Remove <task>" (current name). Add the "+ Add task" button under the table. At 12 tasks disable Add and show "Limit: 12 tasks."; at 2 tasks disable every remove button and show "Keep at least 2 tasks." (disabled state shown as text as well as color) _Requirements: 4.1, 4.3, 4.5, 4.6_
  - [x] 8.3 Inline field messages from `validateCrewData`: a message element linked with `aria-describedby`, `aria-invalid="true"` on the field, removed when valid. Messages use only the fixed texts _Requirements: 8.4, 8.5, 8.7, 8.8_
  - [x] 8.4 `renderAgentCountControl(count)`: segmented control with 2, 3 and 4 agents, the current one marked for assistive technology (`aria-pressed`), styled like the chores "Who's home" buttons. Render the 4th ghost with `ghosts.js` when there are four agents _Requirements: 5.1, 5.5, 5.7_
  - [x] 8.5 "Reset to sample" button near the table; `setDealEnabled(valid, reason)` for the Deal button with the reason text next to it; `renderCostRow(cost, compare)` writing the two strings from `format.js` into `#cost-row` directly under the Headline; `clearCostRow()` _Requirements: 6.1, 8.6, 10.1, 10.9_
  - [x] 8.6 `setGuidanceText(edited)`: in Edited_State show "Your tasks, split fairly between your agents." and change the "Simulated" labels to "Your estimates", and update the table and column captions so none claims the data is the sample. When the data equals the Sample again, restore the original guidance line, labels and captions. Make every task and agent name in the columns, the pool, the EF1 badges, the Headline and the Live_Region text come from the current `Crew_Data` _Requirements: 2.5, 9.1, 9.2, 9.3, 9.4, 1.3_
  - [x] 8.7 Add or extend `apps/agents/render.test.js`: the Cost_Row text equals `format.js` output for the Sample and for one edited case; field messages and `aria-invalid`/`aria-describedby` appear and disappear; "Remove <task>" names follow renames; Add and remove disabled at the limits _Requirements: 15.3, 8.4, 8.5, 4.3_

- [x] 9. Update `apps/agents/events.js` (listeners and sequencing only: no markup beyond calling `render.js`, no fairness maths, no top-level mutable state)
  - [x] 9.1 Add one delegated listener set for the table (input and change on names and hours), "+ Add task", remove buttons, the agent-count control and "Reset to sample". Each calls a `crew.js` function to build the next value and passes it to one `onCrewChanged(next)` path _Requirements: 2.3, 2.4, 3.2, 4.2, 4.4, 5.2, 6.2, 16.2_
  - [x] 9.2 `onCrewChanged`: stop any running Deal, store `ui.crew`, validate, re-render the table, guidance and agent-count control, set the Headline to the Start_Headline, clear both columns, the EF1 badges, the pick counter and the Cost_Row, and update the Deal button state. Reset takes the same path _Requirements: 6.3, 7.1, 7.2, 7.3, 9.9, 10.9_
  - [x] 9.3 While any field is invalid, call no Kit function on the data (skip `buildState()`) and keep Deal disabled with its reason. When every field becomes valid, call `buildState()`, enable Deal and show the Kit error element only if a Kit call throws (columns hidden) _Requirements: 8.6, 8.7, 8.9, 13.3_
  - [x] 9.4 Deal runs on the edited `Crew_Data`. When it finishes, call `renderCostRow(state.cost, state.compare)` and make exactly one `announce(...)` call with the headline plus the Cost_Row text. Announce the new count once after a task is added or removed and after an agent-count change _Requirements: 7.4, 7.5, 10.1, 10.10, 16.5, 16.6_
  - [x] 9.5 Focus management: after removing a row, move focus to a control that remains in the table (the next row's name input, else the previous, else "+ Add task"). Keep keyboard access for add, remove, agent count, reset and deal. Skip row and Deal movement animations when the system requests reduced motion _Requirements: 16.2, 16.7, 16.9_

- [x] 10. Update `app.js`, `index.html` and `styles.css`
  - [x] 10.1 `app.js`: only wiring. Set `ui.crew = createCrewData()`, make the first render calls (table, agent-count control, guidance text, Start_Headline) and call `bindEvents()`. Stay under the line cap in `separation.test.js`, no new logic, and at most the one allowed `document.` call _Requirements: 1.1, 1.2, 14.5_
  - [x] 10.2 `index.html`: static markup only. Add a `role="group"` container for the agent-count control, a container for the table's Add button and message, the "Reset to sample" button, a `<div id="cost-row">` under the Headline support text, and a place for the Deal reason. Keep every existing id. No "demo" and no mention of a fallback in text _Requirements: 5.1, 6.1, 10.1, 14.1, 17.3, 17.4_
  - [x] 10.3 `styles.css`: add classes for `.hours-table input`, `.field-message`, `.agent-count`, `.task-remove-btn`, `.cost-row` using existing tokens only (no new colors or spacing values). Every control at least 44px by 44px, the existing visible focus ring, error and disabled states shown as text as well as color, the existing `prefers-reduced-motion` block extended to the new rows. At 360px the page has no horizontal scroll and the Hours_Table scrolls sideways inside its own box _Requirements: 16.3, 16.4, 16.7, 16.8, 17.1_

- [x] 11. Update `apps/agents/separation.test.js`
  - [x] 11.1 Add `crew.js` and `format.js` to the `PURE` list (banned browser API tokens, plain-Node import). Keep the scanning logic unchanged. Confirm `render.js` has no `addEventListener` and does not import `events.js`, `events.js` and `render.js` have no top-level state object, `app.js` is under the cap, and no file imports `app.js` _Requirements: 14.2, 14.3, 14.4, 14.5, 14.6_
  - [x] 11.2 Grep `apps/agents` for leftovers: the word "demo", the word "fallback" in UI text, fairness maths (sums, sorting, comparing hours) outside the "is-min" row highlight and display rounding, em dashes in UI text, and any `kit` import other than the listed functions _Requirements: 13.1, 13.2, 17.3, 17.4_

- [x] 12. Final run and report
  - [x] 12.1 Check on a local static server: keyboard-only edit of every field type, add, remove, agent count 2, 3 and 4, reset, Deal; any edit clears the result; invalid input disables Deal with the reason; reduced motion on; widths 360px, 768px and 1280px; 44px targets; focus ring; focus after remove; the Live_Region announces once per finished Deal. Confirm the unedited page looks and reads as before _Requirements: 1.1, 1.2, 1.3, 7.1, 7.2, 7.3, 8.6, 16.2, 16.3, 16.4, 16.7, 16.8, 16.9_
  - [x] 12.2 Run `npx vitest run` and confirm every suite is green. Confirm `git status` shows no change in `apps/chores`, `bench` and no change in `kit/` beyond `totalCost` and its tests, and that nothing was committed _Requirements: 15.5, 17.5, 17.6, 17.7_
  - [x] 12.3 Write the final report: the files changed, the test count from `npx vitest run`, the Cost_Row numbers for the unedited Sample (expected naive 41.0 h, fair 26.0 h, 15.0 h less; slowest naive 18.0 h, fair 11.0 h, taken from the real run), the MCP decision with its reason, and anything not done _Requirements: 17.8, 12.2_

## Notes

- Do not touch `apps/chores` or `bench/`.
- In `kit/`, add only `totalCost` and its tests. Every existing Kit function and test stays unchanged.
- All splitting, totals and fairness checks go through `/kit` only: `naiveSplit`, `roundRobin`, `roundRobinPicks`, `evaluateEF1`, `compareSlowest` and `totalCost`. The app's own hour arithmetic is limited to the "is-min" row highlight and display rounding.
- No new dependencies. Use the existing `fast-check` and `vitest`.
- Never use the word "demo" in UI text, identifiers or comments.
- Do not mention a fallback in any UI text.
- Do not commit. Leave all changes in the working tree.
- Each file keeps one concern: `data.js` constants, `crew.js` and `format.js` and `state.js` pure logic, `ghosts.js` and `render.js` DOM building, `events.js` listeners, `app.js` wiring. `separation.test.js` enforces this.
- Invalid edits are stored as typed so the visitor sees what they entered. `buildState()` runs only on valid data, so the Kit always receives clean `number[][]`.
- The MCP tool is optional (Requirement 12). Task 2 decides, and the final report records the decision.
- Property numbers follow the design: Properties 1 to 4 are Kit properties for `totalCost`, Property 5 is the app-level EF1 property.
- Task order: Kit and MCP (1, 2), pure modules (3 to 6), checkpoint (7), DOM and wiring (8 to 10), guard and final run (11, 12).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "3.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5", "1.6", "2.1", "3.2", "4.1"] },
    { "id": 2, "tasks": ["1.7", "2.2", "3.3", "4.2", "5.1", "6.1"] },
    { "id": 3, "tasks": ["2.3", "4.3", "5.2", "5.3", "6.2"] },
    { "id": 4, "tasks": ["4.4", "4.5", "6.3"] },
    { "id": 5, "tasks": ["7"] },
    { "id": 6, "tasks": ["8.1"] },
    { "id": 7, "tasks": ["8.2", "8.3", "8.4", "8.5", "8.6"] },
    { "id": 8, "tasks": ["8.7"] },
    { "id": 9, "tasks": ["9.1"] },
    { "id": 10, "tasks": ["9.2"] },
    { "id": 11, "tasks": ["9.3", "9.4", "9.5"] },
    { "id": 12, "tasks": ["10.1", "10.2", "10.3"] },
    { "id": 13, "tasks": ["11.1", "11.2"] },
    { "id": 14, "tasks": ["12.1"] },
    { "id": 15, "tasks": ["12.2"] },
    { "id": 16, "tasks": ["12.3"] }
  ]
}
```
