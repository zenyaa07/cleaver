# Design Document

## Overview

This feature replaces the flat `DEFAULT_HOUR` starting point for imported tasks with an estimate derived from the task's **Area** (frontend, backend, infra, docs, testing) and each agent's **Strength**. It also adds a second import source — a pasted Kiro `tasks.md` — alongside the existing GitHub issue import, chosen with a two-option segmented control.

Both parts share one new pure building block, the **Estimator** (`estimate.js`): given a list of strings (labels, or a title) it returns an `Area | null`, and given the list of task `Area`s and the list of agent `Strength`s it returns a full hours matrix. `import-crew.js` is the only module that calls the Estimator and folds its output into a `CrewData`; neither import path, nor any render or event code, computes an hour value directly.

Everything produced by an import or a re-estimate is still just a `CrewData` handed to the existing `onCrewChanged(next)` path in `events.js` (`import-crew.js` → `onCrewChanged` → validate → render → `buildState()`), so Deal-availability, guidance text and focus handling keep working unchanged — the same shape of change the prior `ghostcrew-import-share` feature made.

`CrewData` grows two fields, both arrays kept in lock-step with `tasks`/`agents` by every crew.js function:

- `strengths: Strength[]` — one per agent (`'frontend' | 'backend' | 'infra' | 'docs' | 'testing' | 'general'`)
- `origins: RowOrigin[]` — one per task (`{ kind: 'manual' } | { kind: 'imported', area: Area | null }`)

`share.js` raises `Share_Version` from 1 to 2 to carry `strengths`; `Row_Origin` is never carried in a share link (Requirement 15.9), so a shared table always loads with every task `manual`.

## Architecture

```mermaid
flowchart TD
    subgraph Pure
        data[data.js<br/>Keyword_Table, Hour_Constants, strings]
        estimate[estimate.js<br/>Estimator]
        kirotasks[kirotasks.js<br/>Kiro_Parser]
        crew[crew.js<br/>+ strength setter]
        importcrew[import-crew.js (new)<br/>converters, re-estimate]
        share[share.js<br/>v2 codec]
        github[github.js<br/>+ labels]
    end
    subgraph Render
        renderTable[render-table.js<br/>Strength_Select]
        renderShare[render-share.js<br/>unchanged]
        renderImport[render-import.js (new)<br/>Source_Control, Kiro_Form,<br/>Area_Tag, Source_Note, Reestimate_Button]
    end
    subgraph Glue
        state[state.js<br/>+ source, onlyUnfinished]
        events[events.js<br/>+ one call to bindImportEvents]
        eventsimport[events-import.js (new)<br/>onStrengthChange, onSourceChange,<br/>onKiroSubmit, onReestimateClick]
        app[app.js]
    end

    data --> estimate
    data --> kirotasks
    data --> crew
    estimate --> importcrew
    crew --> importcrew
    kirotasks --> eventsimport
    events -->|bindImportEvents| eventsimport
    eventsimport -->|onCrewChanged passed in| events
    github -->|Issue w/ labels| importcrew
    estimate -.->|Area for labels/title| importcrew
    events -->|fetch| github
    events -->|parse| kirotasks
    importcrew -->|CrewData| eventsimport
    crew -->|CrewData| events
    events -->|onCrewChanged| state
    state --> renderTable
    state --> renderImport
    events --> renderTable
    eventsimport --> renderImport
    app --> state
```

Data flow for an import is unchanged in shape from the prior feature: a pure converter in `import-crew.js` builds a new `CrewData`, `events-import.js` hands it to the existing `onCrewChanged`. The only new data flowing through that converter is `Area` (from the Estimator) and `Strength` (already sitting on the current `CrewData`).

## Components and Interfaces

### Files and concerns

