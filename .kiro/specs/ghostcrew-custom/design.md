# Design Document

## Overview

Ghost Crew (apps/agents) today shows a fixed sample: nine tasks, three agents, naive split versus round robin fair split. This feature makes the "Estimated hours per task" table editable: a visitor can rename tasks and agents, change hours, add or remove tasks (2-12), and choose 2-4 agents. The sample stays the on-load default, so nothing visually changes until the visitor edits something.

Two new user-facing pieces come out of this:

- **An editable Hours_Table** with inline validation, an agent-count control, add/remove task rows, and a reset button.
- **A Cost_Row** under the Headline, shown after a Deal finishes, reporting total agent-hours and slowest-agent finish for both splits, computed only by Kit functions (`totalCost`, `compareSlowest`).

One new pure function is added to the Kit: `totalCost(items, costsPerAgent, bundles)`. It is additive — no existing Kit export, signature, or test changes.

The data flow stays one-directional: `crew.js` (new) owns the editable `Crew_Data` and validation, `render.js` builds DOM from it plus Kit results, `events.js` wires listeners and calls `crew.js` + Kit, `app.js` wires the three together. `data.js` stops being imported for mutable state and holds only the Sample and limits.

## Files and concerns

Every file changed or added, with exactly one concern each. Allowed concerns: data, pure state/validation, DOM building, listeners, wiring, tests, markup, styles.

| File | Status | Concern | Does not mix concerns because |
|---|---|---|---|
| `apps/agents/data.js` | changed | data | Holds only the Sample and limit constants. No functions, no DOM, no mutable state. |
| `apps/agents/crew.js` | new | pure state/validation | Exports pure functions over a `CrewData` value. No browser API, no top-level mutable object, no markup. |
| `apps/agents/format.js` | new | pure state/validation (text formatting of numbers into Cost_Row strings) | Pure functions from numbers to strings. No DOM, no listeners, no state. |
| `apps/agents/state.js` | changed | pure state/validation | Still only kit handles, the `ui` flags and `buildState`. The only edit reads `ui.crew` and calls `kit.totalCost`. No DOM reference. |
| `apps/agents/ghosts.js` | changed | DOM building | Returns markup strings only. The edit adds one entry to each label/accent array. |
| `apps/agents/render.js` | changed | DOM building | New functions create or update elements and call `format.js` for text. None attaches a listener, imports `events.js`, or holds module-level mutable state. |
| `apps/agents/events.js` | changed | listeners | New listeners call `crew.js`, `state.js` and `render.js`. It builds no markup, computes no splits, and holds no top-level mutable state. |
| `apps/agents/app.js` | changed | wiring | Only sequences `createCrewData()`, the first render calls and `bindEvents()`. No branching logic. |
| `apps/agents/index.html` | changed | markup | Empty containers and static buttons only. All dynamic content is injected by `render.js`. |
| `apps/agents/styles.css` | changed | styles | New classes reuse existing tokens. No behavior or markup decisions. |
| `apps/agents/separation.test.js` | changed | tests | Only adds `crew.js` and `format.js` to its `PURE` list. Its scanning logic is unchanged. |
| `apps/agents/crew.test.js` | new | tests | Exercises `crew.js` only. No DOM, no Kit. |
| `apps/agents/crew-ef1.test.js` | new | tests | Exercises Kit `roundRobin`/`evaluateEF1` on `crew.js`-shaped data. No rendering. |
| `apps/agents/format.test.js` | new | tests | Exercises `format.js` strings only. No DOM. |
| `apps/agents/render.test.js` | new or extended | tests | Checks DOM output of `render.js` against Kit results. No fairness math of its own. |
| `kit/fair.js` | changed | pure fairness logic (Kit) | `totalCost` is one pure function added beside the existing exports. No existing export changes. |
| `kit/fair.test.js` | changed | tests | One new `describe('totalCost', ...)` block. Existing blocks untouched. |
| `mcp/server.js` | changed (if R12.1 holds) | wiring | `registerTotalCost` only declares a schema and calls the Kit. No fairness math. |
| `mcp/server.test.js` | changed (if R12.1 holds) | tests | New tests for the `total_cost` tool only. |

