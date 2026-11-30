# Implementation Plan: Ghost Crew GitHub Assign

## Overview

Language: JavaScript (ES modules), matching the design. Work runs in this order: constants, import data (origins, repo, agent labels), the pure `assign.js`, the `github-write.js` writer, the share codec, a checkpoint, then state, render, coach, events, wiring, the separation test, a checkpoint and a final full test run.

Scope limits for every task: only `apps/agents` changes (plus this spec folder). Do not touch `kit/`, `mcp/`, `bench/` or `apps/chores`. Add no dependency. Make no commits. Never call the real network in any test: every test uses a fake fetch. The token never appears in state, the Share_Link, storage, logs or returned values. No `innerHTML` in any new file.

Design points to check while implementing (they need a look at the real code, not a copy of the design snippets):
- `buildActions` in the design finds an agent with `bundle.includes(task)` on task names. Check the real shape of `roundRobin` bundles in `/kit` and of `ui.currentState.fair.bundles`. If bundles hold indices or objects, or task names can repeat, match by row index so duplicate names still get the right agent. Do not change the kit.
- `refresh()` in the design sets the Status_Line to an empty string whenever there is no collision. That would wipe the progress, success and failure messages right after a send. Only write or clear the collision text, and leave send messages alone.
- `events-assign.js` in the design calls `agentLabel` without importing it from `assign.js`. Import it.
- `events.js` must stay at or below its current 364 lines. Edit the existing `issuesToCrewData(...)` call at its current line instead of adding a line. For the refresh call, find a zero-net-line way (for example call it from an existing function or hook, or trigger it from `bindAssignEvents`). Do not add the extra import and const lines from the design if they push the file over 364.

## Tasks

- [x] 1. Add constants to `apps/agents/data.js`
  - Add `AGENT_LABEL_PREFIX = 'agent:'`.
  - Add the Send_Section texts: `SEND_SECTION_TITLE`, `TOKEN_LABEL` ("GitHub token"), `TOKEN_HELP` ("Needs a fine-grained token with Issues: read and write on this repo. Used once, never stored."), `SEND_BUTTON` ("Send to GitHub").
  - Add `MSG_SEND_PROGRESS` ("Sending {n} of {total}..."), `MSG_SEND_DONE` ("Sent. {total} issues labelled."), `MSG_SEND_UNAUTHORIZED`, `MSG_SEND_FORBIDDEN`, `MSG_SEND_RATE_LIMIT`, `MSG_SEND_NETWORK`, `MSG_LABEL_COLLISION`, and the `SEND_REASON_MESSAGES` Message_Table keyed by `unauthorized`, `forbidden`, `rate_limit`, `network`. Use the exact texts from the requirements.
  - Add `COACH_STEP4_GITHUB` ("Done. Send the split to GitHub so each agent picks up its issues.").
  - Constants only. No functions that touch state, DOM or browser APIs.
  - _Requirements: 3.6, 5.3, 5.5, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.9, 10.1, 12.1_

- [x] 2. Keep issue number, labels and repo in imported crew data
  - [x] 2.1 Make `copyCrew` and `issuesToCrewData` carry origins and repo
    - In `apps/agents/crew.js`, `copyCrew` copies each whole origin object (not only `kind` and `area`) and copies `repo` (`crew.repo ?? null`).
    - In `apps/agents/import-crew.js`, `issuesToCrewData(issues, crew, repo = null)` sets each origin to `kind: 'imported'` with `area`, `number` and `labels`, and sets `repo` to `{ owner, name }` from the argument or `null`. The argument crew stays unchanged.
    - Kiro imports and manual rows keep origins without `number`. The issue number is only read from the origin, never from the task name.
    - Do not edit `events.js` here. Its call site is wired in task 10.
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6_

  - [x]* 2.2 Write property tests for the import data in `apps/agents/import-crew.test.js`
    - **Property 1: Imported origins carry their source issue's number and labels**
    - **Property 2: Repo_Ref round trip through import**
    - **Property 3: Re-estimating hours never touches issue identity**
    - **Property 5: Manual and Kiro-sourced rows carry no issue number** (generate via `kiroTasksToCrewData` and `addTask`)
    - fast-check, `numRuns: 100`, tag comment `// Feature: ghostcrew-github-assign, Property N`.
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.5**

  - [x] 2.3 Keep `agent:` labels whole in `apps/agents/github.js`
    - `labelsOf` keeps every label whose name starts with `AGENT_LABEL_PREFIX` in full, with no cut to `LABEL_LENGTH_MAX` and no count against `LABEL_MAX`. Other labels keep today's trim and cap. Order of agent labels is kept.
    - Keep `parseRepoSlug` exported. The slug result key stays `repo` in `github.js`; the converter in 2.1 maps it to `name`. Make the call site in task 10 convert it.
    - _Requirements: 1.4_

  - [x]* 2.4 Write the agent label property test in `apps/agents/github.test.js`
    - **Property 4: Agent labels on an issue are never cut or capped**
    - Unit examples: `agent:pixel` with a 40-character suffix survives whole, an 11th `agent:` label among other labels survives, other labels are still cut and capped. Fake fetch only.
    - **Validates: Requirements 1.4, 13.7**

