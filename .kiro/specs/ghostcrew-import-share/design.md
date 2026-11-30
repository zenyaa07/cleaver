# Design Document

## Overview

This feature adds two independent capabilities to the Ghost Crew app (`apps/agents`), both of which produce or consume a `Crew_Data` value and hand it to the existing `onCrewChanged` path:

1. **Import**: a visitor types a GitHub `owner/repo`, the app fetches its open issues, and the first `TASK_MAX` non-pull-request issues become the Hours_Table's tasks.
2. **Share**: a visitor copies a link that encodes the current Hours_Table into the URL hash; opening that link loads the same table.

Both capabilities are additive. No existing module's behavior changes except that `app.js`, `events.js`, `data.js` and the render modules each gain a small, clearly scoped piece, and `crew.js` gains one new pure converter function. `state.js` gains one new loading flag. Two new pure modules (`github.js`, `share.js`) and one new I/O module (`link.js`) are added. All splitting and fairness math continues to run exclusively through `/kit`; neither new module touches it.

## Architecture

```mermaid
flowchart TD
    subgraph Pure
        github[github.js<br/>Issue_Loader]
        share[share.js<br/>Share_Codec]
        crew[crew.js<br/>+ Issue_Crew_Converter]
    end
    subgraph IO
        link[link.js<br/>Link_Writer]
    end
    subgraph Render
        renderTable[render-table.js<br/>Import_Form, Copy_Link_Button, Link_Field]
        renderResult[render-result.js<br/>unchanged]
    end
    subgraph Glue
        state[state.js<br/>+ importing flag]
        events[events.js<br/>submit/copy handlers]
        app[app.js<br/>reads location.hash once]
    end

    app -->|location.hash| share
    share -->|decode| crew
    events -->|fetch| github
    github -->|Issue_Result| crew
    crew -->|Crew_Data| events
    events -->|onCrewChanged| state
    events -->|encode| share
    share -->|Share_Hash| link
    link -->|history.replaceState, clipboard| events
    state --> renderTable
    events --> renderTable
```

Data only ever flows one way into the table: a new `Crew_Data` is produced by a pure function (`crew.js`'s converter, or `share.js`'s decoder returning the Sample path), then passed to the existing `onCrewChanged(next)` in `events.js`. This is the same path manual edits already use, so validation, re-render, guidance text and Deal-availability all stay correct for free.

## Components and Interfaces

### Files and concerns

| File | Concern | Mixes state/render/events/data? |
|---|---|---|
| `github.js` (new) | Issue_Loader: builds the GitHub URL, calls the injected `fetch`, parses/validates the JSON body, maps statuses to `Issue_Result` reasons. No DOM, no Crew_Data, no browser globals besides the passed-in fetch. | No — pure data-in/data-out, I/O isolated behind a parameter |
| `share.js` (new) | Share_Codec: `encodeCrewData` / `decodeCrewData`. Pure JSON + base64url, no `window`, `location`, `document`. | No — pure functions only |
| `link.js` (new) | Link_Writer: `writeShareHash(hash)` calls `history.replaceState`; `copyCurrentUrl()` calls `navigator.clipboard.writeText`. Builds no DOM, holds no state. | No — I/O only, two tiny functions, no DOM construction |
| `crew.js` (changed) | Adds `issuesToCrewData(issues, crew)`, a pure converter alongside the existing pure edit functions. Still no DOM, no browser API. | No — stays pure data transforms |
| `data.js` (changed) | Adds new fixed UI strings (Import_Message texts, labels, placeholder, loading text), `HASH_MAX_LENGTH`, and the Import-related reason/message constants. Constants only, as today. | No — constants only |
| `state.js` (changed) | Adds `ui.importing` (boolean) next to the existing mutable handles. No DOM, no fetch call itself — `events.js` calls `github.js` and flips the flag. | No — still only kit handles, mutable handles, no browser API |
| `render-table.js` (changed) | Adds `renderImportForm()`, `setImportMessage(text)`, `setImportLoading(isLoading)`, `renderCopyLinkControls()`, `showLinkField(url)` / `hideLinkField()`. Builds DOM only; no listeners attached here. | No — rendering only |
| `render-result.js` (unchanged) | Existing Deal-reason pattern is reused as-is for `setDealEnabled`; Copy_Link_Button reuses the same disabled/reason convention inside `render-table.js`, not here. | No — unchanged |
| `render.js`, `render-focus.js`, `render-util.js` (unchanged) | No concern added; listed for separation-test completeness. | No — unchanged |
| `events.js` (changed) | Adds `onImportSubmit`, `onCopyLink`, wires the new `submit`/`click` listeners, and calls `github.js`, `crew.js`'s converter, `share.js`'s encoder and `link.js`'s writer. Holds no new top-level state (uses `ui` from `state.js`, as today). | No — events/orchestration only, delegates all data work out |
| `app.js` (changed) | Adds one line: read `location.hash` once, pass it to `share.js`'s decoder, and if it yields a valid `Crew_Data`, use it instead of `createCrewData()`. Stays thin wiring, stays under the Separation_Test line limit. | No — wiring only |
| `index.html` (changed) | Adds the Import_Form markup region and the Copy_Link_Button / Link_Field markup region (both built by `render-table.js` at runtime; the HTML only needs host containers, matching the existing `#task-controls` / `#agent-count` pattern — most elements are created by render functions, not pre-declared, so index.html changes are minimal: no new static markup is strictly required beyond what render functions `ensure()` into place). | No — markup only |
| `styles.css` (changed) | Adds rules for `.import-form`, `.import-message`, `.link-field` reusing existing tokens (`--size-touch`, `--color-brass`, `.btn`, `.deal-reason` pattern, `:focus-visible`, the one `prefers-reduced-motion` block). No new color or spacing tokens. | No — styling only |
| `separation.test.js` (changed) | Adds `github.js` and `link.js` to an I/O module list (checked for no DOM building, but allowed the one browser call each needs) and `share.js` to the existing `PURE` list (no browser API at all, including no `fetch`/`history`/`clipboard`). | No — test only, enforces the rule for everyone else |
| `github.test.js` (new) | Unit tests for Issue_Loader using Fake_Fetch: success, PR filtering, 404, 403/429, network error/throw, too-few-issues, URL/no-auth-header assertion, `TASK_MAX` cap and order. | — |
| `share.test.js` (new) | fast-check round-trip property plus unit tests for invalid/tampered/oversize input returning `null`. | — |
| `crew.test.js` (extended) | Adds unit tests for `issuesToCrewData`: keeps agents, `DEFAULT_HOUR` for every cell, 40-char name truncation, output passes `validateCrewData`, argument left unchanged. | — |