How `apps/agents/separation.test.js` enforces this:

- Every file in its `PURE` list (`data.js`, `state.js`, `ghosts.js`, plus the new `crew.js` and `format.js`) is scanned for banned browser API tokens (`document`, `window`, `localStorage`, and similar) and imported in plain Node. A DOM reference or a browser-only import fails the test.
- `render.js` must contain no `addEventListener` and must not import `events.js`.
- `events.js` and `render.js` must have no top-level `let` or state object.
- `app.js` must stay under `APP_MAX_LINES` (60) and contain at most one `document.` call, which keeps it wiring only.

Verification command: `npx vitest run apps/agents/separation.test.js`.

## totalCost signature

Added to `kit/fair.js`, exported beside the existing functions:

```js
/**
 * Total hours each agent works under a split, and the sum over all agents.
 * Validates like `evaluateEF1`.
 *
 * @param {Array} items the tasks, each appearing in exactly one bundle
 * @param {number[][]} costsPerAgent one row per agent; costsPerAgent[a][i] is agent a's hours for items[i]
 * @param {Array<Array>} bundles one bundle per agent; bundles[a] holds the items assigned to agent a
 * @returns {{perAgent: number[], total: number}} perAgent[a] = sum of costsPerAgent[a][items.indexOf(item)] over bundles[a]; total = sum of perAgent
 */
export function totalCost(items, costsPerAgent, bundles)
// -> { perAgent: number[], total: number }
```

Parameter meanings:

- `items`: the task list. Items are matched to cost columns by `items.indexOf(item)`, as in `evaluateEF1`.
- `costsPerAgent`: `agents × items.length` matrix of finite numbers `>= 0`.
- `bundles`: one array per agent. Together the bundles hold every item exactly once.

Validation: `evaluateEF1` in `kit/fair.js` throws both `TypeError` and `RangeError`, so `totalCost` mirrors it exactly, using the same checks in the same order and the same messages (shared `checkRatings` helper for the cost rows):

| Order | Condition | Error | Message |
|---|---|---|---|
| 1 | `items` is not an array | `TypeError` | `items must be an array` |
| 2 | `costsPerAgent` is not an array | `TypeError` | `costsPerAgent must be an array` |
| 3 | `bundles` is not an array | `TypeError` | `bundles must be an array` |
| 4 | `costsPerAgent.length === 0` | `RangeError` | `costsPerAgent must have at least one agent` |
| 5 | a cost row is not an array | `TypeError` | `costsPerAgent[a] must be an array` |
| 6 | a cost row length differs from `items.length` | `RangeError` | `costsPerAgent[a] must have the same length as items` |
| 7 | a cost is not a finite number, or is negative | `RangeError` | `costsPerAgent[a] must contain finite numbers >= 0` |
| 8 | `bundles.length !== costsPerAgent.length` | `RangeError` | `bundles must hold exactly one array per agent` |
| 9 | `bundles[a]` is not an array | `RangeError` | `bundles[a] must be an array` |
| 10 | a bundle holds an item not in `items` | `RangeError` | `bundles hold an item that is not in items` |
| 11 | an item appears in more than one bundle, or twice | `RangeError` | `bundles must hold every item exactly once` |
| 12 | some item is in no bundle | `RangeError` | `bundles must hold every item exactly once` |

(`a` is the row or bundle index in the message, as in `evaluateEF1`.) Because the user's requirement is to validate the same way `evaluateEF1` does, `TypeError` is used for wrong types and `RangeError` for wrong values, exactly as `evaluateEF1` does. The Kit tests assert both the error class and the message for each row of this table.

## Cost_Row text format

The Cost_Row has two lines. These are the exact literal strings, where `X`, `Y`, `Z`, `A`, `B` are numbers formatted as described below.

Line 1: `Total agent-hours: naive X h, fair Y h`