- [x] 3. Build the pure assign module
  - [x] 3.1 Create `apps/agents/assign.js`
    - Export `agentLabel(name)` (trim, lowercase, whitespace runs to one hyphen, prefixed with `AGENT_LABEL_PREFIX`), `hasLabelCollision(agents)` and `buildActions(crew, bundles)`.
    - `buildActions` returns one `{ number, label, removeLabels }` per Imported_Issue, none for manual rows or rows without a number. `removeLabels` holds the issue's `agent:` labels that differ from the new label. It reads the assignment from the Kit_Result and never computes or changes one. See the note in Overview about matching bundles to rows.
    - No DOM, no fetch, no browser API, no top-level mutable state. Never mutates `crew` or `bundles`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3.1, 3.2, 3.3, 3.4_

  - [x]* 3.2 Write tests in `apps/agents/assign.test.js`
    - **Property 6: Actions exist exactly for imported issues, labelled with the assigned agent** (use the real `roundRobin` from `/kit`, as `crew-ef1.test.js` does)
    - **Property 7: Agent_Label formatting**
    - **Property 8: removeLabels holds exactly the stale agent labels**
    - **Property 9: buildActions is deterministic**
    - **Property 10: Label collision detection is exact**
    - Unit examples: "Mo Li" gives `agent:mo-li`, "Pixel" and "pixel" collide, "Mo Li" and "mo-li" collide, a manual row gives no Action, a row with a different `agent:` label gives a remove entry for that label only, a matching label gives none.
    - fast-check, `numRuns: 100`.
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.9, 3.2, 3.3, 13.1, 13.2, 13.3**

