# Implementation Plan: Ghost Crew Import and Share

## Overview

Language: JavaScript (ES modules), matching the design. Work runs in this order: constants, pure modules (`crew.js` converter, `share.js`), I/O modules (`github.js`, `link.js`), state and render, then events, app entry, markup and styles, then the separation test, a browser check and a final test run.

Scope limits for every task: do not touch `kit/`, `mcp/`, `bench/` or `apps/chores`. Add no dependency. Make no commits. All new files and edits live in `apps/agents`. Never call the real network in any test. Do not use the project's banned word and do not mention a fallback in any UI text.

## Tasks

- [x] 1. Add constants to `apps/agents/data.js`
  - Add `HASH_MAX_LENGTH = 4000`.
  - Add the fixed strings from the design's UI strings table: `IMPORT_LABEL`, `IMPORT_PLACEHOLDER`, `IMPORT_BUTTON`, `IMPORT_BUTTON_LOADING`, `MSG_IMPORT_INVALID`, `MSG_IMPORT_NOT_FOUND`, `MSG_IMPORT_RATE_LIMIT`, `MSG_IMPORT_NETWORK`, `MSG_IMPORT_TOO_FEW`, `MSG_IMPORT_SUCCESS` (template with `{n}`), `COPY_LINK_BUTTON`, `MSG_LINK_COPIED`.
  - Add a reason-to-message map keyed by `invalid`, `not_found`, `rate_limit`, `network`, `too_few`. Reuse `REASON_DEAL_DISABLED` for the Copy link disabled reason.
  - Constants only. No functions that touch state, DOM or browser APIs.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 8.1, 9.2, 11.4, 13.7, 15.1, 15.2_

- [x] 2. Build the pure modules
  - [x] 2.1 Add `issuesToCrewData(issues, crew)` to `apps/agents/crew.js`
    - Task names are `#<number> <title>` cut to at most 40 characters.
    - Keep `crew.agents` (copied), fill every hour cell with `DEFAULT_HOUR`, return a new Crew_Data, leave the argument unchanged.
    - No DOM, no browser API, no duplicate-name handling beyond what `validateCrewData` already does.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 13.3_

  - [x] 2.2 Write tests for `issuesToCrewData` in `apps/agents/crew.test.js`
    - **Property 5: Issue_Crew_Converter is a total, shape-preserving, valid transform** (fast-check, `numRuns: 100`, tag comment `// Feature: ghostcrew-import-share, Property 5`).
    - Generator: 2 to 12 issues with arbitrary numbers and titles, plus a starting Crew_Data with 2 to 4 agents. Assert: one task per issue, each name at most 40 characters, every cell equals `DEFAULT_HOUR`, agents equal and same count, result passes `validateCrewData`, input unchanged (deep-frozen or cloned compare).
    - Unit examples: a name that is exactly 40 characters stays whole, a 41-character name is cut to 40, a non-default agent list is kept.
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 16.5**

  - [x] 2.3 Create `apps/agents/share.js`
    - `encodeCrewData(crew)` and `decodeCrewData(text)` per the design grammar: base64url of UTF-8 JSON `{v:1,t,a,h}`, using `TextEncoder`/`TextDecoder` and a hand-written byte to base64url mapping. No `btoa`, `atob`, `window`, `document`, `location`, `fetch`, `history` or `navigator`.
    - Decode returns `null` for non-string, empty, longer than `HASH_MAX_LENGTH` (checked before any decoding), bad characters, bad UTF-8, bad JSON, wrong version, wrong shape (string names, number hours, row and column counts). Wrap the whole decode in one `try/catch`. It never throws.
    - Import `HASH_MAX_LENGTH` from `data.js`.
    - _Requirements: 11.1, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 13.2_

  - [x] 2.4 Write the round-trip property test in `apps/agents/share.test.js`
    - **Property 1: Share_Codec round trip**
    - fast-check: any valid Crew_Data (2 to 12 tasks, 2 to 4 agents, numeric hours) with names from a Unicode-inclusive generator (astral characters, spaces, `&`, `#`, `?`, `/`, `%`) encodes then decodes to a deeply equal Crew_Data. Also assert the Share_Hash matches `^[A-Za-z0-9_-]*$`.
    - **Validates: Requirements 11.1, 11.2, 11.7, 16.1**

  - [x] 2.5 Write invalid, tampered and oversize tests in `apps/agents/share.test.js`
    - **Property 2: Decode is total and fails closed**
    - fast-check over: non-string values, empty string, random strings, valid hashes truncated, valid hashes with one character changed, strings longer than `HASH_MAX_LENGTH`. Assert `null` and no throw. Where a single changed character happens to decode to a still-valid shape, filter that case out by comparing with the original and requiring the shape check to fail.
    - Unit examples: one flipped character in a base64url payload that breaks the JSON, a truncated string, wrong version number, valid JSON with a string hour, a row with the wrong length, an input of `HASH_MAX_LENGTH + 1` characters of valid base64url returns `null`.
    - **Validates: Requirements 11.3, 11.4, 11.5, 11.6, 16.2**

  - [x] 2.6 Write the worst-case length test in `apps/agents/share.test.js`
    - **Property 3: Worst-case Share_Hash stays under Hash_Max_Length**
    - Generator: exactly `TASK_MAX` tasks, `AGENT_MAX` agents, every name exactly 40 characters including astral characters. Assert `encodeCrewData(crew).length <= HASH_MAX_LENGTH`.
    - **Validates: Requirements 11.9**