- When Y < X, append exactly ` (Z h less)` with a leading space, where Z = X − Y. Full line: `Total agent-hours: naive X h, fair Y h (Z h less)`.
- When Y equals X, or Y > X, append nothing. No "less" or "more" wording appears.

Line 2: `Slowest agent finishes: naive A h, fair B h`

- A is `compare.baselineFinish` and B is `compare.fairFinish`. Nothing is appended.
- X is `cost.naive.total` and Y is `cost.fair.total`, both from `totalCost`.

Rounding rule (one rule, applied to every number in both lines, including Z):

- Display only. The comparison Y < X uses the unrounded values. No rounded value is stored or passed back to the Kit.
- Every number is shown with exactly one decimal, via `value.toFixed(1)`. Trailing `.0` is kept: `41.0 h`, never `41 h`.
- Hours are multiples of 0.5, so sums are exact in floating point and `toFixed(1)` never produces a surprising digit.

Where the formatting lives: a new pure module `apps/agents/format.js` (not `render.js`):

```js
export function formatHours(value)                 // 41 -> "41.0 h"
export function costRowLines(cost, compare)        // -> { total: string, slowest: string }
export function costRowAnnouncement(headline, lines) // -> string
```

`render.js`'s `renderCostRow(cost, compare)` calls `costRowLines` and writes the two strings into `#cost-row`. It builds no text itself.

Live-region announcement: one call to the existing `announce(...)` per finished Deal, with the text `<headline text> <total line>. <slowest line>.` The headline text is the same string already shown in the Headline. The Cost_Row is not announced separately, so the Live_Region updates once.

Worked examples:

| Case | Line 1 | Line 2 |
|---|---|---|
| Unedited sample (naive total 41, fair total 26; slowest naive 18, fair 11) | `Total agent-hours: naive 41.0 h, fair 26.0 h (15.0 h less)` | `Slowest agent finishes: naive 18.0 h, fair 11.0 h` |
| Equal totals (naive 30, fair 30; slowest naive 12.5, fair 12.5) | `Total agent-hours: naive 30.0 h, fair 30.0 h` | `Slowest agent finishes: naive 12.5 h, fair 12.5 h` |

Announcement for the unedited sample, with headline text `H`: `H Total agent-hours: naive 41.0 h, fair 26.0 h (15.0 h less). Slowest agent finishes: naive 18.0 h, fair 11.0 h.`

## Architecture

```mermaid
flowchart TD
    subgraph Pure["Pure modules (no DOM)"]
        data[data.js<br/>Sample + limits]
        crew[crew.js<br/>Crew_Data + edit ops + Validator]
        kitfair[kit/fair.js<br/>totalCost + existing]
        state[state.js<br/>kit handles + player/ui flags]
        ghosts[ghosts.js<br/>ghost markup]
    end
    subgraph DOM["DOM layer"]
        render[render.js<br/>builds markup, no listeners]
    end
    subgraph Wiring
        events[events.js<br/>listeners, calls crew.js + kit]
        app[app.js<br/>boot wiring only]
    end

    app --> state
    app --> render
    app --> events
    events --> crew
    events --> state
    events --> render
    render --> crew
    render --> state
    state --> kitfair
    state --> data
    render --> ghosts
```

Crew_Data lives in `crew.js`, a plain object plus pure functions (`createCrewData`, `setTaskName`, `setAgentName`, `setHour`, `addTask`, `removeTask`, `setAgentCount`, `resetToSample`, `validateCrewData`, `isEdited`). `events.js` holds the single mutable `Crew_Data` instance (as a field on `ui`, exported by `state.js`, same pattern already used for `ui.currentState`) and calls `crew.js`'s pure functions to produce the next value; `crew.js` itself holds no mutable top-level state, matching the existing `state.js` vs `render.js`/`events.js` split.

Every Deal, Reset, add/remove task, or agent-count change funnels through one `onCrewChanged(next)` path in `events.js` that: validates, stores, stops any running Deal, clears the right column and Cost_Row, and either re-renders the Hours_Table (always) or skips Kit calls (when invalid).

## Components and Interfaces

### data.js (unchanged role, trimmed)