- [x] 4. Build the GitHub writer
  - [x] 4.1 Create `apps/agents/github-write.js`
    - Export `sendLabels(repo, actions, token, fetchFn, onProgress)` and a `reasonFor(status, headers)` helper (export it for tests).
    - Per Action, in array order and one request at a time: a DELETE for each `removeLabels` entry (name URL-encoded, a 404 is skipped), then one POST with body `{"labels":["<label>"]}`. Headers on every request: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`. The host is fixed to `https://api.github.com`.
    - Return `{ ok: true, labelled }` or `{ ok: false, reason, labelled }` with reason one of `unauthorized`, `forbidden`, `rate_limit`, `network`. Stop at the first failure. Never throw: wrap in `try/catch` and map to `network`. The token never appears in a return value, and there is no `console` call.
    - `fetchFn` is a parameter. No global `fetch` reference, no DOM, no storage, no top-level state.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.9, 7.3, 7.4, 7.5, 7.6, 7.7, 8.3, 8.4_

  - [x]* 4.2 Write tests in `apps/agents/github-write.test.js`
    - **Property 12: The Writer sends exactly the expected request sequence** (0 to 6 Actions, 0 to 3 `removeLabels` each, compare the fake fetch's recorded url, method, headers and body in order)
    - **Property 13: Response status and headers map to one fixed Failure_Reason**
    - **Property 14: The Token never appears in the Writer's output** (include a fake that echoes the token in a response body and one that rejects with an Error containing the token)
    - Unit examples: one POST and one DELETE with full URL, method, headers and body, DELETE before POST, a DELETE 404 is skipped and the POST still runs, 401, 403 with and without `x-ratelimit-remaining: 0`, 404, 429 and a thrown error map to the right reason, a failure stops later requests and reports the labelled count.
    - fast-check, `numRuns: 100`. Fake fetch only.
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.3, 7.4, 7.5, 7.6, 7.7, 8.3, 13.4, 13.8**

- [x] 5. Extend the share codec
  - [x] 5.1 Update `apps/agents/share.js` for version 3
    - `encodeCrewData` writes `v: 3`, and adds `o` (issue number or `null` per task) only when at least one row has a number, and `r` (`[owner, name]`) only when `crew.repo` is set. No token path exists in this module.
    - Decoding accepts versions 1, 2 and 3. Versions 1 and 2 decode as today with every origin manual and `repo: null`. For version 3, a missing, wrong-length or non-integer `o` gives manual origins and `repo: null` instead of failing the whole decode. Keep decode total, fail-closed and under `HASH_MAX_LENGTH`.
    - Keep the worst-case hash length within `HASH_MAX_LENGTH` with the added fields, and fix the limit's test data if it fails.
    - _Requirements: 11.1, 11.2, 11.3, 11.4_

  - [x]* 5.2 Write tests in `apps/agents/share.test.js`
    - **Property 15: Share_Link version 3 round-trips issue numbers and Repo_Ref**
    - **Property 16: Earlier Share_Link versions still decode**
    - Unit examples: a link without issue numbers decodes with no sendable rows, the encoded hash never contains a token-shaped field, a bad `o` array falls back to manual rows.
    - fast-check, `numRuns: 100`.
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.4**

- [x] 6. Checkpoint - pure and I/O modules
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Add state, render and coach changes
  - [x] 7.1 Add the sending flag to `apps/agents/state.js`
    - Add `ui.sending = false` next to `ui.importing`. It is a boolean, never the token.
    - _Requirements: 4.7, 8.2_

  - [x] 7.2 Create `apps/agents/render-assign.js`
    - Export `renderSendSection`, `setSendVisible`, `setSendEnabled`, `setSendStatus`, `clearSendToken`, `showAgentLabelTags` and `clearAgentLabelTags`, following the `ensure()` and `el()` pattern of the other render files. Check the real agent row markup (class names and `data-agent` attributes) before writing the tag code.
    - Section: one label "GitHub token" bound to a `type="password"` `autocomplete="off"` input, the help line, the "Send to GitHub" button (disabled at creation), and one `role="status"` `aria-live="polite"` Status_Line. Place it next to "Copy link".
    - Text only through `textContent` and `.value`. No `innerHTML`, no listeners, no top-level state, under 250 lines.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.6, 7.8, 9.1, 9.2, 9.3, 9.4, 12.1, 12.2_

  - [x] 7.3 Add the coach step 4 line to `apps/agents/coach.js` and `apps/agents/events-coach.js`
    - The coach snapshot gets a `githubImport` flag from `ui.crew.repo != null`. At step 4 the text is `COACH_STEP4_GITHUB` when the flag is set, otherwise the existing line. Steps 1 to 3 ignore the flag. The prepared fallback text stays unchanged.
    - _Requirements: 10.1, 10.2, 10.3_

  - [x]* 7.4 Write render and coach tests
    - In `apps/agents/render.test.js` (same DOM stand-in style): the Agent_Label tag's `textContent` equals `agentLabel(name)`, no tag exists before a send, `clearAgentLabelTags` removes them, the token input has type password and autocomplete off, the Status_Line is a live region.
    - In `apps/agents/coach.test.js`: **Property 17: Coach step 4 line follows the GitHub_Import flag only at step 4**.
    - fast-check for Property 17, `numRuns: 100`.
    - **Validates: Requirements 5.1, 5.2, 7.8, 9.1, 9.2, 9.3, 9.4, 10.1, 10.2, 13.6**

  - [x] 7.5 Add styles in `apps/agents/styles.css` and host markup in `apps/agents/index.html` only if needed
    - Styles for `.send-section`, `.send-token-input`, `.send-token-help`, `.send-status` and `.agent-label-tag`. Reuse existing tokens, button classes and the focus ring, targets of at least 44px, wrapping with no sideways scroll at 360px. Add no new color or spacing tokens. Put any transition inside the existing reduced-motion handling.
    - _Requirements: 5.4, 9.1_

- [x] 8. Wire the events
  - [x] 8.1 Create `apps/agents/events-assign.js`
    - Export `makeAssignHandlers(deps)` (returns `refresh`, `onTokenInput`, `onSendClick`) and `bindAssignEvents()`. Handlers are callable by tests with injected `readToken` and `fetchFn`.
    - Eligibility: `ui.currentState` set, `ui.crew.repo` set, at least one origin, every origin imported with a numeric `number`. `refresh` shows or hides the section, shows `MSG_LABEL_COLLISION` while a collision exists and clears only that text, clears the tags when `ui.currentState` is `null`, and enables the button only when eligible, not sending, no collision and the token is not empty.
    - `onSendClick`: ignore a disabled button or an empty token (no request, no message). Read the token once, build the Actions with `buildActions`, set `ui.sending`, show `Sending n of total...` through the progress callback, then on success show the done text, clear the token input and show the Agent_Label tags; on failure show the fixed Message_Table text plus the labelled count, keep the token input and show no raw GitHub text. Always clear `ui.sending` and call `refresh`. No resume state is kept, so a second click starts at the first issue. The token lives only in the input and a local variable.
    - No DOM building, no top-level state, does not import `events.js`.
    - _Requirements: 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 6.8, 7.1, 7.2, 7.7, 7.9, 8.1, 8.2, 8.5, 8.6, 8.7, 8.8, 8.9, 9.1, 9.3, 12.1_

  - [x]* 8.2 Write tests in `apps/agents/events-assign.test.js`
    - **Property 11: Send_Section eligibility matches the origin and result shape**
    - Examples with a fake fetch and the DOM stand-in: section hidden for the sample, a Kiro import and a crew with a manual row; button disabled before the deal ends; disabled while the token is empty and enabled after an input event once it has text; a click with an empty token sends no request and leaves the Status_Line unchanged; progress text during a multi-issue send; token cleared and tags shown after success; token kept and labelled count shown after a mid-send failure; each Failure_Reason shows its exact fixed message even when the fake returns hostile text; a collision disables the button and shows `MSG_LABEL_COLLISION`, and fixing it clears the text and re-enables the button; a second click after a failure starts at the first issue; the token is not found in `ui`, in the share hash, or in any element other than the input.
    - fast-check for Property 11, `numRuns: 100`. No real network.
    - **Validates: Requirements 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 7.1, 7.2, 7.7, 8.2, 8.5, 8.6, 8.7, 8.8, 8.9, 13.5, 13.8**

- [x] 9. Wire the app together
  - [x] 9.1 Update `apps/agents/app.js` and `apps/agents/events.js`
    - `app.js`: call `renderSendSection()` where the other render calls are made and `bindAssignEvents()` next to `bindEvents()`. Wiring only, and it stays under the existing line limit with at most one `document.` call.
    - `events.js`: pass the repo to the converter by editing the existing `issuesToCrewData(result.issues, ui.crew)` call in place so it receives `{ owner, name }` built from `parseRepoSlug(readSlug())`, and make `onCrewChanged` re-run the assign refresh so an edit that clears the result disables the button and removes the tags. `events.js` must not exceed 364 lines (see Overview).
    - _Requirements: 1.2, 4.6, 9.3, 12.3, 12.4_

- [x] 10. Update `apps/agents/separation.test.js`
  - Add `assign.js` to the `PURE` list (exists, imports in plain Node, no browser words, no top-level mutable state).
  - Add `github-write.js` to `IO_MODULES` (no DOM or storage API, no top-level state, no bare global `fetch`).
  - Add `render-assign.js` to `RENDER` (no `addEventListener`, does not import `events.js`, no top-level state) and assert it is under 250 lines.
  - Add `events-assign.js` to `EVENT_FILES` (no top-level state, does not import `events.js`).
  - Add all four files to `CHECKED_FOR_EVAL` (no `eval`, `new Function` or `innerHTML`).
  - Assert `events.js` is at most 364 lines and `app.js` stays within its existing limit.
  - _Requirements: 5.6, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_

- [x] 11. Checkpoint - code and tests
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Final run and report
  - Run `npx vitest run` from the repository root and record the new total test count (test files and tests, passed and failed) and compare it with the count before this feature.
  - Run `git status` and `git diff --stat` and confirm nothing under `kit/`, `mcp/`, `bench/` or `apps/chores` changed, and no dependency or lockfile changed.
  - Do not commit.
  - Report: the files changed or added, the new total test count, and anything not done or not checked.
  - _Requirements: 13.8, 13.9_

## Notes

- Tasks marked with `*` are test sub-tasks and may be skipped for a faster MVP, but requirement 13 asks for them, so implement them unless told otherwise.
- Every task references specific requirements for traceability.
- Property tests use fast-check with `numRuns: 100` and the tag comment `// Feature: ghostcrew-github-assign, Property N`.
- The kit decides every assignment. `assign.js` only repeats the kit's result as label text.
- Tasks that write to the same file sit in different waves.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.3", "3.1", "4.1", "5.1", "7.1"] },
    { "id": 2, "tasks": ["2.2", "2.4", "3.2", "4.2", "5.2", "7.2", "7.3"] },
    { "id": 3, "tasks": ["6"] },
    { "id": 4, "tasks": ["7.4", "7.5", "8.1"] },
    { "id": 5, "tasks": ["8.2", "9.1", "10"] },
    { "id": 6, "tasks": ["11"] },
    { "id": 7, "tasks": ["12"] }
  ]
}
```