- [x] 3. Checkpoint - pure modules
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Build the I/O modules
  - [x] 4.1 Create `apps/agents/github.js`
    - `parseRepoSlug(text)` trims, then matches `^([A-Za-z0-9-]{1,39})/([A-Za-z0-9._-]{1,100})$`. Returns `{ owner, repo }` or `null`.
    - `fetchOpenIssues(repoSlug, fetchFn)` returns `{ ok:false, reason:'invalid' }` without calling `fetchFn` when the slug is bad. Otherwise it calls `fetchFn('https://api.github.com/repos/{owner}/{repo}/issues?state=open&per_page=30')` with no headers and no options.
    - Map 404 to `not_found`, 403 and 429 to `rate_limit`, a throw, any other non-success status or a non-array body to `network`. Drop items with `pull_request`, keep the first `TASK_MAX` in order, map to `{ number, title }` only, fewer than 2 gives `too_few`.
    - Never throw. No DOM, no global `fetch` reference (the function is a parameter).
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 12.4, 13.1_

  - [x] 4.2 Write Fake_Fetch example tests in `apps/agents/github.test.js`
    - Fake_Fetch only. A helper builds a fake response with `status`, `ok` and `json()`. Assert the real network is never reached (no use of the global `fetch`).
    - Cases: success (issues returned as `{ number, title }` only, extra fields dropped), pull requests skipped, 404 gives `not_found`, 403 gives `rate_limit`, 429 gives `rate_limit`, a thrown or rejected fetch gives `network`, a 500 gives `network`, a non-array body gives `network`, fewer than 2 issues after dropping pull requests gives `too_few`.
    - Request check: the fake receives exactly `https://api.github.com/repos/{owner}/{repo}/issues?state=open&per_page=30` and no headers argument.
    - Cap check: a response with more than `TASK_MAX` issues returns exactly `TASK_MAX` in response order.
    - Titles trimmed to 40: feed a long issue title through `fetchOpenIssues` and then `issuesToCrewData`, and assert every task name is at most 40 characters. (The cut itself lives in `crew.js`, so this test covers the loader and converter together.)
    - **Validates: Requirements 3.1 to 3.8, 4.1, 16.3, 16.4, 16.6**

  - [x] 4.3 Write property tests in `apps/agents/github.test.js`
    - **Property 4: Issue_Loader output is a filtered, capped, order-preserving, total view of the response**. Generated issue arrays (with and without `pull_request`) and generated Fake_Fetch behaviours (array body, non-array body, non-2xx status, throw, rejection). Assert it always resolves, and for `ok: true` the issues have no pull requests, are at most `TASK_MAX`, and keep relative order.
    - **Property 8: Only a valid Repo_Slug triggers a request**. For any generated string, the fake fetch is called if and only if the trimmed string matches the slug grammar.
    - **Validates: Requirements 2.1, 2.2, 2.3, 3.2, 3.3, 3.4, 3.8, 3.9**

  - [x] 4.4 Create `apps/agents/link.js`
    - `writeShareHash(hash)` calls `history.replaceState(null, '', '#' + hash)`.
    - `copyCurrentUrl()` awaits `navigator.clipboard.writeText(location.href)` inside `try/catch` and resolves `true` or `false`. It never throws.
    - No DOM construction, no state, no `document` or `window` references.
    - _Requirements: 8.3, 8.4, 8.6, 13.4_