Holds only `TASKS`, `AGENTS`, `COSTS_PER_AGENT` (the Sample, renamed internally as the default/seed data) plus new exported constants:

```js
export const TASK_MIN = 2;
export const TASK_MAX = 12;
export const AGENT_MIN = 2;
export const AGENT_MAX = 4;
export const HOUR_MIN = 0;
export const HOUR_MAX = 99;
export const HOUR_STEP = 0.5;
export const DEFAULT_AGENT_NAMES = ['Pixel', 'Sage', 'Bolt', 'Echo']; // 4th default name for a grown crew
export const DEFAULT_HOUR = 4; // seed value for new rows/columns
```

`data.js` contains no editable state and no functions; it is the Sample plus constants only (Requirement 1.4, 14.1).

### crew.js (new pure module)

```js
/** @typedef {{ tasks: string[], agents: string[], hours: number[][] }} CrewData */
// hours[a][t] = agent a's hours for task t, same shape as COSTS_PER_AGENT.

export function createCrewData(): CrewData            // from the Sample
export function setTaskName(crew, taskIndex, name): CrewData
export function setAgentName(crew, agentIndex, name): CrewData
export function setHour(crew, agentIndex, taskIndex, value): CrewData
export function addTask(crew): CrewData                // unique default name + DEFAULT_HOUR per agent
export function removeTask(crew, taskIndex): CrewData
export function setAgentCount(crew, count): CrewData    // grows/shrinks from the end, unique default names
export function resetToSample(): CrewData
export function isEdited(crew): boolean                 // deep-equal against the Sample shape
export function validateCrewData(crew): ValidationResult
```

`ValidationResult`:

```js
/**
 * @typedef {{
 *   valid: boolean,
 *   fieldMessages: { taskNames: (string|null)[], agentNames: (string|null)[], hours: (string|null)[][] },
 *   countMessages: { tasks: string|null, agents: string|null }
 * }} ValidationResult
 */
```

All functions are pure (return a new `CrewData`; never mutate the argument), have no DOM or browser API reference, and throw nothing for ordinary bad input — invalid edits are still stored (so the visitor sees what they typed) and reported through `validateCrewData`, per Requirement 8. `addTask`/`removeTask`/`setAgentCount` clamp or no-op at the limits; the Renderer independently disables the controls at the limits (Requirement 4.5, 4.6) so the no-op is a defensive backstop, not the only guard.

Field message text (plain language, reused by Renderer for `aria-describedby`):

- Empty name: `"Enter a name."`
- Duplicate task name: `"Already used. Use a different task name."`
- Hour out of range / not a multiple of 0.5 / not a number: `"Enter a number from 0 to 99, in steps of 0.5."`

Count reasons (shown next to the control per Requirement 4.5/4.6):

- At 12 tasks: `"Limit: 12 tasks."`
- At 2 tasks: `"Keep at least 2 tasks."`
- Any field invalid, next to "Deal the picks": `"Fix the highlighted fields to deal."`

### state.js (extended, same file)

Adds to the existing `ui` object: `ui.crew` (current `CrewData`) — the only new mutable field. `kit` gains `totalCost` alongside the existing imported functions. `buildState()` is extended to read tasks/agents/hours from `ui.crew` instead of the static `kit.TASKS`/`kit.AGENTS`/`kit.COSTS_PER_AGENT`, and to call `kit.totalCost` for both bundle sets:

```js
export function buildState() {
  return callKit(() => {
    const { tasks, agents, hours } = ui.crew; // hours = costsPerAgent shape
    const naiveBundles = kit.naiveSplit(tasks, agents.length);
    const fairBundles = kit.roundRobin(tasks, hours);
    const picks = kit.roundRobinPicks(tasks, hours);
    const naive = kit.evaluateEF1(tasks, hours, naiveBundles);
    const fair = kit.evaluateEF1(tasks, hours, fairBundles);
    const compare = kit.compareSlowest(tasks, hours, naiveBundles, fairBundles);
    const naiveCost = kit.totalCost(tasks, hours, naiveBundles);
    const fairCost = kit.totalCost(tasks, hours, fairBundles);
    return {
      compare, cost: { naive: naiveCost, fair: fairCost },
      naive: { bundles: naiveBundles, totals: naive.totals },
      picks,
      fair: { bundles: fairBundles, totals: fair.totals, ef1: fair },
      scaleMax: Math.max(...naive.totals, ...fair.totals),
    };
  });
}
```