| File | Concern | Mixes state/render/events/data? |
|---|---|---|
| `estimate.js` (new) | Estimator: `wordsOf`, `termsOf`, `areaFor(strings)`, `hoursFor(area, strength)`, `hoursMatrix(areas, strengths)`. Pure, imports only from `data.js`. No DOM, no browser API, no Kit call. | No |
| `kirotasks.js` (new) | Kiro_Parser: `parseKiroTasks(text, { onlyUnfinished })`. Pure, imports only from `data.js`. No DOM, no browser API, no `eval`/`Function`. | No |
| `data.js` (changed) | Adds the Keyword_Table, Area display names, Strength options, `Default_Strengths`, `Hour_Constants` (`HOURS_MATCH`, `HOURS_GENERAL`, `HOURS_OTHER`, `HOURS_NO_AREA`), the GitHub label limits, `KIRO_INPUT_MAX`, the Kiro task name length, and every new UI string. Constants only, as today — no functions added. | No |
| `crew.js` (changed) | Adds `setStrength` and extends `createCrewData`/`resetToSample`/`setAgentName`/`setAgentCount`/`addTask`/`removeTask`/`isEdited` to carry `strengths`/`origins`. `validateCrewData` is unchanged. It is 224 lines today and this adds roughly 15, so it stays under the ~250-line limit. The converters are deliberately not added here. Still pure, no DOM, no browser API. | No |
| `import-crew.js` (new) | Pure converters `issuesToCrewData`, `kiroTasksToCrewData`, `reestimateHours`. Imports `estimate.js`, `data.js` and (for the shared issue-name truncation) `crew.js`; `crew.js` never imports it. No DOM, no browser API. | No |
| `github.js` (changed) | Adds label extraction (trim, 30-char cut, 10-label cap, drop invalid) to the existing issue mapping. No new concern — still only fetch + response parsing. | No |
| `state.js` (changed) | Adds `ui.source` (`'github' | 'kiro'`) and `ui.onlyUnfinished` (boolean) next to the existing mutable handles. No DOM, no parsing. | No |
| `render-table.js` (changed) | Adds the Strength_Select to each agent column header (`th`) inside the existing `renderHoursTable`; stays focused on the Hours_Table. No new file needed for this piece because it is a small addition to an existing per-agent header cell, not a new region. | No |
| `render-import.js` (new) | Builds the Source_Control, the Kiro_Form, the Area_Tag per task cell, the Source_Note and the Reestimate_Button. Keeps `render-share.js` (GitHub import form, copy-link) unchanged and keeps `render-table.js` from growing past ~250 lines (Requirement 17.6). | No |
| `events.js` (changed) | Adds one import and one call, `bindImportEvents(onCrewChanged)`, at the end of `bindEvents()` (about +2 lines). It is already 356 lines, so no handler goes here. | No |
| `events-import.js` (new) | `onStrengthChange`, `onSourceChange`, `onKiroSubmit`, `onReestimateClick` and `bindImportEvents(onCrewChanged)`, which registers their listeners. `onCrewChanged` is passed in as an argument, so this file does not import `events.js` (no import cycle). Same pattern as `onImportSubmit`/`onCopyLink`. | No |
| `app.js` (changed, +2 lines) | Adds `import { renderImportControls } from './render-import.js';` and one call, `renderImportControls(ui.crew);`, directly after `renderAgentCountControl(ui.crew.agents.length);` in `start()`. That is the first render: it runs after `ui.crew` is set (so it also covers a shared table) and before `buildState()`. The listeners need no line in `app.js`, because `bindImportEvents` is called from inside `bindEvents()`. app.js is 28 lines today, so it stays under `APP_MAX_LINES` (60) and still has no `document.` use. | No |
| `index.html` (changed) | No new static markup required; `render-import.js` creates its own host containers with `ensure()`, matching the existing `render-share.js` pattern. | No |
| `styles.css` (changed) | Adds rules for `.strength-select`, `.source-control`, `.kiro-form`, `.area-tag`, `.source-note`, `.reestimate-btn`, reusing existing tokens (`--size-touch`, `.btn`, `.btn-secondary`, `.field-message`, `:focus-visible`, the existing reduced-motion block). | No |
| `separation.test.js` (changed) | Adds `estimate.js`, `kirotasks.js` and `import-crew.js` to `PURE`; adds `render-import.js` to `RENDER`; adds `estimate.js`, `kirotasks.js`, `import-crew.js`, `events-import.js` and `render-import.js` to `CHECKED_FOR_EVAL`. `events-import.js` is held to the same rules as `events.js` (no top-level state, no `eval`). | No |

No file mixes state, rendering, events and data: `estimate.js`/`kirotasks.js`/`crew.js`/`import-crew.js`/`github.js`/`share.js` hold data logic only; `state.js` holds mutable handles only; `render-table.js`/`render-import.js`/`render-share.js` build DOM only; `events.js`/`events-import.js` wire listeners and orchestrate calls only; `data.js` holds constants only.

### `data.js` additions

```js
// Area keys, in Keyword_Table order (also the Estimator's tie-break order).
export const AREA_KEYS = ['frontend', 'backend', 'infra', 'docs', 'testing'];
export const AREA_LABELS = {
  frontend: 'Front end', backend: 'Back end', infra: 'Infra', docs: 'Docs', testing: 'Testing',
};
export const STRENGTH_KEYS = [...AREA_KEYS, 'general'];
export const STRENGTH_LABELS = { ...AREA_LABELS, general: 'General' };

export const KEYWORD_TABLE = [
  { area: 'frontend', keywords: ['ui', 'frontend', 'css', 'design', 'a11y'] },
  { area: 'backend', keywords: ['api', 'backend', 'server', 'database', 'db'] },
  { area: 'infra', keywords: ['ci', 'build', 'deploy', 'infra', 'docker', 'perf'] },
  { area: 'docs', keywords: ['doc', 'docs', 'documentation'] },
  { area: 'testing', keywords: ['test', 'tests', 'flaky', 'e2e'] },
];

export const DEFAULT_STRENGTHS = { Pixel: 'frontend', Sage: 'backend', Bolt: 'infra', Echo: 'docs' };

export const HOURS_MATCH = 2;
export const HOURS_GENERAL = 3;
export const HOURS_OTHER = 5;
export const HOURS_NO_AREA = 3;

export const LABEL_MAX = 10;
export const LABEL_LENGTH_MAX = 30;
export const KIRO_INPUT_MAX = 50000;
export const KIRO_NAME_MAX = 40;

// Strength_Select, Source_Control, Kiro_Form, Area_Tag, Source_Note, Reestimate_Button text —
// see "UI strings" below.
```

`KEYWORD_TABLE`'s array order is both the data structure and the tie-break order the Estimator reads (Requirement 4.2); there is no separate ordering constant to keep in sync.

### Estimator — `estimate.js`

```js
/** @returns {string[]} lower-cased words, split on runs of non-alphanumeric characters */
export function wordsOf(text) { /* String(text).toLowerCase().split(/[^a-z0-9]+/i).filter(Boolean) */ }
/** @returns {string[]} the words of `text`, then every pair of neighbouring words joined: "front-end" gives ["front", "end", "frontend"] */
export function termsOf(text) {
  const words = wordsOf(text);
  return words.concat(words.slice(1).map((w, i) => words[i] + w));
}

/** @param {string[]} strings @returns {Area | null} */
export function areaFor(strings) { /* ... */ }

/** @returns {number} one of HOURS_MATCH/HOURS_GENERAL/HOURS_OTHER/HOURS_NO_AREA */
export function hoursFor(area, strength) { /* ... */ }

/**
 * @param {(Area|null)[]} areas - one per task
 * @param {Strength[]} strengths - one per agent
 * @returns {number[][]} hours[a][t]
 */
export function hoursMatrix(areas, strengths) {
  return strengths.map((s) => areas.map((a) => hoursFor(a, s)));
}
```