- [x] 5. Add state and rendering
  - [x] 5.1 Add the loading flag to `apps/agents/state.js`
    - Add `ui.importing = false` next to the existing mutable handles. No DOM, no fetch.
    - _Requirements: 7.4_

  - [x] 5.2 Add the import form and copy link controls to `apps/agents/render-table.js`
    - Follow the existing `ensure()` and `el()` conventions. Build DOM only, attach no listeners, use no `innerHTML`, set text with `textContent` or input `.value`.
    - `renderImportForm()`: a `<form>` with a visible `<label for>` "GitHub repo", a text input with placeholder "owner/repo", an "Import issues" submit button, and an Import_Message element.
    - `setImportLoading(isLoading)`: disable the button and show "Importing..." while true, restore "Import issues" when false.
    - `setImportMessage(text)`: set the message text, hide the element when empty.
    - `renderCopyLinkControls()`: the "Copy link" button next to "Reset to sample". `setCopyLinkEnabled(valid, reason)`: same disabled and reason pattern as `setDealEnabled`.
    - `showLinkField(url)` and `hideLinkField()`: a read-only text input with a visible label that holds the full URL.
    - Call the new render functions from `render.js` where the table is rendered so they appear once and stay idempotent.
    - Keep the file free of top-level state objects (the Separation_Test checks this).
    - _Requirements: 1.1, 1.2, 1.3, 7.1, 7.3, 8.1, 8.6, 8.8, 9.1, 9.2, 9.3, 12.2, 12.3, 13.4, 14.1_

  - [x] 5.3 Write render tests in `apps/agents/render.test.js`
    - Use the existing DOM stand-in style in this file.
    - **Property 7: Copy_Link_Button availability tracks validateCrewData**. For Crew_Data built through `setTaskName`, `setHour`, `addTask`, `removeTask`, `setAgentCount`, the Copy link button is enabled exactly when `validateCrewData(crew).valid` is true, and the disabled reason equals the Deal reason.
    - Examples: label and placeholder text, `setImportLoading(true)` disables the button and shows "Importing...", `setImportLoading(false)` restores it, `setImportMessage('')` hides the message, `showLinkField(url)` fills the value and the field has a label.
    - **Validates: Requirements 1.2, 1.3, 7.1, 7.3, 8.8, 9.1, 9.3**

- [x] 6. Wire events, app entry, markup and styles
  - [x] 6.1 Add handlers to `apps/agents/events.js`
    - `onImportSubmit(event)`: `preventDefault`; return if `ui.importing`; clear the previous Import_Message; set `ui.importing` and `setImportLoading(true)`; call `fetchOpenIssues(input value, fetch)`; in `finally` clear the flag and `setImportLoading(false)`.
    - On `ok`: `onCrewChanged(issuesToCrewData(issues, ui.crew))`, then show and announce `MSG_IMPORT_SUCCESS` with `{n}` replaced by the task count, announced once in the Live_Region after `onCrewChanged` has run.
    - On not ok: show and announce the fixed message for the reason from `data.js`, leave `ui.crew` unchanged. Never show raw error text or status codes.
    - `onCopyLink()`: do nothing harmful when the crew is not valid. Otherwise `encodeCrewData(ui.crew)`, `writeShareHash`, `await copyCurrentUrl()`. On success announce `MSG_LINK_COPIED` once and hide the Link_Field. On failure show the Link_Field with the full URL and select its text, with no error text.
    - Attach the new `submit` and `click` listeners here and nowhere else. Call `setCopyLinkEnabled` from the same place `setDealEnabled` is called so both follow `validateCrewData`.
    - No new top-level state in this file.
    - _Requirements: 1.4, 2.2, 2.3, 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 7.1, 7.2, 7.3, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 9.1, 9.3, 12.1, 13.4, 14.2, 14.4_

  - [x] 6.2 Load a shared table in `apps/agents/app.js`
    - Read `location.hash.slice(1)` once at start, pass it to `decodeCrewData`, and use the result only if `validateCrewData(shared).valid`. Otherwise use the Sample. Show the edited guidance text when a shared table loads. Show no message about the hash in any other case.
    - Do not read `location.hash` anywhere else. Keep the file under the Separation_Test line limit (fewer than 60 lines) and at most one `document.` call.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 12.1, 13.5_

  - [x] 6.3 Add host markup and styles in `apps/agents/index.html` and `apps/agents/styles.css`
    - Add only the host containers the render functions need. Do not pre-declare elements the render code builds.
    - Styles for `.import-form`, `.import-message`, `.link-field`. Reuse existing tokens and button classes, the existing `:focus-visible` ring, targets of at least 44px, and wrapping so nothing scrolls sideways at 360px. Put any new transition inside the existing `prefers-reduced-motion` handling. Add no new color or spacing tokens.
    - _Requirements: 1.5, 1.6, 8.1, 14.3, 14.5, 14.6, 14.7_

  - [x] 6.4 Write event tests in `apps/agents/events.test.js`
    - Use the same DOM stand-in approach as `render.test.js`, with a Fake_Fetch and stubbed `link.js` functions. No real network.
    - **Property 6: A failed import never changes Crew_Data**. For generated Crew_Data and each failure reason (invalid slug, not_found, rate_limit, network, too_few), `ui.crew` is deeply equal before and after submit.
    - Examples: while the fake fetch is pending the button reads "Importing..." and a second submit is ignored; after any result the label is restored; success calls `onCrewChanged`, then shows "Imported N issues. Adjust the hours, then deal." and announces it once; each reason shows its exact fixed message and announces once; a second submit clears the old message before the new request; the shown message is always one of the fixed strings even when the fake returns hostile text; Copy link calls `writeShareHash` then `copyCurrentUrl`; a clipboard success announces "Link copied." once; a clipboard failure shows the Link_Field with the full URL and no error text.
    - **Validates: Requirements 5.1 to 5.5, 6.1 to 6.8, 7.1 to 7.3, 8.3 to 8.7**