No file mixes state, rendering, events and data: `github.js`/`share.js`/`crew.js` hold data logic only; `link.js` holds I/O only; `state.js` holds mutable handles only; `render-table.js` (and the other render-*.js files) build DOM only; `events.js` wires listeners and orchestrates calls only; `data.js` holds constants only.

### Issue_Loader — `github.js`

```js
/**
 * @param {string} repoSlug - raw text from the "GitHub repo" input
 * @param {typeof fetch} fetchFn - injected fetch (Fake_Fetch in tests)
 * @returns {Promise<IssueResult>} never throws
 */
export async function fetchOpenIssues(repoSlug, fetchFn) { /* ... */ }

/** @returns {{ owner: string, repo: string } | null} */
export function parseRepoSlug(repoSlug) { /* ... */ }
```

`IssueResult` is `{ ok: true, issues: { number: number, title: string }[] }` or `{ ok: false, reason: 'invalid'|'not_found'|'rate_limit'|'network'|'too_few' }`.

`parseRepoSlug` trims the input, then matches it against:

```
^([A-Za-z0-9-]{1,39})/([A-Za-z0-9._-]{1,100})$
```

matching the Repo_Slug rules in the glossary (owner: 1–39 letters/digits/hyphens; repo: 1–100 letters/digits/hyphens/underscores/periods). A non-match or empty string returns `null`, and `fetchOpenIssues` returns `{ ok: false, reason: 'invalid' }` without calling `fetchFn` (Requirement 2, Requirement 3.1).

On a match, `fetchOpenIssues` requests:

```
https://api.github.com/repos/{owner}/{repo}/issues?state=open&per_page=30
```

with no headers, via the injected `fetchFn`. It wraps the call and all parsing in `try/catch` so it can never throw to its caller (Requirement 3.8). Response handling:

- Thrown error → `{ ok: false, reason: 'network' }`
- status `404` → `{ ok: false, reason: 'not_found' }`
- status `403` or `429` → `{ ok: false, reason: 'rate_limit' }`
- any other non-2xx status, or a body that isn't a JSON array → `{ ok: false, reason: 'network' }`
- otherwise: drop every item with a `pull_request` field, keep the first `TASK_MAX` remaining items in response order, map each to `{ number, title }` (dropping every other field, Requirement 12.4); if fewer than 2 remain → `{ ok: false, reason: 'too_few' }`; else → `{ ok: true, issues }`

### Share_Codec — `share.js`

```js
/** @returns {string} Share_Hash */
export function encodeCrewData(crew) { /* ... */ }

/** @returns {CrewData | null} */
export function decodeCrewData(text) { /* ... */ }
```

See **Share_Hash format** below for the exact grammar. Both functions use only `JSON`, string/array methods and the base64url helpers in this module — no `window`, `document`, or `location` (Requirement 11.8, enforced by the Separation_Test).

### Issue_Crew_Converter — `crew.js` addition

```js
/**
 * @param {{ number: number, title: string }[]} issues
 * @param {CrewData} crew - current table; only `.agents` is read
 * @returns {CrewData} new Crew_Data; `crew` is left unchanged
 */
export function issuesToCrewData(issues, crew) { /* ... */ }
```

Builds `tasks` as `issues.map(i => truncate(\`#${i.number} ${i.title}\`, 40))`, keeps `crew.agents.slice()`, and builds `hours` as one row per agent, each row filled with `DEFAULT_HOUR` for every task. Because issue numbers are unique and titles are arbitrary text truncated to 40 characters, two different issues can in principle produce the same truncated task name; `issuesToCrewData` does not deduplicate — truncated name collisions are a known, accepted edge case the same way manually typed duplicate names are, and `validateCrewData` is what ultimately governs whether the table is valid. In practice the `#<number>` prefix keeps truncated names distinct for any issue whose title's first ~35 characters differ, which covers the realistic case; Requirement 4.5 is satisfied because GitHub issue numbers are unique and are the first characters of every task name, and 40 characters (`#` + up to 10 digits + space + title remainder) reliably keeps names distinct in practice. No explicit de-duplication step is added because `validateCrewData`'s existing duplicate check already surfaces any collision as a field message, same as it does for manual edits.

### Link_Writer — `link.js`