`areaFor` builds the term set for every input string with `termsOf`, unions them, then walks `KEYWORD_TABLE` in order; the first entry with a keyword present in the term set wins. `wordsOf` splits on any run of non-alphanumeric characters, so `"front-end"` becomes the words `"front"` and `"end"` (Requirement 4.1, unchanged). `termsOf` then adds the joined neighbour pair `"frontend"`, which equals the keyword. So `"front-end"`, `"front end"`, `"back-end"` and `"back end"` match the frontend and backend Areas, also inside a longer title such as `"Fix front-end form"` (terms: fix, front, end, form, fixfront, frontend, endform). Pairs are formed only between neighbouring words of the same string, never across two labels. The `KEYWORD_TABLE` is unchanged. `"ui-bug"` still matches frontend, because its words are `"ui"` and `"bug"`.

Matching stays whole-word and case-insensitive. Every term is either a maximal run of alphanumeric characters or two such runs joined, and each term is compared to a keyword with `===` (both lower-cased). No term is searched for a keyword inside it, so `"build"` (terms: `["build"]`) does not match `"ui"` and `"decision"` (terms: `["decision"]`) does not match `"ci"` (Requirement 4.3). One side effect of joining pairs: two short neighbouring words whose letters spell a keyword, such as `"u i"` or `"c i"`, also match. Such spellings are rare in task titles, so the design accepts this.

`hoursFor` is the direct rule table from Requirement 5:

```js
export function hoursFor(area, strength) {
  if (area === null) return HOURS_NO_AREA;
  if (strength === area) return HOURS_MATCH;
  if (strength === 'general') return HOURS_GENERAL;
  return HOURS_OTHER;
}
```

All five exported functions are total: `wordsOf` coerces its argument with `String(...)`, `termsOf` is built from `wordsOf`, `areaFor` treats a non-array or empty array as "no terms found" (returns `null`), and `hoursFor`/`hoursMatrix` only branch on the fixed `Area`/`Strength` key sets, so none of them can throw (Requirement 4.6).

### Kiro_Parser — `kirotasks.js`

```js
/**
 * @param {string} text
 * @param {{ onlyUnfinished: boolean }} options
 * @returns {{ number: string, title: string, name: string, checked: boolean }[]} at most TASK_MAX, in text order
 */
export function parseKiroTasks(text, { onlyUnfinished }) { /* ... */ }
```

Line grammar (Requirement 7.1-7.3), applied per line after normalizing `\r\n` to `\n` (Requirement 7.8):

```
^\s*-\s*\[([ xX])\]\s*\*?\s*((?:\d+\.)*\d+\.?)\s+(.+)$
```

- group 1: the checkbox mark; `checked = /x/i.test(mark)`
- group 2: the task number, one or more digit groups joined by `.`, optional trailing `.` (matches `"2."`, `"3.1"`, `"10.2.3"`)
- group 3: the title, trimmed

A line that does not match (headings, `"Requirements:"` lines, prose, blank lines) contributes no task (Requirement 7.5). The parser never uses `eval` or `Function`; it is a single regex plus string methods.

`name` is built as `` `${number} ${title}` `` trimmed and cut to `KIRO_NAME_MAX` (40) UTF-16 code units, trimming a trailing half surrogate the same way `crew.js`'s existing `issueTaskName` already does for issue names (Requirement 7.4) — `kirotasks.js` reuses that exact truncation rule so the two importers behave identically at the boundary.

After collecting all matching lines, `parseKiroTasks` filters out checked tasks when `onlyUnfinished` is true (Requirement 7.6), then returns the first `TASK_MAX` (12) remaining, in original line order (Requirement 7.7). The whole function is wrapped so that any unexpected input (non-string, huge string, unusual Unicode) still returns an array, never throwing (Requirement 7.9):

```js
export function parseKiroTasks(text, options = {}) {
  try {
    /* ...line splitting and mapping... */
  } catch {
    return [];
  }
}
```

### `crew.js` addition

```js
/** Pure setter. Returns a new CrewData; `crew` is unchanged. */
export function setStrength(crew, agentIndex, strength) { /* ... */ }
```

### `import-crew.js` (new)

```js
/**
 * @param {{ number: number, title: string, labels: string[] }[]} issues
 * @param {CrewData} crew - only agents/strengths are read
 */
export function issuesToCrewData(issues, crew) { /* ... */ }

/**
 * @param {{ number: string, title: string, name: string }[]} kiroTasks
 * @param {CrewData} crew
 */
export function kiroTasksToCrewData(kiroTasks, crew) { /* ... */ }

/** Recomputes hours for every imported row from its stored area and the current strengths. */
export function reestimateHours(crew) { /* ... */ }
```

`import-crew.js` imports `areaFor`/`hoursFor`/`hoursMatrix` from `estimate.js` and the existing `issueTaskName` from `crew.js` (exported there if it is not already). `crew.js` never imports `import-crew.js`.

### Behaviour of the `crew.js` and `import-crew.js` changes