`AGENTS`-shaped display data (name + specialty + ghost) used by `render.js` reads `ui.crew.agents[i]` for the name; specialty text becomes generic per-position labels (`UI`, `API`, `infrastructure`, `support`) sourced from `ghosts.js`'s existing `ROLE_LABELS`-style array, extended to 4 entries, since custom agents have no specialty of their own.

### render.js (extended)

New pure render functions, none attaching listeners (Requirement 14.3):

```js
export function renderHoursTable(crew, validation)   // text/number inputs, add/remove buttons, messages
export function renderAgentCountControl(count)        // segmented control, aria-pressed/aria-selected
export function renderCostRow(cost, compare)           // the two Cost_Row lines
export function clearCostRow()
export function setGuidanceText(edited)                 // guidance line + "Simulated"/"Your estimates" labels
export function setDealEnabled(valid, reason)
```

`renderHoursTable` replaces the current static-header version: task cells and agent header cells become `<input type="text">`, hour cells become `<input type="number" min="0" max="99" step="0.5">`. Each invalid field gets a sibling `<p class="field-message" id="...">` wired with `aria-describedby` and the input gets `aria-invalid="true"` (Requirement 8.4, 8.5).

### events.js (extended)

New listeners: input/change on the Hours_Table (delegated), click on "+ Add task", click on remove buttons (delegated), click on the agent-count segmented control, click on "Reset to sample". All funnel through:

```js
function onCrewChanged(nextCrew) {
  cancelRun();                 // stop any running Deal (R7.1)
  ui.crew = nextCrew;
  const validation = validateCrewData(nextCrew);
  renderHoursTable(nextCrew, validation);
  setGuidanceText(isEdited(nextCrew));
  onReset();                    // headline -> Start_Headline, hide badges (R7.3)
  clearCostRow();                // R7.3, R10.9
  setCounter('');
  renderNaive(null); renderRight(0, null); // clear both columns to start state (R7.2)
  setDealEnabled(validation.valid, 'Fix the highlighted fields to deal.');
  if (!validation.valid) { ui.currentState = null; return; } // skip Kit calls (R8.9)
  const built = buildState();
  ui.currentState = built.ok ? built.value : null;
  if (!built.ok) showKitError(built.error);
}
```

`onFinished` (existing) is extended to call `renderCostRow(state.cost, state.compare)` and to include the Cost_Row text once in the same `announce(...)` call already used for the headline (Requirement 16.5), so there is exactly one Live_Region update per finished Deal.

### app.js

Only wiring changes: `ui.crew = createCrewData()` before the first render, then `renderHoursTable`/`renderAgentCountControl` calls alongside the existing `renderNaive`/`renderRight`/`showHeadline`. Stays under the `separation.test.js` line limit; no new logic.

### ghosts.js

`ROLE_LABELS` grows from 3 to 4 entries (adds a 4th role label for the 4th agent slot, e.g. `'support'`) and `ACCENTS`/`ARM_SIDES` each gain one more entry, so `ghostSvg(3)` and `ghostLabel(3)` work (Requirement 5.5). No other change; still pure markup, no DOM access, no fairness logic.

### index.html

Adds: a `role="group"` segmented control for agent count (2/3/4) near the Hours_Table, an "+ Add task" button and per-row remove buttons (rendered by `render.js`, so only a container exists in markup if any), a "Reset to sample" button, and a `<div id="cost-row">` placeholder under `#headline-support` for `renderCostRow` to fill. No existing ids change.

### styles.css