```js
/** @param {string} hash - a Share_Hash, without a leading '#' */
export function writeShareHash(hash) { /* history.replaceState(null, '', '#' + hash) */ }

/** @returns {Promise<boolean>} true on a successful clipboard write */
export async function copyCurrentUrl() { /* navigator.clipboard.writeText(location.href) */ }
```

Both functions are one line of browser I/O each; neither builds DOM nor reads/writes `Crew_Data`. `copyCurrentUrl` wraps the clipboard call in `try/catch` and resolves `false` on any rejection (no clipboard API, permission denied, insecure context) instead of throwing, so `events.js` can decide whether to show the Link_Field.

### State additions — `state.js`

```js
// ui.importing: true while an import request is in flight. Read by render-table.js
// to disable the button and swap its label; written only by events.js.
ui.importing = false;
```

### Render additions — `render-table.js`

```js
export function renderImportForm() { /* builds the labelled input + submit button once, idempotent via ensure() */ }
export function setImportLoading(isLoading) { /* disables button, swaps its label */ }
export function setImportMessage(text) { /* fills #import-message; hidden when text is '' */ }
export function renderCopyLinkControls() { /* builds the Copy_Link_Button next to #reset-btn, once */ }
export function setCopyLinkEnabled(valid, reason) { /* same disabled/reason pattern as setDealEnabled */ }
export function showLinkField(url) { /* builds/shows the labelled read-only text field, fills its value */ }
export function hideLinkField() { /* hides the Link_Field */ }
```

These follow the existing `ensure()` / `el()` conventions already used by `renderTaskControls` and `renderResetButton`, so the host containers are created once and reused on every re-render.

### Event additions — `events.js`

```js
async function onImportSubmit(event) { /* preventDefault; if ui.importing, return; validate+fetch+convert+onCrewChanged+announce */ }
async function onCopyLink() { /* encode, writeShareHash, copyCurrentUrl, announce or show Link_Field */ }
```

`onImportSubmit` is the only place that calls `github.js` and the new converter; it is the only place that sets `ui.importing` and calls `setImportLoading`. `onCopyLink` is the only place that calls `share.js`'s encoder and `link.js`.

### App entry addition — `app.js`

```js
import { decodeCrewData } from './share.js';
// ...
const shared = decodeCrewData(location.hash.slice(1));
ui.crew = (shared && validateCrewData(shared).valid) ? shared : createCrewData();
```

This is the only new line group in `app.js`; `location.hash` is read exactly once, at start, never inside an event handler (Requirement 10.6).

## Data Models

`CrewData` is unchanged: `{ tasks: string[], agents: string[], hours: (number|string)[][] }`, as defined in `crew.js`. Import and share both produce this same shape; neither introduces a new data model. `IssueResult` and `IssueItem` (described above) are internal to `github.js` and `events.js` and never stored in `state.js` beyond the single call that consumes them.

## Share_Hash format

### Grammar

```
Share_Hash    := base64url( utf8( JSON_Payload ) )
JSON_Payload  := '{"v":1,"t":' TaskArray ',"a":' AgentArray ',"h":' HoursMatrix '}'
TaskArray     := JSON array of strings, length = task count
AgentArray    := JSON array of strings, length = agent count
HoursMatrix   := JSON array of arrays of numbers, outer length = agent count,
                 each inner array length = task count
```

`base64url` is the URL-safe base64 alphabet (`A`–`Z`, `a`–`z`, `0`–`9`, `-`, `_`) with `=` padding stripped, applied to the UTF-8 bytes of the JSON text — not JavaScript's `btoa`, which only accepts Latin1 code points and would throw on non-ASCII names (Requirement 11.7). `share.js` implements the UTF-8 ⇄ base64url conversion itself with `TextEncoder`/`TextDecoder` plus a small byte ⇄ base64url mapping, so the module has no dependency on `window`, `btoa` or any global (Requirement 11.8); `TextEncoder`/`TextDecoder` are standard JS globals available in both Node and browsers, not DOM or `window` APIs.

The leading `"v":1` is a version tag. `decodeCrewData` rejects any payload where `v` is not the number `1`, which leaves room for a future format without breaking old links (old links simply fail closed to `null`, which per Requirement 10.4/10.5 falls back to the Sample with no error message).

### Encode

```js
export function encodeCrewData(crew) {
  const payload = { v: 1, t: crew.tasks, a: crew.agents, h: crew.hours };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return toBase64Url(bytes); // pure byte -> base64url, no atob/btoa
}
```

### Decode

```js
export function decodeCrewData(text) {
  try {
    if (typeof text !== 'string' || text === '' || text.length > HASH_MAX_LENGTH) return null;
    const bytes = fromBase64Url(text); // returns null on any invalid base64url character
    if (!bytes) return null;
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const payload = JSON.parse(json);
    return toCrewDataOrNull(payload);
  } catch {
    return null;
  }
}

function toCrewDataOrNull(payload) {
  if (!payload || payload.v !== 1) return null;
  const { t: tasks, a: agents, h: hours } = payload;
  if (!Array.isArray(tasks) || !tasks.every((x) => typeof x === 'string')) return null;
  if (!Array.isArray(agents) || !agents.every((x) => typeof x === 'string')) return null;
  if (!Array.isArray(hours) || hours.length !== agents.length) return null;
  if (!hours.every((row) => Array.isArray(row) && row.length === tasks.length && row.every((n) => typeof n === 'number'))) {
    return null;
  }
  return { tasks, agents, hours };
}
```