- `setStrength` mirrors `setAgentName`: copies `strengths`, replaces one entry, leaves `hours`, `tasks`, `origins` untouched (Requirement 1.8).
- `createCrewData`/`resetToSample` set `strengths` from `DEFAULT_STRENGTHS[name] ?? 'general'` and `origins` to `{ kind: 'manual' }` for every Sample task.
- `setAgentCount`'s growth branch gives each new agent the `DEFAULT_STRENGTHS` lookup on its assigned default name (same lookup `createCrewData` uses), and its shrink branch truncates `strengths` the same way it already truncates `agents`/`hours` (Requirement 2.3, 2.4).
- `addTask` appends `{ kind: 'manual' }` to `origins`; `removeTask` filters `origins` by the same index filter already used for `hours` columns (Requirement 2.8, 2.9).
- `setAgentName` and `setHour` are otherwise unchanged except for copying `strengths`/`origins` through untouched (Requirement 2.5).
- (`import-crew.js`) Both converters build `tasks`, derive one `Area | null` per row from the Estimator (`areaFor(issue.labels)` or `areaFor([kiroTask.title])`), build `hours` with `hoursMatrix(areas, crew.strengths)`, set `agents`/`strengths` to `crew.agents.slice()`/`crew.strengths.slice()`, and set `origins[t] = { kind: 'imported', area }` for every row (Requirements 10.1-10.7). Neither mutates its arguments.
- (`import-crew.js`) `reestimateHours` walks `origins`; for each `{ kind: 'imported', area }` row it overwrites every agent's hour at that column with `hoursFor(area, crew.strengths[a])`, and leaves every `{ kind: 'manual' }` column's hours byte-for-byte as they are (Requirement 14.3-14.5, 14.7). Because the overwritten value depends only on the row's stored `area` and the current `strengths` — not on the hour value being overwritten — applying it twice in a row is idempotent by construction (Requirement 14.8).
- `isEdited` keeps its existing name/count/hours checks and adds: edited while any `strengths[a]` differs from `createCrewData().strengths[a]` (Requirement 2.7).
- `validateCrewData` is unchanged in shape; its existing per-field checks do not need to know about `strengths`/`origins` (there is nothing to invalidate there — every `Strength`/`RowOrigin` value crew.js produces is already one of the fixed valid values by construction).

### `github.js` addition

```js
/** @returns {string[]} trimmed, length-capped, de-duplicated-by-nothing (order kept), capped at LABEL_MAX */
function labelsOf(rawLabels) {
  if (!Array.isArray(rawLabels)) return [];
  return rawLabels
    .map((l) => (l && typeof l.name === 'string' ? l.name.trim().slice(0, LABEL_LENGTH_MAX) : null))
    .filter((name) => name && name.length > 0)
    .slice(0, LABEL_MAX);
}
```

Folded into the existing issue-mapping step in `fetchOpenIssues`: `{ number: item.number, title: item.title, labels: labelsOf(item.labels) }` (Requirement 6.1-6.6). Every other branch of `fetchOpenIssues` (PR filtering, `TASK_MAX` cap, status-to-reason mapping, `try/catch`-never-throws) is unchanged (Requirement 6.7, 6.8).

### `state.js` addition

```js
// ui.source: 'github' | 'kiro', the chosen Source_Control option.
// ui.onlyUnfinished: the Kiro_Form checkbox value. Written only by events.js.
ui.source = 'github';
ui.onlyUnfinished = true;
```

### `render-table.js` addition

Inside the existing per-agent `<th>` loop in `renderHoursTable`, one `<select>` is appended after the agent-name field:

```js
function strengthSelect(strength, agentName, agentIndex) {
  const select = el('select', 'strength-select');
  select.setAttribute('aria-label', `Strength for ${agentName}`);
  select.dataset.kind = 'strength';
  select.dataset.agent = String(agentIndex);
  for (const key of STRENGTH_KEYS) {
    const option = el('option', '', STRENGTH_LABELS[key]);
    option.value = key;
    option.selected = key === strength;
    select.append(option);
  }
  return select;
}
```

At 360px with 4 agents the header must not widen the page. The Hours_Table already sits inside `.table-wrap` (`overflow-x: auto; overscroll-behavior-x: contain`), which scrolls sideways inside its own box. The select adds no width of its own: `.strength-select { width: 100%; min-width: 0; min-height: var(--size-touch); }` fills its `th`, and the visible label is the single short word "Strength", so the header cell does not grow past the existing column width. The page never scrolls horizontally; only the table box does, as it already does with 4 agents and long task names.

A `<label>` with the visible text "Strength" wraps or precedes the select (matching the existing `.field-message`/label pattern), satisfying both the visible-text requirement (1.4) and the "connected to a visible label" accessibility requirement (18.3) without relying solely on `aria-label`. The `aria-label` itself carries the per-agent accessible name ("Strength for Pixel") and is rebuilt on every render, so a rename is reflected on the next render the same way agent-header rebuilding already works today (Requirement 1.3).

### `render-import.js` (new)

```js
export function renderSourceControl() { /* two aria-pressed buttons, styled like .count-choice */ }
export function setSourceChosen(source) { /* toggles aria-pressed, shows/hides the two forms */ }
export function renderKiroForm() { /* labelled textarea, labelled checkbox (checked by default), submit button */ }
export function setKiroLoading(isLoading) { /* same disabled/label-swap pattern as setImportLoading */ }
export function setKiroMessage(text) { /* fills the Kiro_Form's own message element */ }
export function renderAreaTag(cell, origin) { /* appends/removes the Area_Tag text node in a task cell */ }
export function renderSourceNote(hasImportedRow) { /* shows/hides the fixed Source_Note text above Hours_Table */ }
export function renderReestimateButton(hasImportedRow) { /* shows/hides the button next to Reset_Button */ }
```

`renderAreaTag` is called from `renderHoursTable`'s existing per-task loop (in `render-table.js`) by importing this one function, keeping the Area_Tag visually "next to the task name... in the same cell" (Requirement 12.5) without duplicating the task-cell-building loop in a second file. Every other new control lives fully in `render-import.js`, keeping `render-table.js`'s net growth to the Strength_Select and one import line (Requirement 17.6).

`renderAreaTag` builds its text node with `el('span', 'area-tag', AREA_LABELS[origin.area])` — `textContent` only, and always sourced from the fixed `AREA_LABELS` table, never from the row's title or label text (Requirement 12.4, 16.3). For a `manual` row or an `imported` row with `area === null`, it removes any existing Area_Tag node instead of appending one (Requirement 12.1-12.3).