Reuses existing tokens only (`--color-*`, `--space-*`, `--size-touch`, `.btn`, `.sim-label`, `:focus-visible`, the `@media (prefers-reduced-motion: reduce)` block). New classes: `.hours-table input`, `.field-message`, `.agent-count` (segmented control styled like `apps/chores`'s `.home-choice` buttons, same `--size-touch` 44px targets and `aria-pressed`/`aria-selected` visual state, not a copy-paste but the same visual language rebuilt with this app's existing brass/paper tokens), `.task-remove-btn`, `.cost-row`. No new color or spacing values are introduced.

## Data Models

```js
/** @typedef {{ tasks: string[], agents: string[], hours: number[][] }} CrewData */
```

- `tasks`: 2-12 non-empty, pairwise-unique (case-insensitive, trimmed) strings.
- `agents`: 2-4 non-empty strings, display names only (no `specialty`; specialty is derived positionally in render.js for the ghost labels).
- `hours`: `agents.length` rows × `tasks.length` columns, matching the `costsPerAgent` shape the Kit already expects. Each value is a finite number in `[0, 99]`, a multiple of `0.5`, while valid; invalid in-progress edits are stored as typed (e.g. an empty string or out-of-range number) so the field can show what the visitor entered, which is why `hours` is typed as `number` for valid data but the live editing buffer tolerates transient non-numeric values — handled by keeping the *raw string* in a parallel `rawHours` not part of `CrewData` proper, or more simply: `crew.js` stores `hours` as `(number|string)[][]`, where a `string` is an in-progress invalid entry. `validateCrewData` treats any non-finite, out-of-range, or non-half-step entry (whether still a string or a parsed number) as invalid and reports its `Field_Message`; `buildState()` is only ever called when `validation.valid` is true, so Kit calls always receive clean `number[][]`.

```js
/** @typedef {{ perAgent: number[], total: number }} TotalCostResult */
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: totalCost sums agent costs per bundle

For any items array, costsPerAgent matrix, and bundles (one array per agent, every item placed exactly once), `totalCost(items, costsPerAgent, bundles).perAgent[i]` equals the sum of `costsPerAgent[i][items.indexOf(item)]` for every item in `bundles[i]`, and `.total` equals the sum of `.perAgent`.

**Validates: Requirements 11.2**

### Property 2: Empty bundles give zeros

For any items array and costsPerAgent matrix, calling `totalCost` with every bundle empty returns a `perAgent` array of zeros (one per agent) and a `total` of 0.

**Validates: Requirements 11.4**

### Property 3: totalCost is reorder-invariant

For any valid items, costsPerAgent and bundles, permuting the agent order — reordering `costsPerAgent`'s rows and `bundles` by the same permutation — leaves `.total` unchanged (and permutes `.perAgent` by that same permutation).

**Validates: Requirements 11.5**

### Property 4: totalCost rejects malformed input like evaluateEF1

For any input where items is not an array, or costsPerAgent is malformed (wrong row count, wrong row length, non-finite or negative values), or a bundle holds an item not present in items, or bundles has the wrong number of entries, `totalCost` throws the same error class (`TypeError` or `RangeError`) with the same message as `evaluateEF1` for that input, as listed in the totalCost signature section.

**Validates: Requirements 11.3**

### Property 5: Edited tables satisfy EF1

For any valid edited Crew_Data with 2 to 12 tasks, 2 to 4 agents, and hours from 0 to 99 in steps of 0.5, the bundles returned by `roundRobin(tasks, hours)` pass `evaluateEF1` for every agent pair.

**Validates: Requirements 15.4**

### Redundancy Review

Properties 1 and 2 are kept separate even though the all-empty case is a special case of Property 1, because Property 2 is an explicit acceptance criterion (11.4) with its own edge-case value (all zeros) worth a dedicated generator that only ever produces empty bundles — a general bundle generator would rarely hit that case by chance. Property 3 is independent of Property 1 (it is about invariance under a transformation, not the sum itself) so it is not redundant. Property 4 covers error conditions, which Properties 1-3 (success-path properties) cannot subsume. Property 5 is the one app-level property, distinct from the Kit-level properties 1-4; it is not redundant with the existing `kit/fair.test.js` "roundRobin is EF1" property because that property's generator is unconstrained (any positive integer counts/costs), while Property 5 specifically pins the ranges the UI exposes (2-12 tasks, 2-4 agents, 0-99 step 0.5) as a UI-facing regression guard, run from `apps/agents` against `crew.js`-shaped data.

Other acceptance criteria were assessed and found not to need a dedicated property:
- Renaming (R2), add/remove (R4), agent count (R5), reset (R6): each is a single deterministic transformation on a plain object; example-based unit tests cover these directly per input (see Testing Strategy) because the interesting behavior is the exact next `CrewData` shape, not a universal numeric invariant.
- Validation messages (R8): classified as **examples/edge cases** (empty string, duplicate casing, boundary hour values 0/99/99.5/-0.5), not properties — the message text is fixed per failure kind, so iterating hundreds of random invalid inputs finds nothing random testing of valid boundaries wouldn't.
- Cost_Row text (R10): example-based — the three line shapes (less/equal/more) are a fixed enumeration, better pinned with concrete numbers than generated.

## Error Handling

- **Invalid edits never block typing.** `crew.js` always stores the typed value (Requirement 8.8); only Kit calls are skipped while invalid (Requirement 8.9, 13.3-adjacent). No raw JS error (`TypeError`/`RangeError` message, stack trace) ever reaches the DOM — `Field_Message` text is always one of the fixed plain-language strings above, never `error.message`.
- **Kit call failures** (should not occur on valid `Crew_Data`, since the Renderer only calls `buildState()` when `validation.valid`, but kept as a backstop consistent with the existing pattern): `callKit` already wraps every Kit call in try/catch; on failure `showKitError` is reused unchanged, showing `#error-message` and hiding `#columns` — never the raw error text in the DOM (it is only `console.error`'d, same as today).
- **`totalCost` validation errors** (`TypeError`/`RangeError` with the messages listed in the totalCost signature section, mirroring `evaluateEF1`) are only reachable through `buildState()`'s `callKit` wrapper in this app, so they funnel into the same `showKitError` path, not a new error UI.
- **MCP server errors** (if `totalCost` is exposed, see MCP Decision below) use the existing `safeParse` / `errorResult` pattern already in `mcp/server.js`: Zod validation failures become one-line-per-issue text via `formatZodError`, caught exceptions become `errorToResult`. No new error-handling code path is introduced, only a new schema and handler using the existing helpers.