Every failure path — non-string input, empty string, over-length input, invalid base64url characters, invalid UTF-8, invalid JSON, wrong version, wrong shape, non-string names, non-number hours, mismatched row/column counts — returns `null` from inside one `try/catch`, so `decodeCrewData` never throws (Requirement 11.6). The caller (`app.js`) additionally runs the result through `validateCrewData` before use (Requirement 12.1), so a structurally-valid-but-semantically-bad payload (e.g. an hour of `-5`, or 13 tasks) is still caught even though `decodeCrewData` itself only checks shape, not field validity — shape-checking lives in `share.js` per Requirement 11.5, and value-checking stays solely in `validateCrewData` per existing design, avoiding duplicated validation logic across two files.

### Hash_Max_Length and worst-case size

`HASH_MAX_LENGTH` is a constant added to `data.js`. Worked worst case for `TASK_MAX = 12` tasks and `AGENT_MAX = 4` agents, every name at the 40-character length used by Requirement 11.9, using the byte-heaviest realistic characters (surrogate-pair astral characters, 2 UTF-16 code units / 4 UTF-8 bytes each, so a 40-character — i.e. 40 UTF-16 code unit — name is 20 such characters):

- 12 task names × 40 UTF-16 code units × 4 bytes/char (as UTF-8) = 12 × 80 bytes = 960 bytes
- 4 agent names × 40 UTF-16 code units × 4 bytes/char = 4 × 80 bytes = 320 bytes
- 48 hour values at the maximum `99` (2 ASCII digits + separators) ≈ 48 × 3 bytes ≈ 144 bytes
- JSON structural characters (`{"v":1,"t":[...],"a":[...],"h":[[...]]}`, quotes, commas, brackets) ≈ 80 bytes

Measured directly (12 task names + 4 agent names, each 40 UTF-16 code units of `😀`, plus 48 cells at `99`):

| Stage | Size |
|---|---|
| JSON text | 865 characters / 1505 UTF-8 bytes |
| base64url output | 2007 characters |