### `events-import.js` (new)

`events.js` gets one import and one call at the end of `bindEvents()`: `bindImportEvents(onCrewChanged);`. Everything below lives in `events-import.js`, which receives `onCrewChanged` as a parameter instead of importing `events.js`.

```js
export function bindImportEvents(onCrewChanged) { /* registers the four listeners below; each handler closes over onCrewChanged */ }
function onStrengthChange(event) {
  const select = event.target.closest?.('select[data-kind="strength"]');
  if (!select) return;
  onCrewChanged(setStrength(ui.crew, Number(select.dataset.agent), select.value));
}

function onSourceChange(source) { // from a click handler on the Source_Control buttons
  ui.source = source;
  setSourceChosen(source); // Crew_Data and both forms' typed text are untouched (R9.9)
}

async function onKiroSubmit(event, deps = {}) {
  const { readText = () => $('kiro-textarea')?.value ?? '' } = deps;
  event?.preventDefault?.();
  setKiroMessage('');
  const text = readText();
  if (text.length > KIRO_INPUT_MAX) return shownKiroMessage(MSG_KIRO_TOO_LONG);
  const tasks = parseKiroTasks(text, { onlyUnfinished: ui.onlyUnfinished });
  if (tasks.length < TASK_MIN) return shownKiroMessage(MSG_KIRO_TOO_FEW);
  onCrewChanged(kiroTasksToCrewData(tasks, ui.crew));
  shownKiroMessage(MSG_IMPORT_SUCCESS.replace('{n}', String(tasks.length)));
}

function onReestimateClick() {
  onCrewChanged(reestimateHours(ui.crew));
}
```

`onKiroSubmit` follows the same shape as the existing `onImportSubmit`: clear the message first (Requirement 8.5), run the pure check/parse, and only call `onCrewChanged` (never render) on success, so a failed parse leaves `ui.crew` untouched (Requirement 8.2, 11.6). `shownKiroMessage` is the same `setMessage` + `announce` pairing `onImportSubmit` already uses (Requirement 8.4, 8.6). `bindImportEvents` adds its own delegated listeners on `document`, following the convention in `bindEvents()`: one `change` listener for `select[data-kind="strength"]` (separate from `onFieldEdit`, so `events.js` does not change), one `submit` listener for the Kiro_Form, one `click` listener for the Source_Control buttons, and one `click` listener for the Reestimate_Button.

## Data Models

```js
/**
 * @typedef {'frontend'|'backend'|'infra'|'docs'|'testing'} Area
 * @typedef {Area|'general'} Strength
 * @typedef {{ kind: 'manual' } | { kind: 'imported', area: Area | null }} RowOrigin
 * @typedef {{
 *   tasks: string[], agents: string[], hours: (number|string)[][],
 *   strengths: Strength[], origins: RowOrigin[]
 * }} CrewData
 */
```

`origins[t]` always has the same length as `tasks`; `strengths[a]` always has the same length as `agents`. Every `crew.js` and `import-crew.js` function that changes `tasks` or `agents` keeps both arrays in lock-step (Requirement 2.8), the same discipline `hours` already follows. `Issue` and `Kiro_Task` (described in Components and Interfaces) are internal to `github.js`/`kirotasks.js` and `events.js`, and are never stored in `state.js` beyond the single call that consumes them — `import-crew.js`'s converters are the only place an `Issue`/`Kiro_Task` list is turned into a `CrewData`. The Share_Hash payload gains one field, `s` (the `strengths` array), alongside the existing `v`/`t`/`a`/`h` fields; `Row_Origin` has no representation in the payload at all (Requirement 15.9).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Word splitting and neighbour joining match the stated rule

*For any* string built by joining an arbitrary list of alphanumeric words with arbitrary non-alphanumeric separators, `wordsOf` on the joined string returns exactly that list of words, lower-cased (so `"front-end"` gives `["front", "end"]`). `termsOf` on the same string returns those words followed by each pair of neighbouring words joined, in order (so `"front-end"` gives `["front", "end", "frontend"]`), and a single word gives just itself.

**Validates: Requirements 4.1, 4.2**

### Property 2: Area is the first table-order match, or none

*For any* set of task strings assembled from zero or more keywords (each optionally mixed-case, embedded among non-keyword words) drawn from `KEYWORD_TABLE`, where a keyword may also be written split into two neighbouring parts by a hyphen or a space (for example `"front-end"`, `"front end"`, `"back end"`), `areaFor` returns the Area of the earliest `KEYWORD_TABLE` entry that contributed a keyword, or `null` if no entry contributed one. Pinned cases: `"front-end"` gives frontend, `"Fix front-end form"` gives frontend, `"back end api"` gives backend, `"frontend"` gives frontend, `"backend"` gives backend.

**Validates: Requirements 4.2, 4.3, 4.4**

### Property 3: A keyword inside a longer word does not match

*For any* string whose words each contain a keyword inside them but are not equal to it (for example `"build"` contains `"ui"`, `"decision"` contains `"ci"`), and where no word and no joined neighbour pair equals a keyword, `areaFor` returns `null`.

**Validates: Requirements 4.3**

### Property 4: Area is order-independent

*For any* list of strings, permuting the list in any order does not change the result of `areaFor`.

**Validates: Requirements 4.5**

### Property 5: Estimator never throws

*For any* input at all — including non-array arguments, arrays containing non-string items, `null`, `undefined`, empty strings, or very long strings — `areaFor`, `hoursFor` and `hoursMatrix` never throw, and `areaFor` always returns an Area key or `null`.

**Validates: Requirements 4.6**

### Property 6: Hours follow the Area/Strength rule table