## MCP Decision

`totalCost(items, costsPerAgent, bundles)` can be exposed as one small, tested addition next to `round_robin` and `auto_fill_plates` in `mcp/server.js`, following the exact existing pattern (`*Shape` object with `z.unknown().describe(...)` fields, a `*InputSchema` built with `z.strictObject(...).superRefine(...)` reusing `itemsSchema`/`costsPerAgentSchema`/a new `bundlesSchema`, a `makeHandler` call, a `registerTotalCost(server)` export, and a `TOTAL_COST_DESCRIPTION` string), plus a `mcp/server.test.js` test following the existing `round_robin` test shape. This is the same shape of change as the existing three tools, so Requirement 12.1 applies: the tool is added.

`bundlesSchema` validates like `roundRobinInputSchema`'s bundle handling has no precedent to copy exactly (no existing tool takes bundles as input), so it is new: `z.array(z.array(itemSchema)).length(costsPerAgent.length)`, checked with a `superRefine` that every item in every bundle appears in `items` exactly once in total — mirroring `evaluateEF1`'s own runtime checks, kept as a schema-level pre-check plus the Kit's own throw as the final backstop.

## Testing Strategy

**Dual approach.** Unit/example tests cover deterministic transformations, boundary values, and wiring; property tests (fast-check, already a project dependency per `kit/fair.test.js`) cover the universal numeric invariants in Correctness Properties above. Minimum 100 iterations per property test, each tagged with its design property.

### kit/fair.test.js (additions only — existing tests and exports unchanged, Requirement 11.7)