- [x] 7. Update `apps/agents/separation.test.js`
  - Add `share.js` to the `PURE` list so it must exist, import in plain Node and contain none of the banned browser words. Also assert `share.js` does not mention `fetch`, `history`, `navigator` or `location`.
  - Add an `IO_MODULES` list with `github.js` and `link.js`. For each: the file exists, it imports in plain Node, it does not mention `document`, `window`, `addEventListener`, `innerHTML` or `localStorage`, and it has no top-level `let` or state object. `link.js` may use `history`, `navigator` and `location`. `github.js` must not reference the global `fetch` except as a parameter name.
  - Add a static check that none of the new or changed source files use `eval`, `new Function` or `innerHTML`.
  - Keep the existing `app.js` line limit check as is.
  - _Requirements: 12.3, 13.1, 13.2, 13.5, 13.6, 16.7_

- [x] 8. Checkpoint - code and tests
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Browser check at 360px and 1280px
  - Serve `apps/agents` with a static server the user starts (do not leave a dev server running), open it at 360px and 1280px widths, and record the result of each item below. Fix any failure in `render-table.js`, `events.js` or `styles.css`, then repeat.
  - Keyboard only: Tab reaches the "GitHub repo" input, "Import issues", "Copy link" and "Reset to sample" in a sensible order. Enter in the input submits. The buttons work with Enter and Space.
  - Focus ring is visible on every new control.
  - Live region: each import result and "Link copied." is announced once, not twice.
  - Reduced motion: with `prefers-reduced-motion: reduce` on, the new controls and messages show no animation.
  - 360px: no horizontal scroll, all new controls fully visible, targets at least 44px.
  - 1280px: layout is tidy and the form sits near the Hours_Table.
  - Also check: a valid shared link loads its table, a broken hash loads the Sample with no message, and Copy link is disabled with the Deal reason when a field is invalid.
  - Note any item that cannot be checked in this environment.
  - _Requirements: 1.4, 1.5, 1.6, 8.1, 9.1, 10.2, 10.4, 14.2, 14.3, 14.4, 14.5, 14.6_

- [x] 10. Final run and report
  - Run `npx vitest run` from the repository root.
  - Run `git status` and `git diff --stat` and confirm nothing under `kit/`, `mcp/`, `bench/` or `apps/chores` changed, and no dependency or lockfile changed.
  - Search the feature's files for the banned word and for UI text that mentions a fallback.
  - Do not commit.
  - Report: the list of files changed or added, the test count (files and tests passed and failed), and anything not done or not checked.
  - _Requirements: 13.8, 13.9, 15.1, 15.2, 16.6, 16.7_

## Notes

- Test sub-tasks are not marked optional because the request requires them. Every test sub-task above should be implemented.
- The 40-character cut lives in `crew.js` (`issuesToCrewData`), per the design. The "titles trimmed to 40" check in `github.test.js` therefore runs the loader output through the converter.
- Tests use fast-check with `numRuns: 100` and a tag comment `// Feature: ghostcrew-import-share, Property N`.
- Tasks that write to the same file sit in different waves.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.3"] },
    { "id": 2, "tasks": ["2.2", "2.4"] },
    { "id": 3, "tasks": ["2.5"] },
    { "id": 4, "tasks": ["2.6"] },
    { "id": 5, "tasks": ["3"] },
    { "id": 6, "tasks": ["4.1", "4.4", "5.1"] },
    { "id": 7, "tasks": ["4.2", "5.2"] },
    { "id": 8, "tasks": ["4.3", "5.3", "6.1"] },
    { "id": 9, "tasks": ["6.2", "6.3", "6.4", "7"] },
    { "id": 10, "tasks": ["8"] },
    { "id": 11, "tasks": ["9"] },
    { "id": 12, "tasks": ["10"] }
  ]
}
```