*For all* Areas (including no Area) and all Strengths, `hoursFor(area, strength)` equals `HOURS_MATCH` when `strength === area`, `HOURS_GENERAL` when `strength === 'general'` and `area` is not `null`, `HOURS_NO_AREA` when `area === null`, and `HOURS_OTHER` otherwise; and for any list of Areas and Strengths, `hoursMatrix(areas, strengths)[a][t]` equals `hoursFor(areas[t], strengths[a])` for every cell, with every value one of the four constants (hence within `HOUR_MIN`..`HOUR_MAX` in `HOUR_STEP` steps).

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6**

### Property 7: Strength setter is pure and scoped to one agent

*For any* `CrewData` and any agent index and Strength value, `setStrength` returns a new `CrewData` whose `strengths` differs from the input only at that index, with `tasks`, `agents`, `hours` and `origins` unchanged, and the input `CrewData` left unmodified.

**Validates: Requirements 1.8, 2.2**

### Property 8: Agent count changes keep strengths in lock-step

*For any* `CrewData` and any target agent count, `setAgentCount`'s result has a `strengths` array the same length as its `agents` array; every newly added agent's Strength equals `DEFAULT_STRENGTHS[name] ?? 'general'` for its assigned default name, and every remaining (non-removed) agent keeps its prior Strength.

**Validates: Requirements 2.3, 2.4**

### Property 9: Renaming an agent keeps its Strength

*For any* `CrewData` and any agent index and new name, `setAgentName`'s result has the same `strengths[index]` as the input.

**Validates: Requirements 2.5**

### Property 10: Task and origin lists stay in lock-step

*For any* sequence of calls to `addTask`, `removeTask`, `setAgentCount`, `setStrength`, `setTaskName`, `setAgentName`, `setHour`, `issuesToCrewData`, `kiroTasksToCrewData` and `reestimateHours` starting from any valid `CrewData`, the result's `origins` array always has the same length as its `tasks` array, and `strengths` always has the same length as `agents`; `addTask`'s newly appended origin is always `{ kind: 'manual' }`.

**Validates: Requirements 2.8, 2.9**

### Property 11: isEdited reacts to Strength changes

*For any* `CrewData` equal to the Sample except that one agent's Strength has been changed to a different valid Strength, `isEdited` returns `true`; the unmodified Sample returns `false`.

**Validates: Requirements 2.7**

### Property 12: Label extraction follows the stated rules

*For any* array of label-shaped values (well-formed `{ name: string }` objects, objects with a non-string or empty-after-trim `name`, or non-object items), the Issue_Loader's `labels` output contains, in original order, exactly the trimmed names (cut to `LABEL_LENGTH_MAX`) of the well-formed, non-empty entries, capped at the first `LABEL_MAX`; a missing or non-array `labels` field on the issue produces an empty array.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6**

### Property 13: A constructed valid Kiro task line is always parsed

*For any* line built from a generated model (an indent string, a checkbox state, an optional `*`, a task number of one or more dot-joined digit groups with an optional trailing dot, and a title), `parseKiroTasks` on that single line (with either line-ending style) returns exactly one Kiro_Task whose `checked` matches the model's checkbox state and whose `name` equals the model's number, a space, and the title trimmed and cut to `KIRO_NAME_MAX`.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.8**

### Property 14: Non-task lines are skipped

*For any* line built from a generator of non-task shapes (blank, a `"Requirements:"`-prefixed line, a heading, or arbitrary prose without the marker-checkbox-number shape), `parseKiroTasks` returns no Kiro_Task for that line.

**Validates: Requirements 7.5**

### Property 15: The unfinished filter and the task cap are exact

*For any* document built from a generated sequence of valid task lines with mixed checked/unchecked state, `parseKiroTasks` with `onlyUnfinished: true` returns exactly the unchecked subset in document order (capped at `TASK_MAX`), and with `onlyUnfinished: false` returns all of them (capped at `TASK_MAX`), and a document with more than `TASK_MAX` valid lines always yields exactly `TASK_MAX` tasks matching the first `TASK_MAX` in document order.

**Validates: Requirements 7.6, 7.7**

### Property 16: Kiro_Parser never throws

*For any* string input at all — including non-task text, huge strings, and arbitrary Unicode — `parseKiroTasks` never throws and always returns an array of at most `TASK_MAX` items.

**Validates: Requirements 7.9**

### Property 17: Kiro import failure leaves the message set and the task count under the minimum

*For any* text that `parseKiroTasks` reduces to fewer than 2 tasks (including the empty string), submitting the Kiro_Form shows the fixed "Need at least 2 tasks." message and leaves `CrewData` unchanged; the shown message is always one of the small fixed set of known strings, never containing the raw pasted text.

**Validates: Requirements 8.2, 8.3, 8.6**

### Property 18: Changing the source leaves data untouched

*For any* `CrewData` and any typed text in both the GitHub_Form and the Kiro_Form, toggling the Source_Control any number of times, in either order, leaves `CrewData` and both forms' typed text unchanged.

**Validates: Requirements 9.9**

### Property 19: Import converters build a consistent, valid CrewData

*For any* array of Issues (each with `number`, `title`, `labels`) or Kiro_Tasks, and any starting `CrewData`, `issuesToCrewData`/`kiroTasksToCrewData` return a new `CrewData` that: names each task per its source's naming rule; keeps `crew.agents` and `crew.strengths` unchanged; sets each task's Area to `areaFor` on that row's labels (or `[title]`) and each `origins[t]` to `{ kind: 'imported', area }`; sets `hours` to `hoursMatrix(areas, crew.strengths)`; leaves its arguments unmodified; and passes `validateCrewData`.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8**

### Property 20: A failed import leaves CrewData unchanged