- Example: a known small case (e.g. 2 agents, 3 items, one bundle each) with a hand-computed `perAgent`/`total`.
- Example: every bundle empty → `perAgent` all zero, `total` 0.
- Example: `total === perAgent.reduce((a,b) => a+b, 0)` for a representative case.
- Example: each row of the validation table throws the listed error class and message, matching `evaluateEF1`.
- **Feature: ghostcrew-custom, Property 1: totalCost sums agent costs per bundle**
- **Feature: ghostcrew-custom, Property 2: Empty bundles give zeros**
- **Feature: ghostcrew-custom, Property 3: totalCost is reorder-invariant**
- **Feature: ghostcrew-custom, Property 4: totalCost rejects malformed input like evaluateEF1**

### apps/agents/crew.test.js (new)

Unit/example tests per Requirement 15.1-15.2:
- `validateCrewData`: empty task name, empty agent name, duplicate task names (case/space insensitive), hour below 0, above 99, non-half-step, non-numeric; task count 1 and 13 rejected, 2 and 12 accepted; agent count 1 and 5 rejected, 2/3/4 accepted.
- `resetToSample()` equals `createCrewData()` equals the Sample shape.
- `addTask`/`removeTask`/`setAgentCount` produce the right shape (row/column counts, unique default names, `DEFAULT_HOUR` seeding).
- `isEdited` is false right after `createCrewData()`/`resetToSample()`, true after any single field change.

### apps/agents/crew-ef1.test.js (new, or appended to crew.test.js)

- **Feature: ghostcrew-custom, Property 5: Edited tables satisfy EF1** — fast-check arbitrary generating `{ tasks: 2-12, agents: 2-4, hours: 0-99 step 0.5 }`, asserting `evaluateEF1(tasks, hours, roundRobin(tasks, hours)).ef1 === true`.

### apps/agents/render.test.js / events integration (extends existing suite structure)

- Example: Cost_Row values equal `totalCost`/`compareSlowest` output for the same `Crew_Data` (Requirement 15.3), both for the unedited Sample and one edited case.
- Example (`format.test.js`): the Cost_Row strings for the three shapes (fair < naive → ` (Z h less)`; fair == naive; fair > naive → no "less"/"more" wording), the one-decimal rule (`41.0 h`, `12.5 h`), and the single announcement string, using the worked examples above.
- Example: editing any field clears the Cost_Row, badges, headline, and pick counter (Requirement 7.2-7.3).

### apps/agents/separation.test.js (extended, Requirement 14.6)

`PURE` list grows to include `crew.js`. `OPTIONAL_PURE` can list `crew.js` during incremental build-out if tasks land it before the rest of the feature; by feature completion it moves to `PURE` so the browser-API ban and plain-Node import check apply unconditionally, exactly like `state.js` and `data.js` today. No other change to the guard file's logic — the existing bans (`document`, `window`, `localStorage`, etc.), the "no top-level mutable state" check on `events.js`/`render.js`, and the `app.js` line-limit/`document.` count checks already generalize to the new code without modification, since `crew.js` is a plain ES module exporting pure functions, matching the shape `state.js`/`data.js`/`ghosts.js` already satisfy.

### mcp/server.test.js (additions only, if totalCost is exposed)

- Example test for `registerTotalCost`/the `total_cost` tool, following the existing `round_robin` test's request/response shape, plus one invalid-input case asserting an `errorResult`-shaped response.

### Separation-of-concerns confirmation (per file)

No file combines two concerns from the list (data, pure state/validation, DOM building, listeners, wiring, or tests/markup/styles): the "Files and concerns" table near the top assigns exactly one to each file, and `separation.test.js` is the automated enforcement — its `PURE` array drives a banned-browser-API scan plus a plain-Node import check for every data/validation module, its dedicated `render.js` checks forbid listener attachment and an `events.js` import, its `events.js`/`render.js` check forbids top-level mutable state in either file, and its `app.js` checks cap wiring-file size and DOM-touching to a single bootstrap call. Running `npx vitest run apps/agents/separation.test.js` after the change is the concrete verification step; the design requires it pass with `crew.js` included in `PURE` before the feature is considered complete.