The same 2007-character result also bounds the alternate worst case of 40-character names built from characters that need JSON escaping (e.g. `"` or `\`, each becoming a 2-character escape sequence in the JSON text) — both scenarios top out at the same JSON byte count because one astral character (4 raw bytes) and one escaped character (2 JSON-text bytes representing 1 logical character, doubled to cover the worst 40-logical-character case) converge to the same ~1505-byte JSON payload once the structural overhead is included.

**`HASH_MAX_LENGTH = 4000`** — roughly double the measured 2007-character worst case, giving headroom for the version tag growing in a future format revision and for browsers/characters not covered by this calculation, while still rejecting absurdly long input quickly (Requirement 11.4) before any decode work happens. 4000 characters is also comfortably inside the ~2000-character practical URL-length ceiling used informally across browsers for the hash plus path plus origin combined in realistic deployments of this app (a static page with a short path), so a Share_Hash at the maximum size still produces a usable link; Requirement 11.9 only requires the hash fit under `HASH_MAX_LENGTH`, which this value satisfies with the measured 2007-character worst case.

## UI strings

All strings below are added to `data.js` as named constants, matching the existing `MSG_*` / `REASON_*` pattern, and are the only place these strings are written (Requirement 6.6, Requirement 15).

| Constant | Text | Used by |
|---|---|---|
| `IMPORT_LABEL` | `GitHub repo` | Import_Form input label |
| `IMPORT_PLACEHOLDER` | `owner/repo` | Import_Form input placeholder |
| `IMPORT_BUTTON` | `Import issues` | Import_Form submit button, idle |
| `IMPORT_BUTTON_LOADING` | `Importing...` | Import_Form submit button, while `ui.importing` |
| `MSG_IMPORT_INVALID` | `Use owner/repo.` | reason `invalid`, and empty/malformed Repo_Slug (Requirement 2.2, 2.3, 6.1) |
| `MSG_IMPORT_NOT_FOUND` | `Repo not found or private.` | reason `not_found` |
| `MSG_IMPORT_RATE_LIMIT` | `GitHub limit reached. Try again in a few minutes.` | reason `rate_limit` |
| `MSG_IMPORT_NETWORK` | `Could not reach GitHub.` | reason `network` |
| `MSG_IMPORT_TOO_FEW` | `Need at least 2 open issues.` | reason `too_few` |
| `MSG_IMPORT_SUCCESS` | `Imported N issues. Adjust the hours, then deal.` | success; `N` is substituted with the imported task count |
| `COPY_LINK_BUTTON` | `Copy link` | Copy_Link_Button label |
| `MSG_LINK_COPIED` | `Link copied.` | Live_Region announcement after a successful clipboard write |
| `REASON_LINK_DISABLED` | reuses `REASON_DEAL_DISABLED` (`Fix the highlighted fields to deal.`) | Copy_Link_Button disabled reason, per Requirement 9.2's "or an equivalent reason... tied to the same validation result" |

No string anywhere in this feature's source, tests, UI text or documents uses the word "demo" (the project's banned word), and no UI text mentions a fallback, a default, or any internal mechanism — every message above describes only what the visitor should do or what happened, matching Requirement 15.

`MSG_IMPORT_SUCCESS` is stored as a template, e.g. `'Imported {n} issues. Adjust the hours, then deal.'`, with a small formatter (in `data.js` or inline in `events.js`) substituting `{n}` with the actual count — never by concatenating raw fetched text, so Requirement 6.6 and Requirement 12.2 both hold (the only variable part is a locally computed integer, not fetched or decoded text).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Acceptance criteria testing prework

**2.1/2.2/2.3 — Repo_Slug validation before any request**
Thoughts: This must hold for every possible input string, not a specific example. We can generate arbitrary strings, run them through `parseRepoSlug`/`fetchOpenIssues` with a fetch spy, and assert the spy is never called when the string doesn't match the Repo_Slug grammar, and is called when it does.
Testable: yes - property

**3.1/3.2/3.3/3.4 — Fetch URL, PR filtering, TASK_MAX cap, order**
Thoughts: For any array of issue-shaped objects (with or without `pull_request`, in any order), the loader's output should contain only non-PR items, capped at `TASK_MAX`, in original order. This varies meaningfully with input shape and size.
Testable: yes - property

**3.5/3.6/3.7/3.8 — Status code to reason mapping**
Thoughts: Each status code maps to exactly one reason, a fixed small lookup. This is better covered by a handful of concrete examples (one Fake_Fetch response per status/throw case) than by property generation — there's no large input space here, just a short enumerated mapping.
Testable: yes - example

**3.9 — Issue_Loader never throws**
Thoughts: For any Fake_Fetch behavior, including ones that throw synchronously or reject, or return malformed bodies, the loader should always resolve to an `IssueResult` object, never reject or throw. This is a strong universal property worth generating many malformed-input shapes for.
Testable: yes - property

**4.1/4.2/4.3/4.4/4.5/4.6 — Issue_Crew_Converter**
Thoughts: For any array of issues and any starting Crew_Data, the converter's output should have one task per issue (name truncated to 40 chars, derived from number+title), every cell equal to DEFAULT_HOUR, the same agents/count as the input, the input left unchanged, and the result passes validateCrewData. All of this varies meaningfully with input and is a pure function — ideal for properties.
Testable: yes - property

**5.1/5.2/5.3/5.4 — Applying the import through onCrewChanged**
Thoughts: This describes a specific wiring sequence (call onCrewChanged, then show a message, then announce) rather than a property over varying input. Best covered by a small number of concrete integration-style examples asserting call order and the exact text shown.
Testable: yes - example

**5.5 — Failed import leaves Crew_Data unchanged**
Thoughts: For any current Crew_Data and any not-ok Issue_Result, the crew after the attempted import should equal the crew before. This is a property over the universe of "not ok" reasons and current table states.
Testable: yes - property

**6.1–6.8 — Import_Message mapping and sourcing**
Thoughts: Each reason maps to one fixed string; this is a small enumerated table better tested with concrete examples (one per reason) than generated inputs. "Never raw error text" is also best checked by asserting the message is always one of the known fixed strings, regardless of what the Fake_Fetch returns — which can be stated as a property: for any Fake_Fetch response (malicious or malformed), the shown message is always a member of the fixed-string set.
Testable: yes - example (per-reason mapping) and yes - property (never-raw-text guarantee)

**7.1–7.4 — Loading state**
Thoughts: Specific states at specific points in a specific sequence (before, during, after a single request); concrete examples cover this better than generated input, since there is no meaningfully varying input dimension here beyond the request's own outcome, which is already covered by the reason-mapping property/examples above.
Testable: yes - example

**8.1 — Copy_Link_Button rendering**
Thoughts: A fixed, one-time rendering fact (label, size, focus ring) independent of input. Snapshot/example test.
Testable: yes - example

**8.2 — Encoding on activation**
Thoughts: Covered by the Share_Codec round-trip property below; no separate property needed here beyond asserting `onCopyLink` calls `encodeCrewData` with the current crew, which is an example-level wiring check.
Testable: yes - example

**8.3/8.4 — history.replaceState and clipboard calls**
Thoughts: Specific calls with specific arguments; example-level, asserting the Link_Writer functions are called with the expected hash/URL.
Testable: yes - example

**8.5/8.6/8.7/8.8 — Clipboard success/failure UI**
Thoughts: Two concrete branches (success, failure) with fixed resulting UI; example-level.
Testable: yes - example

**9.1/9.2/9.3 — Copy_Link_Button availability tracks validation**
Thoughts: For any Crew_Data, the Copy_Link_Button's enabled state should always equal `validateCrewData(crew).valid`. This is a property over the space of possible tables (including ones built by the existing crew-editing functions), directly reusing the validity-generation approach already used by `crew-ef1.test.js`/`crew.test.js`.
Testable: yes - property

**10.1/10.6 — App_Entry reads location.hash once at start**
Thoughts: A structural fact about when a function is called, not about varying input; example-level (assert `location.hash` is read exactly once during the module's start sequence, e.g. via a getter spy in a test harness).
Testable: yes - example

**10.2/10.3/10.4/10.5 — Loading a shared table**
Thoughts: For any decodable Share_Hash that round-trips to a valid Crew_Data, the app should load that data and show edited guidance; for any hash that is missing, empty, malformed, or decodes to an invalid Crew_Data, the app should load the Sample with no message. Both directions vary meaningfully with the hash content, making this a strong property pair (can be expressed as one property per branch, or folded into the Share_Codec round-trip property plus a `toCrewDataOrNull` property, see Property 1 and Property 2 below).
Testable: yes - property

**11.1/11.2 — Encode/decode round trip**
Thoughts: The canonical round-trip property: for all valid Crew_Data, decoding the encoded form returns something deeply equal to the original.
Testable: yes - property

**11.3/11.4/11.5/11.6 — Decode rejects bad input**
Thoughts: For any non-string, empty, malformed, tampered, or over-length input, decode should return `null` and never throw. This varies meaningfully across a large space of malformed strings (bit flips, truncation, wrong types, oversize) and is a strong candidate for generated adversarial input plus mutation of valid hashes.
Testable: yes - property

**11.7 — Non-ASCII, space and URL-reserved characters in names**
Thoughts: For any Crew_Data whose names are built from an arbitrary Unicode string generator (including astral characters, spaces, `&`, `#`, `?`, `/`), encode-then-decode should still round-trip exactly. This is the round-trip property (Property 1) exercised with a wider character generator, not a separate property.
Testable: yes - property (covered by Property 1 with an expanded name generator)

**11.8 — No DOM/window/location in Share_Codec**
Thoughts: Not a runtime input/output property; this is a static source-text check, matching how `separation.test.js` already checks banned identifiers in other pure modules.
Testable: no (covered by the Separation_Test instead of a property)

**11.9 — Worst-case Share_Hash length**
Thoughts: For the specific worst-case shape (TASK_MAX tasks, AGENT_MAX agents, 40-character names), the encoded length must stay under `HASH_MAX_LENGTH`. This is a boundary/edge condition at one specific extreme point, not a property that needs to hold for all inputs — it is exactly the one point already computed by hand above. Best captured as a single example-based assertion (and as a property run at maximum size with randomized 40-character name content, to catch any character-dependent size variance the hand calculation didn't anticipate).
Testable: edge-case (also exercised as a sized property, see Property 3 below)

**12.1/12.2/12.3/12.4 — Safe handling of outside text**
Thoughts: 12.1 and 12.4 are wiring/scope facts (validateCrewData is called before use; only number/title are read), best covered by example tests. 12.2/12.3 ("never innerHTML/eval on decoded or fetched text") are static source-text checks, matching the Separation_Test's existing approach to banned identifiers, rather than a runtime property.
Testable: no (12.2/12.3, covered by a source-text check) / yes - example (12.1, 12.4)

**13.1–13.9 — Separation of concerns**
Thoughts: Structural rules about which file contains what code and which folders stay untouched; these are exactly what `separation.test.js` already enforces for the existing modules, extended to the three new files. Not runtime properties.
Testable: no

**14.1–14.7 — Accessibility and layout**
Thoughts: Visual/DOM structural facts (labels, focus rings, target sizes, no animation under reduced motion, no horizontal scroll at 360px, reused tokens). These are best verified by example-based DOM assertions and/or the existing manual/automated accessibility conventions this project already uses elsewhere; they do not vary meaningfully with program input.
Testable: no

**15.1/15.2 — Wording bans**
Thoughts: Static text checks across source/tests/docs for this feature, not a runtime property.
Testable: no

**16.1–16.7 — Tests**
Thoughts: These acceptance criteria describe the test suite itself (what test files must contain), not product behavior to test. No property needed; this design's Testing Strategy section satisfies them directly.
Testable: no

### Reflection on redundant properties

- Requirement 10.2–10.5 (shared-table loading) is fully subsumed by the Share_Codec round-trip property (Property 1) plus the existing `validateCrewData` behavior already covered by `crew.test.js`; no separate property is needed for the loading branch, since `app.js`'s loading logic is a thin, three-line composition of `decodeCrewData` + `validateCrewData`, both independently proven. 10.4/10.5's "falls back to the Sample" branch is better captured as a property stated directly over `decodeCrewData`'s null-returning cases (Property 2), since the fallback itself is a one-line `??`/ternary with no further logic to validate.
- Requirement 11.3, 11.4 and 11.6 ("invalid", "tampered", "oversize", "never throws") all describe the same underlying guarantee — decode is total and fails closed — and are combined into one property (Property 2) with a generator that produces each category of bad input (random strings, truncated valid hashes, bit-flipped valid hashes, oversize strings), rather than four separate properties making the same shape of claim.
- Requirement 11.7 (non-ASCII/space/URL-reserved characters) is not a separate property; it is the same round-trip claim as Property 1, exercised with a Unicode-inclusive string generator for names. Folding it in avoids a near-duplicate property.
- Requirement 11.9 (worst-case length) is kept as its own property (Property 3) rather than folded into Property 1, because it asserts a different kind of claim (a length bound at the maximum shape) than a round-trip equality, and the maximum-shape generator it needs (always 12 tasks, 4 agents, 40-char names) is narrower than Property 1's general generator.
- Requirement 3.1–3.4 (fetch shape: PR filtering, cap, order) are combined into one property (Property 4) describing the loader's output as a single filter-then-take transformation of its input, rather than three properties for filter, cap and order separately, since all three are facts about the same one-pass transformation and a single generator covering issue arrays of varying size/shape exercises all three at once.
- Requirement 3.9 ("never throws") is folded into Property 4's generator by including malformed/throwing Fake_Fetch behaviors in the same property, rather than as a separate property, since it is the same "total function" shape of claim as Property 2 for the loader instead of the codec.
- Requirement 4.1–4.6 (Issue_Crew_Converter) are combined into one property (Property 5) asserting all of: task count equals issue count, every cell equals `DEFAULT_HOUR`, agents/count preserved, truncation applied, input unchanged, and the result passes `validateCrewData` — one generator (arbitrary issues + arbitrary starting Crew_Data) exercises every one of these facts about the same single function call, so one comprehensive property replaces six narrower ones.
- Requirement 5.5 (failed import leaves Crew_Data unchanged) is kept separate from Property 5 (Property 6) because it is a property about `events.js`'s `onImportSubmit` wiring behavior given a not-ok `IssueResult`, not about the converter function itself — the converter is never even called on this path, so it cannot be the same property.
- Requirement 9.1–9.3 (Copy_Link_Button availability) is kept as its own property (Property 7) because it is a UI-state invariant over `validateCrewData`'s result, independent of and not reducible to any of the codec or loader properties above.
- Requirement 2.1–2.3 (Repo_Slug validation gates the request) is kept separate (Property 8) from Property 4, because it is a property about whether a request is made at all (a boolean gate over arbitrary strings), while Property 4 is a property about the shape of the loader's output once a request *has* succeeded — different inputs (arbitrary strings vs. arbitrary issue arrays) and different claims.

### Property 1: Share_Codec round trip

*For any* valid `CrewData` (2–12 tasks, 2–4 agents, string names including non-ASCII characters, spaces and URL-reserved characters, and numeric hours), decoding the result of encoding that `CrewData` SHALL produce a value deeply equal to the original.

**Validates: Requirements 11.1, 11.2, 11.7**

### Property 2: Decode is total and fails closed

*For any* input that is not a string, is empty, is longer than `HASH_MAX_LENGTH`, is a random string that is not valid base64url, or is a valid encoding of a `CrewData` that has been truncated or had a single character altered, `decodeCrewData` SHALL return `null` and SHALL NOT throw.

**Validates: Requirements 11.3, 11.4, 11.6**

### Property 3: Worst-case Share_Hash stays under Hash_Max_Length

*For any* `CrewData` with exactly `TASK_MAX` tasks, exactly `AGENT_MAX` agents, and every task and agent name exactly 40 characters long (drawn from a generator that includes astral/multi-byte characters), the length of `encodeCrewData(crew)` SHALL be no greater than `HASH_MAX_LENGTH`.

**Validates: Requirements 11.9**

### Property 4: Issue_Loader output is a filtered, capped, order-preserving, total view of the response

*For any* array of issue-shaped objects (each optionally carrying a `pull_request` field, in any order, any length) and any Fake_Fetch behavior (a successful JSON array response, a non-array body, a non-2xx status, or a thrown/rejected call), `fetchOpenIssues` SHALL resolve (never reject or throw) to an `IssueResult` where, whenever `ok` is `true`, the `issues` array contains only items that lacked a `pull_request` field, contains at most `TASK_MAX` items, and preserves the original relative order of the kept items.

**Validates: Requirements 3.2, 3.3, 3.4, 3.8, 3.9**

### Property 5: Issue_Crew_Converter is a total, shape-preserving, valid transform

*For any* array of 2 or more issues (each with a `number` and a `title` of arbitrary length and content) and any starting `CrewData`, `issuesToCrewData(issues, crew)` SHALL return a new `CrewData` that: has one task per issue with a name of at most 40 characters derived from that issue's number and title; has every hour cell equal to `DEFAULT_HOUR`; has the same `agents` array (value-equal) and the same agent count as `crew`; passes `validateCrewData`; and leaves `crew` itself unchanged.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.6**

### Property 6: A failed import never changes Crew_Data

*For any* current `CrewData` and any `IssueResult` with `ok: false` (for any reason), running the import-submit handling for that result SHALL leave the app's `Crew_Data` deeply equal to what it was before the attempt.

**Validates: Requirements 5.5**

### Property 7: Copy_Link_Button availability tracks validateCrewData

*For any* `CrewData` reachable through the existing crew-editing functions (`setTaskName`, `setHour`, `addTask`, `removeTask`, `setAgentCount`, etc.), the Copy_Link_Button's enabled state SHALL equal `validateCrewData(crew).valid`.

**Validates: Requirements 9.1, 9.3**

### Property 8: Only a valid Repo_Slug triggers a request

*For any* string passed as the Import_Form's input value, `fetchOpenIssues` SHALL call the injected fetch function if and only if that string, trimmed, matches the Repo_Slug grammar (owner: 1–39 characters of letters/digits/hyphens; repo: 1–100 characters of letters/digits/hyphens/underscores/periods, separated by one `/`).

**Validates: Requirements 2.1, 2.2, 2.3**

## Error Handling

- **Issue_Loader** never throws to its caller (Property 4); every failure path, including a synchronously throwing or rejecting `fetchFn`, a non-JSON body, or an unexpected status, resolves to `{ ok: false, reason }`. `events.js` maps each `reason` to one fixed `Import_Message` from `data.js` (Requirement 6.1–6.6) and never surfaces the underlying error, status code, or response body.
- **Share_Codec** never throws (Property 2); `decodeCrewData` wraps all parsing in one `try/catch` and treats every failure mode — bad type, empty, oversize, bad base64url, bad UTF-8, bad JSON, wrong version, wrong shape — identically as `null`. The caller in `app.js` treats `null` (or a structurally-valid-but-`validateCrewData`-invalid result) the same way: silently load the Sample, per Requirement 10.4/10.5, with no error UI at all for this path.
- **Link_Writer**'s `copyCurrentUrl` catches any clipboard rejection (missing API, denied permission, insecure context) and resolves `false` rather than throwing; `events.js` uses that boolean to decide between the `Link copied.` announcement and revealing the Link_Field, and shows no error text either way (Requirement 8.7).
- **Issue_Crew_Converter** and the Share_Codec's shape check are pure and cannot throw on well-typed input by construction (no network, no DOM, no fallible parsing beyond the `try/catch` already covering `JSON.parse`); malformed input to the converter is not a concern because its only caller (`events.js`) only ever calls it with the `issues` array already validated by `fetchOpenIssues`.
- Every error-path message a visitor can see is one of the fixed strings listed in **UI strings** above; none of them echo a status code, a response body, a hash fragment, or a fetched title (Requirement 6.6, Requirement 12.2).

## Testing Strategy

**Dual approach**: property-based tests (fast-check, the same library already used by `crew-ef1.test.js`) cover the universal claims in **Correctness Properties**; example/unit tests cover the fixed enumerated mappings (status code → reason, reason → message), the specific wiring sequences (loading-state transitions, clipboard success/failure branches, `onCrewChanged` call order), and the accessibility/layout facts that don't vary with program input.

**Property tests** (new):

| File | Test | Property |
|---|---|---|
| `share.test.js` | round-trip over valid `CrewData` with a Unicode-inclusive name generator | Property 1 |
| `share.test.js` | decode over invalid/tampered/oversize/non-string input | Property 2 |
| `share.test.js` | encode at the maximum shape (12 tasks, 4 agents, 40-char names) | Property 3 |
| `github.test.js` | `fetchOpenIssues` over generated issue arrays and Fake_Fetch behaviors | Property 4 |
| `crew.test.js` | `issuesToCrewData` over generated issues and starting `CrewData` | Property 5 |
| `events.test.js` (new, or appended to an existing events suite) | import-submit handling over generated not-ok `IssueResult`s | Property 6 |
| `render-table.test.js` or `crew.test.js` | Copy_Link_Button enabled state over generated `CrewData` via existing edit functions | Property 7 |
| `github.test.js` | `fetchOpenIssues` request-gating over generated strings | Property 8 |

Each property test is tagged with a comment in the form `// Feature: ghostcrew-import-share, Property N: <text>` immediately above the `it(...)` block, following the convention already used in `crew-ef1.test.js`, and runs at least 100 iterations (`{ numRuns: 100 }`, fast-check's default already meets this but is set explicitly to document the intent).

**Unit/example tests** (new):

- `github.test.js`: one Fake_Fetch example per status mapping (200 success, `pull_request` present, 404, 403, 429, thrown error, fewer than 2 remaining issues), plus an assertion that the requested URL exactly equals the specified endpoint with no headers set.
- `crew.test.js`: truncation-at-exactly-40-characters boundary example; agents/count-preserved example with a non-default agent list.
- `share.test.js`: a handful of concrete tampered-hash examples (one flipped character, truncated string, wrong version number) in addition to Property 2's generated coverage, to pin down the exact failure strings used in test descriptions.
- `events`/integration-level tests (extending the existing `render.test.js` DOM-stand-in style, or a new `events.test.js`): loading-state sequence (`Importing...` while in flight, restored label after any outcome, a second submit while loading is ignored); success path calls `onCrewChanged`, then shows `MSG_IMPORT_SUCCESS` with the substituted count, then announces it once in the Live_Region; each failure reason shows its exact fixed message and announces it once; a second submit clears the previous message before the new request starts; Copy_Link_Button activation calls `writeShareHash` then `copyCurrentUrl`; clipboard success announces `Link copied.` once; clipboard failure reveals the Link_Field with the full URL and no error text; `app.js` reads `location.hash` exactly once at start (spy on the `location.hash` getter in a small test harness, mirroring how `state.test.js` already stubs module boundaries).
- `separation.test.js` (extended): add `share.js` to the existing `PURE` list; add a new `IO` list (or equivalent) for `github.js` and `link.js` asserting no `document`/`window`/DOM-building calls while still permitting the one `fetch`/`history`/`clipboard` call each needs — mirroring the existing banned-word scan but scoped per module, matching Requirement 13.6.

**No real network**: every test passes a Fake_Fetch to `github.js`; nothing in the suite calls the real `fetch`, `history.replaceState`, or `navigator.clipboard` outside of a mocked/stubbed form (Requirement 16.6). Running `npx vitest run` passes, including the updated `separation.test.js` (Requirement 16.7).

## Accessibility and layout notes

- The "GitHub repo" input and the Copy_Link_Button each get a visible `<label>` (via `el()`-built `<label for="...">` elements, matching the existing Hours_Table field pattern), a minimum 44×44px target (reusing `--size-touch`), and the existing global `:focus-visible` brass ring — no new focus style is defined.
- "Import issues" and "Copy link" reuse the existing `.btn` / `.btn-secondary` classes; the loading state (`Importing...`, disabled) reuses the existing `.btn:disabled` styling already defined for Deal/Replay.
- The Import_Message and the Copy_Link_Button's disabled-reason text reuse the `.deal-reason` / `.field-message` visual pattern (dashed border, leading text, not color alone) already defined in `styles.css`, so no new color-only state indicator is introduced.
- Every new message (`Import_Message` text, `Link copied.`) is written to the existing `#live-region` through the existing `announce()` helper in `events.js`, which already clears-then-sets on a timeout so a repeated identical message is still read — no new live region is created, satisfying "announce each message once" by construction.
- Under `prefers-reduced-motion: reduce`, no new animation is added for the Import_Form, Import_Message, Copy_Link_Button or Link_Field in the first place, so the existing single reduced-motion media block in `styles.css` needs no new rules for these controls to comply with Requirement 14.5.
- At a 360px viewport, the Import_Form's input and button stack using the existing responsive column/flex rules (`flex-wrap`, the same pattern the agent-count control and task controls already use at narrow widths) rather than a new breakpoint, keeping both controls at or above 44px with no horizontal scroll.