*For any* current `CrewData` and any not-ok `Issue_Result`, or any pasted text that yields fewer than 2 Kiro_Tasks, the `CrewData` after the attempted import equals the `CrewData` before.

**Validates: Requirements 11.6**

### Property 21: Area_Tag visibility matches Row_Origin exactly

*For any* task whose `RowOrigin` is `manual`, `imported` with an Area, or `imported` with no Area, the rendered Area_Tag is absent, present with the Area's display name, or absent, respectively — and never shows raw label or title text.

**Validates: Requirements 12.1, 12.2, 12.3, 16.3**

### Property 22: Source_Note and Reestimate_Button visibility matches "any imported row"

*For any* `CrewData`, the Source_Note is shown if and only if at least one task has an `imported` Row_Origin, and the Reestimate_Button is shown under exactly the same condition.

**Validates: Requirements 13.1, 13.2, 14.1, 14.2**

### Property 23: Re-estimating overwrites only imported rows, from their stored Area

*For any* `CrewData` with a mix of `manual` and `imported` rows (including rows holding an in-progress string or invalid hour value), `reestimateHours`'s result has, for every `imported` row, every agent's hour equal to `hoursFor(origins[t].area, strengths[a])`; every `manual` row's hours, and every task's name, Strength and `RowOrigin`, are unchanged from the input.

**Validates: Requirements 14.3, 14.4, 14.5, 14.7**

### Property 24: Re-estimating is idempotent

*For any* `CrewData`, applying `reestimateHours` twice in a row produces a result deeply equal to applying it once.

**Validates: Requirements 14.8**

### Property 25: Share round trip preserves Strengths

*For all* valid `CrewData`, `decodeCrewData(encodeCrewData(crew))` returns a `CrewData` with `tasks`, `agents`, `hours` and `strengths` equal to the original's.

**Validates: Requirements 15.1, 15.6**

### Property 26: Version 1 payloads decode with every agent General

*For any* valid version-1 payload (the existing `{ v: 1, t, a, h }` shape, no `strengths` field), `decodeCrewData` returns a `CrewData` whose `strengths` is `'general'` for every agent.

**Validates: Requirements 15.3**

### Property 27: Malformed version-2 strengths, or an unsupported version, decode to null

*For any* version-2 payload whose `strengths` array has a length different from its `agents` array, or contains a value outside the valid Strength set, `decodeCrewData` returns `null`; and for any payload whose version is neither `1` nor `2`, `decodeCrewData` returns `null`.

**Validates: Requirements 15.4, 15.5**

### Property 28: Decode never throws, for any input

*For any* input at all — non-string, empty, over-length, malformed base64url, malformed UTF-8, malformed JSON, or any well-formed-but-wrong-shaped payload — `decodeCrewData` returns `null` or a valid `CrewData` and never throws.

**Validates: Requirements 15.8**

### Property 29: A loaded share link carries no imported Row_Origin

*For any* valid `CrewData` that includes at least one task, loading it from its own Share_Hash produces a `CrewData` in which every task's `RowOrigin` is `manual`.

**Validates: Requirements 15.9**

### Property 30: Worst-case Share_Hash length with Strengths included

*For* `CrewData` at the maximum shape (`TASK_MAX` tasks, `AGENT_MAX` agents, 40-character names, every agent's Strength set to the longest Strength key), `encodeCrewData` produces a Share_Hash no longer than `HASH_MAX_LENGTH`.

**Validates: Requirements 15.7**

### Reflection on redundant properties

Several prework items collapsed into single properties above: the three Row_Origin branches for the Area_Tag (12.1-12.3) became one "if-and-only-if-and-which" property (Property 21) rather than three; the Source_Note and Reestimate_Button's identical "at least one imported row" condition (13.1/13.2 and 14.1/14.2) were kept as one combined property (Property 22) since both controls key off the exact same predicate; the re-estimate overwrite rule and its "everything else is unchanged" counterpart (14.3-14.5 and 14.7) became one property (Property 23) since they describe the same operation's full before/after contract; and the version-2-strengths-shape check and the version-not-1-or-2 check (15.4/15.5) were combined (Property 27) since both are "decode rejects a structurally invalid payload" cases checked by the same function with the same `try`-free shape logic. Property 2 subsumes what would otherwise be a separate "returns no Area for an empty list" property (4.4), since an empty list contributes no keyword under the same rule.

## Error Handling

- **Estimator** (`estimate.js`) is a total function over its documented input shapes; `areaFor` treats any non-array/non-string-item input as contributing no words rather than throwing, and `hoursFor`/`hoursMatrix` only branch over the fixed key sets (Property 5).
- **Kiro_Parser** (`kirotasks.js`) wraps its line-processing in a `try/catch` returning `[]` on any unexpected failure, matching the Issue_Loader's own never-throw contract (Property 16).
- **Issue_Loader** keeps its existing `try/catch`-wrapped never-throw contract from `ghostcrew-import-share`; label parsing (`labelsOf`) is itself total (any non-conforming shape maps to a dropped label or an empty array), so it adds no new throw path (Property 12).
- **Share_Codec**'s `decodeCrewData` keeps its single `try/catch`; the new `strengths` field is checked for length and membership inside the same `toCrewDataOrNull` shape check that already rejects malformed `tasks`/`agents`/`hours`, so it cannot introduce a new throw path (Property 28).
- Every visitor-facing message for the Kiro_Form (`MSG_KIRO_TOO_LONG`, `MSG_KIRO_TOO_FEW`, the success template) is one of the fixed strings in `data.js`; none of them, nor the Area_Tag, ever echo pasted text, a fetched title, or a fetched label (Property 17, Property 21; Requirement 16).
- A failed GitHub import, a failed Kiro import, and an over-length Kiro paste all leave `ui.crew` untouched — `onCrewChanged` is only called on the success branch of each handler (Property 20).

## Testing Strategy

**Dual approach**: property-based tests (fast-check, the same library already used throughout `apps/agents`) cover the universal claims in **Correctness Properties**; unit tests cover fixed enumerated mappings, specific wiring sequences, and the pinned examples the requirements call out by name (the `"front-end"` split, `"build"`/`"ui"`, `"decision"`/`"ci"`).

**Property tests** (minimum 100 iterations each, tagged `// Feature: ghostcrew-strengths, Property N: <text>` immediately above the `it(...)` block, matching the convention in `crew-ef1.test.js`):

| File | Test | Property |
|---|---|---|
| `estimate.test.js` | word-splitting over generated word/separator lists | Property 1 |
| `estimate.test.js` | `areaFor` over generated keyword mixes, table-order tie-break | Property 2 |
| `estimate.test.js` | `areaFor` over superstring/substring non-matches | Property 3 |
| `estimate.test.js` | `areaFor` over permuted string lists | Property 4 |
| `estimate.test.js` | `areaFor`/`hoursFor`/`hoursMatrix` over adversarial input | Property 5 |
| `estimate.test.js` | `hoursFor`/`hoursMatrix` over the full Area×Strength space | Property 6 |
| `crew.test.js` | `setStrength` over generated `CrewData`/index/value | Property 7 |
| `crew.test.js` | `setAgentCount` over generated counts | Property 8 |
| `crew.test.js` | `setAgentName` over generated names | Property 9 |
| `crew.test.js` and `import-crew.test.js` | a sequence of generated edit-function and converter calls | Property 10 |
| `crew.test.js` | `isEdited` over a single-Strength-changed `CrewData` | Property 11 |
| `github.test.js` | `fetchOpenIssues` over generated label shapes via Fake_Fetch | Property 12 |
| `kirotasks.test.js` | model-based generated valid task lines | Property 13 |
| `kirotasks.test.js` | generated non-task lines | Property 14 |
| `kirotasks.test.js` | generated mixed-checkbox documents, and over-12-task documents | Property 15 |
| `kirotasks.test.js` | `parseKiroTasks` over adversarial string input | Property 16 |
| `events-import.test.js` (new) | Kiro submit over generated under-2-task text | Property 17 |
| `events-import.test.js` | source toggling over generated `CrewData`/text pairs | Property 18 |
| `import-crew.test.js` | `issuesToCrewData`/`kiroTasksToCrewData` over generated issues/tasks | Property 19 |
| `events-import.test.js` | import handlers over generated failing outcomes | Property 20 |
| `render-import.test.js` (new) | Area_Tag over generated `RowOrigin` values | Property 21 |
| `render-import.test.js` | Source_Note/Reestimate_Button visibility over generated `CrewData` | Property 22 |
| `import-crew.test.js` (new) | `reestimateHours` over generated mixed-origin `CrewData` | Property 23 |
| `import-crew.test.js` | `reestimateHours` applied twice | Property 24 |
| `share.test.js` | round-trip over generated `CrewData` including strengths | Property 25 |
| `share.test.js` | decode over generated version-1 payloads | Property 26 |
| `share.test.js` | decode over generated malformed-strengths/bad-version payloads | Property 27 |
| `share.test.js` | decode over adversarial input | Property 28 |
| `events.test.js` or `app.test.js` | loading a `CrewData` from its own Share_Hash | Property 29 |
| `share.test.js` | encode at the maximum shape with strengths | Property 30 |

**Unit/example tests** (new or extended):

- `estimate.test.js`: one example per Area (frontend, backend, infra, docs, testing) plus the no-match case, case-insensitive whole-word examples, a table-order tie example, the pinned `"build"`/`"ui"` and `"decision"`/`"ci"` non-match examples, the pinned `"ui-bug"` → frontend example, and the pinned neighbour-join examples: `"front-end"` → frontend, `"Fix front-end form"` → frontend, `"back end api"` → backend, `"frontend"` → frontend, `"backend"` → backend (Requirement 20.1, 20.2).
- `kirotasks.test.js`: a real snippet from `.kiro/specs/ghostcrew-custom/tasks.md`, plus checked/unchecked/optional-`*`/nested-number examples, a skipped `"Requirements:"` line, the exact 40-character trim boundary, the 12-task cap, the fewer-than-2-tasks case, and input longer than `KIRO_INPUT_MAX` (Requirement 20.4).
- `github.test.js`: Fake_Fetch examples for labels parsed/trimmed/capped, and missing/malformed labels giving an empty list (Requirement 20.6).
- `share.test.js`: a version-1 link still decoding with every agent `'general'` (pinned example alongside Property 26) (Requirement 20.7).
- `crew.test.js`: the strength setter and Row_Origin handling across add/remove/Reset. `import-crew.test.js`: both import converters and the re-estimate idempotence example (Requirement 20.8).
- `render-table.test.js`/`render-import.test.js`: the Strength_Select's option list and order, its visible "Strength" text, the Area_Tag for an Area/no Area/manual row, and the Source_Note text (Requirement 20.9).
- `events-import.test.js`: the Reestimate_Button overwriting imported rows and leaving manual rows unchanged through `onCrewChanged`, and the Kiro import / Source_Control wiring (Requirement 20.10).
- `separation.test.js`: `estimate.js`, `kirotasks.js` and `import-crew.js` added to `PURE`; `render-import.js` added to `RENDER`; `events-import.js` and the four other new files added to `CHECKED_FOR_EVAL`.

**No real network**: every GitHub test continues to use a Fake_Fetch; no test calls the real network, `fetch`, `history.replaceState`, or `navigator.clipboard` (Requirement 20.11). Running `npx vitest run` must pass, including the updated Separation_Test (Requirement 20.12).
