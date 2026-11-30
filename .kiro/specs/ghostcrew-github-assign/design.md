# Design Document

## Overview

"Send to GitHub" lets a developer write the Kit's round robin result back to GitHub as one `agent:<name>` label per imported issue. The Agents_App already imports issues, edits them and runs the Kit; this feature adds four pieces: a pure action-builder, an HTTP writer, a form, and the event wiring that connects the form to the writer using the Actions the builder produced. The Kit's decision is never touched: the module that talks to GitHub only ever repeats what `roundRobin` already decided.

Everything here stays inside `apps/agents`. No change touches `/kit`, `/mcp`, `/bench` or `apps/chores`.

## Architecture

```
import-crew.js (issuesToCrewData, now repo-aware)
        |
        v
   crew.js  CrewData { ..., repo, origins[].number/labels }
        |
        v
   state.js (ui.currentState.fair.bundles = Kit_Result)
        |
        v
    assign.js  ---- buildActions(crew, bundles) --> Action[]
        |                hasLabelCollision(agents) --> boolean
        v
 events-assign.js --- onSendClick --------------------> github-write.js
        |                                                     |
        v                                                     v
 render-assign.js (Send_Section, Status_Line, tag)     fetch (injected)
```

`assign.js` is pure (no DOM, no fetch) and is the only place that turns a Kit_Result into label text. `github-write.js` is the only place that calls `fetch`. `render-assign.js` builds and updates DOM; `events-assign.js` wires clicks/input to `assign.js` and `github-write.js` and holds no DOM-building code of its own. `data.js` gains the new text constants and the `Message_Table`. `app.js` gains two lines of wiring, matching its existing "thin wiring" shape.

## Components and Interfaces

### 1. `data.js` additions

```js
// GitHub label limits already exist: LABEL_MAX, LABEL_LENGTH_MAX.
export const AGENT_LABEL_PREFIX = 'agent:';

// Send_Section text
export const SEND_SECTION_TITLE = 'Send to GitHub';
export const TOKEN_LABEL = 'GitHub token';
export const TOKEN_HELP = 'Needs a fine-grained token with Issues: read and write on this repo. Used once, never stored.';
export const SEND_BUTTON = 'Send to GitHub';

// Status_Line messages (fixed text only; never raw GitHub error text)
export const MSG_SEND_PROGRESS = 'Sending {n} of {total}...';
export const MSG_SEND_DONE = 'Sent. {total} issues labelled.';
export const MSG_SEND_UNAUTHORIZED = 'That token was not accepted.';
export const MSG_SEND_FORBIDDEN = 'That token cannot edit issues on this repo.';
export const MSG_SEND_RATE_LIMIT = 'GitHub rate limit reached. Try again later.';
export const MSG_SEND_NETWORK = 'Could not reach GitHub.';
export const MSG_LABEL_COLLISION = 'Two agents share the same label. Rename one to send.';

// Message_Table: Failure_Reason -> fixed message (R7.9)
export const SEND_REASON_MESSAGES = {
  unauthorized: MSG_SEND_UNAUTHORIZED,
  forbidden: MSG_SEND_FORBIDDEN,
  rate_limit: MSG_SEND_RATE_LIMIT,
  network: MSG_SEND_NETWORK,
};
```

`AGENT_LABEL_PREFIX` is read by `assign.js` (to build and recognise `agent:` labels) and by `github.js` (to decide which labels escape the `LABEL_MAX`/`LABEL_LENGTH_MAX` cut, R1.4).

### 2. `crew.js` / `import-crew.js`: repo-aware, origin-rich imports

`CrewData` grows one optional field and `RowOrigin` grows two:

```js
/**
 * @typedef {{ kind: 'manual' } | { kind: 'imported', area: string | null, number?: number, labels?: string[] }} RowOrigin
 * @typedef {{ tasks: string[], agents: string[], hours: (number|string)[][],
 *   strengths: string[], origins: RowOrigin[], repo?: { owner: string, name: string } | null }} CrewData
 */
```

`origin.number` and `origin.labels` are present only for rows imported from GitHub; a Kiro import or a manual row's origin has neither (R1.5, R1.6). `crew.repo` is present only when the current crew came from a `GitHub_Import`; `copyCrew` carries it over unchanged, same as `strengths`.

`issuesToCrewData` takes the repo it was given by the caller (the already-parsed `{ owner, repo }` from `parseRepoSlug`, renamed `name` to match `Repo_Ref`) and threads issue number and labels into each origin:

```js
// import-crew.js
export function issuesToCrewData(issues, crew, repo = null) {
  const areas = issues.map((issue) => areaFor(Array.isArray(issue.labels) ? issue.labels : []));
  const next = importedCrew(crew, issues.map(issueTaskName), areas);
  next.origins = next.origins.map((origin, i) => ({ ...origin, number: issues[i].number, labels: issues[i].labels ?? [] }));
  next.repo = repo ? { owner: repo.owner, name: repo.name } : null;
  return next;
}
```

`events.js`'s `onImportSubmit` passes `parseRepoSlug(readSlug())` (already computed inside `fetchOpenIssues`, so `github.js` exports `parseRepoSlug` as it does today) to `issuesToCrewData`.

`reestimateHours` already copies `crew` with `copyCrew` and only overwrites `next.hours`; because `copyCrew` is extended to carry `repo` and the full origin object (not just `kind`/`area`), issue number, labels and Repo_Ref survive untouched (R1.3) with no further change to `reestimateHours`.

`copyCrew` changes from spreading a 2-key origin to spreading the whole origin object, and copies `repo`:

```js
export function copyCrew(crew) {
  return {
    tasks: crew.tasks.slice(),
    agents: crew.agents.slice(),
    hours: copyHours(crew.hours),
    strengths: crew.strengths ? crew.strengths.slice() : crew.agents.map(() => STRENGTH_GENERAL),
    origins: crew.origins ? crew.origins.map((origin) => ({ ...origin })) : crew.tasks.map(manual),
    repo: crew.repo ?? null,
  };
}
```

### 3. `github.js`: keep `agent:` labels whole

`labelsOf` currently trims every label to `LABEL_LENGTH_MAX` and caps the array at `LABEL_MAX`. It now splits labels into "agent labels" (name starts with `AGENT_LABEL_PREFIX`, case-insensitively matched the same way `assign.js` builds them) and "other labels": agent labels are kept in full and are not counted against `LABEL_MAX`; other labels keep today's trim-and-cap behaviour. Order is preserved so a Stale_Agent_Label is still recognisable later.

```js
function labelsOf(rawLabels) {
  if (!Array.isArray(rawLabels)) return [];
  const names = rawLabels
    .map((label) => (label && typeof label.name === 'string' ? label.name.trim() : ''))
    .filter((name) => name.length > 0);
  const agentLabels = names.filter((name) => name.startsWith(AGENT_LABEL_PREFIX));
  const otherLabels = names
    .filter((name) => !name.startsWith(AGENT_LABEL_PREFIX))
    .map((name) => name.slice(0, LABEL_LENGTH_MAX))
    .slice(0, LABEL_MAX);
  return [...agentLabels, ...otherLabels];
}
```

No other part of `github.js` changes: `fetchOpenIssues` still returns `{ number, title, labels }`, and `parseRepoSlug` stays exported for reuse by `events.js` (R1.4).

### 4. `assign.js` (new, pure)

```js
// assign.js
// Turns a Kit_Result into label Actions. Pure: no DOM, no fetch, no computed assignment.
// The Kit alone decides who gets what; this module only reads that decision and reports label text.
import { AGENT_LABEL_PREFIX } from './data.js';

/** "Mo Li" -> "agent:mo-li". */
export function agentLabel(name) {
  return AGENT_LABEL_PREFIX + String(name).trim().toLowerCase().replace(/\s+/g, '-');
}

/** @returns {boolean} true iff two different agents map to the same Agent_Label. */
export function hasLabelCollision(agents) {
  const labels = agents.map(agentLabel);
  return labels.some((label, i) => labels.indexOf(label) !== i);
}

// The agent index that owns `task` in `bundles` (one bundle per agent, from roundRobin), or -1.
function ownerOf(bundles, task) {
  return bundles.findIndex((bundle) => bundle.includes(task));
}

/**
 * @param {import('./crew.js').CrewData} crew
 * @param {Array<Array>} bundles the Kit_Result: one bundle of tasks per agent, same order as crew.agents
 * @returns {{ number: number, label: string, removeLabels: string[] }[]} one Action per Imported_Issue
 */
export function buildActions(crew, bundles) {
  const actions = [];
  crew.tasks.forEach((task, t) => {
    const origin = crew.origins[t];
    if (origin?.kind !== 'imported' || typeof origin.number !== 'number') return; // Manual_Row or no issue number (R2.4)
    const agentIndex = ownerOf(bundles, task);
    if (agentIndex === -1) return; // defensive: task missing from the Kit_Result
    const label = agentLabel(crew.agents[agentIndex]);
    const removeLabels = (origin.labels ?? []).filter(
      (name) => name.startsWith(AGENT_LABEL_PREFIX) && name !== label, // Stale_Agent_Label only (R2.5, R2.6)
    );
    actions.push({ number: origin.number, label, removeLabels });
  });
  return actions;
}
```

`buildActions` is a plain fold over `crew.tasks`/`crew.origins`: same inputs always give the same (deep-equal) output array (R2.9), and it never calls a Kit function or mutates `crew`/`bundles` (R2.7, R2.8 — enforced structurally by `separation.test.js`, see below).

### 5. `github-write.js` (new, I/O)

```js
// github-write.js
// GitHub label writer. Sends DELETE then POST per Action, in order, stopping at the first failure.
// Receives fetch by injection and never throws; the Token only ever appears in a request header.
const API = 'https://api.github.com';
const HEADERS = (token) => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

function reasonFor(status, headers) {
  if (status === 401) return 'unauthorized';
  if (status === 429) return 'rate_limit';
  if (status === 403 && headers?.get?.('x-ratelimit-remaining') === '0') return 'rate_limit';
  if (status === 403 || status === 404) return 'forbidden';
  return 'network';
}

async function deleteLabel(repo, number, name, token, fetchFn) {
  const url = `${API}/repos/${repo.owner}/${repo.name}/issues/${number}/labels/${encodeURIComponent(name)}`;
  const response = await fetchFn(url, { method: 'DELETE', headers: HEADERS(token) });
  if (response?.ok || response?.status === 404) return null; // already gone is fine (R6.5)
  return reasonFor(response?.status, response?.headers);
}

async function postLabel(repo, number, label, token, fetchFn) {
  const url = `${API}/repos/${repo.owner}/${repo.name}/issues/${number}/labels`;
  const response = await fetchFn(url, {
    method: 'POST',
    headers: { ...HEADERS(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ labels: [label] }),
  });
  if (response?.ok) return null;
  return reasonFor(response?.status, response?.headers);
}

/**
 * @param {{ owner: string, name: string }} repo
 * @param {{ number: number, label: string, removeLabels: string[] }[]} actions
 * @param {string} token
 * @param {typeof fetch} fetchFn
 * @param {(labelled: number) => void} [onProgress] called before each Action is sent
 * @returns {Promise<{ ok: true, labelled: number } | { ok: false, reason: string, labelled: number }>}
 */
export async function sendLabels(repo, actions, token, fetchFn, onProgress = () => {}) {
  try {
    for (let i = 0; i < actions.length; i += 1) {
      const action = actions[i];
      onProgress(i, actions.length);
      for (const name of action.removeLabels) {
        const reason = await deleteLabel(repo, action.number, name, token, fetchFn);
        if (reason) return { ok: false, reason, labelled: i };
      }
      const reason = await postLabel(repo, action.number, action.label, token, fetchFn);
      if (reason) return { ok: false, reason, labelled: i };
    }
    return { ok: true, labelled: actions.length };
  } catch {
    return { ok: false, reason: 'network', labelled: 0 };
  }
}
```

Design choices mapped to requirements:
- One request at a time, Actions in Array order, DELETEs before the POST for the same issue (R6.1, R6.2, R6.4).
- Fixed header set on every request; the label name is URL-encoded in the DELETE path (R6.3, R6.4).
- `host` is hard-coded to `api.github.com` with `https://`; there is no code path that can send a request anywhere else (R6.6).
- `sendLabels` never throws — a thrown error inside the loop (a rejected fetch, non-JSON, anything) is caught and reported as `'network'`, same shape as a failed response (R6.7).
- The Token is interpolated once into a header object per request and never placed in `reason`, `labelled`, or any thrown value; `sendLabels`'s return value contains only a reason string and a count (R8.2, R8.3).
- Because `sendLabels` keeps no state between calls, clicking Send again after a partial failure restarts at `actions[0]`; `events-assign.js` is what guarantees "no resume state" by never storing a resume index (R6.8).
- Re-sending for issues that already carry the right label calls `buildActions` fresh, so `removeLabels` is `[]` for a role that already matches (R2.6) and the POST is a no-op add of a label GitHub already has, leaving exactly one `agent:` label (R6.9).

### 6. `render-assign.js` (new, DOM only)

Built once with `ensure`, exactly like `render-share.js`'s `renderImportForm`. No listeners live here.

```js
// render-assign.js
// Send_Section DOM: Token_Input, Send_Button, Status_Line, and the Agent_Label tag on agent cards.
// Click/input listeners live in events-assign.js. No value here is built with innerHTML.
import { SEND_SECTION_TITLE, TOKEN_LABEL, TOKEN_HELP, SEND_BUTTON } from './data.js';
import { $, el, ensure } from './render-util.js';

export function renderSendSection() {
  return ensure(
    'send-section',
    () => {
      const section = el('section', 'send-section');
      section.append(el('h2', 'send-title', SEND_SECTION_TITLE));
      const label = el('label', 'send-token-label', TOKEN_LABEL);
      label.htmlFor = 'send-token';
      const input = el('input', 'send-token-input');
      input.id = 'send-token';
      input.type = 'password';
      input.autocomplete = 'off';
      const help = el('p', 'send-token-help', TOKEN_HELP);
      const button = el('button', 'btn btn-secondary send-btn', SEND_BUTTON);
      button.id = 'send-btn';
      button.type = 'button';
      button.disabled = true;
      const status = el('p', 'send-status');
      status.id = 'send-status';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      section.append(label, input, help, button, status);
      return section;
    },
    (node) => {
      const anchor = $('copy-link-reason') ?? $('copy-link-btn');
      if (anchor) anchor.after(node);
      else $('hours')?.append(node);
    },
  );
}

export function setSendVisible(show) {
  const section = $('send-section');
  if (section) section.hidden = !show;
}

export function setSendEnabled(enabled) {
  const button = $('send-btn');
  if (button) button.disabled = !enabled;
}

// Fixed text only, never raw GitHub error text (R7.9); empty text clears the line (R3.7).
export function setSendStatus(text) {
  const status = $('send-status');
  if (!status) return;
  status.textContent = text ?? '';
}

export function clearSendToken() {
  const input = $('send-token');
  if (input) input.value = '';
}

// Small "agent:<name>" tag on the matching agent-card. textContent only (R9.4); no tag until a send succeeds.
export function showAgentLabelTags(labelsByAgentIndex) {
  document.querySelectorAll('.agent-row').forEach((row) => {
    const i = Number(row.dataset.agent);
    const label = labelsByAgentIndex[i];
    let tag = row.querySelector('.agent-label-tag');
    if (!label) return tag?.remove();
    if (!tag) {
      tag = el('span', 'agent-label-tag');
      row.querySelector('.agent-body')?.append(tag);
    }
    tag.textContent = label;
  });
}

export function clearAgentLabelTags() {
  document.querySelectorAll('.agent-label-tag').forEach((tag) => tag.remove());
}
```

`render-assign.js` is well under the 250-line cap (R12.2); it has no top-level mutable state, matching the pattern enforced for `render-*.js` elsewhere.

### 7. `events-assign.js` (new, event wiring)

Follows the `events-import.js` pattern: a `makeAssignHandlers(deps)` factory the tests call directly, plus a `bindAssignEvents` that attaches delegated listeners. No DOM building here — only calls into `render-assign.js` and `github-write.js`/`assign.js`.

```js
// events-assign.js
// Send to GitHub events: token input, Send click, and re-evaluating the enabled state.
// onCrewChanged is not called from here: a send never changes Crew_Data, only GitHub and the Agent_Label tags.
import { ui } from './state.js';
import { hasLabelCollision, buildActions } from './assign.js';
import { sendLabels } from './github-write.js';
import {
  setSendVisible, setSendEnabled, setSendStatus, clearSendToken, showAgentLabelTags, clearAgentLabelTags,
} from './render-assign.js';
import { MSG_SEND_PROGRESS, MSG_SEND_DONE, MSG_LABEL_COLLISION, SEND_REASON_MESSAGES } from './data.js';
import { $ } from './render-util.js';

// True only while every row is an Imported_Issue from a GitHub_Import and a Fair_Split_Result exists (R4.1-R4.4).
function isEligible() {
  const { crew, currentState } = ui;
  return Boolean(
    currentState &&
    crew.repo &&
    crew.origins.length > 0 &&
    crew.origins.every((origin) => origin.kind === 'imported' && typeof origin.number === 'number'),
  );
}

export function makeAssignHandlers(deps = {}) {
  const { readToken = () => $('send-token')?.value ?? '' } = deps;

  // Called after every render and crew/result change: shows/hides the section and sets the Send_Button state.
  function refresh() {
    const eligible = isEligible();
    setSendVisible(eligible);
    if (!eligible) return;
    const collision = hasLabelCollision(ui.crew.agents);
    setSendStatus(collision ? MSG_LABEL_COLLISION : '');
    const ready = !collision && !ui.sending && readToken() !== '';
    setSendEnabled(ready);
  }

  function onTokenInput() {
    refresh();
  }

  async function onSendClick(event, sendDeps = {}) {
    const { fetchFn = (...args) => globalThis.fetch(...args) } = sendDeps;
    const button = event.target?.closest?.('#send-btn');
    if (!button || button.disabled) return;
    const token = readToken();
    if (token === '') return; // R8.9: no request, no message
    if (!isEligible() || hasLabelCollision(ui.crew.agents)) return;

    const actions = buildActions(ui.crew, ui.currentState.fair.bundles);
    ui.sending = true;
    setSendEnabled(false);
    const result = await sendLabels(
      ui.crew.repo,
      actions,
      token,
      fetchFn,
      (i, total) => setSendStatus(MSG_SEND_PROGRESS.replace('{n}', String(i + 1)).replace('{total}', String(total))),
    );
    ui.sending = false;

    if (result.ok) {
      setSendStatus(MSG_SEND_DONE.replace('{total}', String(result.labelled)));
      clearSendToken(); // R8.5
      showAgentLabelTags(ui.crew.agents.map((name) => agentLabel(name))); // see note below
    } else {
      setSendStatus(`${SEND_REASON_MESSAGES[result.reason]} ${result.labelled} issues labelled.`.trim());
      // Token_Input keeps its content so the visitor can retry (R8.6)
    }
    refresh();
  }

  return { refresh, onTokenInput, onSendClick };
}

export function bindAssignEvents() {
  const handlers = makeAssignHandlers();
  document.addEventListener('input', handlers.onTokenInput);
  document.addEventListener('click', (event) => handlers.onSendClick(event));
  handlers.refresh();
  return handlers;
}
```

`agentLabel` is imported from `assign.js` alongside `buildActions`/`hasLabelCollision`, so `showAgentLabelTags` is handed the Agent_Label text for every agent index directly, without `events-assign.js` ever deriving or guessing a label itself: it only ever repeats text `assign.js` already computed.

`ui.sending` is a new flag on the existing `ui` object in `state.js` (same pattern as `ui.importing`), set only here, so `refresh()` can disable the button while a send is running (R4.7) and `onSendClick` can guard against a second concurrent click.

`refresh()` is called from `app.js` after the initial render and from `onCrewChanged`'s tail in `events.js` (one added line) so that an edit which clears `ui.currentState` also disables the Send_Button and clears the Agent_Label tags (R4.6, R9.3):

```js
// events.js, inside onCrewChanged, after setCopyLinkEnabled(...)
assignHandlers.refresh();
if (!validation.valid || true) clearAgentLabelTagsIfResultCleared(); // see below
```

To keep `events.js` from growing assignment-specific branching, the clearing of tags on a cleared result is folded into `assignHandlers.refresh()` itself: `refresh()` calls `clearAgentLabelTags()` whenever `ui.currentState` is `null`, immediately before computing `eligible`. This keeps all Send-to-GitHub behaviour inside `events-assign.js`/`render-assign.js` and `events.js` only gains one call.

### 8. `app.js` wiring

Two additions, both thin wiring, keeping the file under its 60-line cap:

```js
import { renderSendSection } from './render-assign.js';
import { bindAssignEvents } from './events-assign.js';
```

```js
  renderSendSection(); // placed next to renderImportControls(...)
  ...
  bindAssignEvents(); // placed next to bindEvents()
```

### 9. `events.js` change

One import and one call, so a crew edit immediately re-evaluates Send-section visibility/enabling and clears stale tags:

```js
import { makeAssignHandlers } from './events-assign.js';
const assignRefresh = makeAssignHandlers().refresh;
...
// at the end of onCrewChanged:
assignRefresh();
```

### 10. `share.js`: version bump and backward decoding

`encodeCrewData` writes `v: 3` once a crew carries sendable data, and includes `o` (per-task origin number/labels) and `r` (Repo_Ref) only when present, keeping old links byte-for-byte unaffected for crews that never touch this feature:

```js
export function encodeCrewData(crew) {
  const strengths = crew.strengths ?? crew.agents.map(() => STRENGTH_GENERAL);
  const payload = { v: 3, t: crew.tasks, a: crew.agents, h: crew.hours, s: strengths };
  const numbers = crew.origins?.map((o) => (o.kind === 'imported' && typeof o.number === 'number' ? o.number : null));
  if (numbers?.some((n) => n !== null)) payload.o = numbers;
  if (crew.repo) payload.r = [crew.repo.owner, crew.repo.name];
  return toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}
```

`toCrewDataOrNull` accepts `v === 1`, `v === 2` or `v === 3` (R11.3). Version 1 and 2 payloads decode exactly as they do today: every row is manual, no issue numbers, `repo` is `null` (R11.4). Version 3 decodes `o`/`r` into origins/`repo` when present and well-formed; a payload with `o` absent, the wrong length, or containing anything but integers/`null` is treated as "no sendable issues" (every origin manual, `repo: null`) rather than failing the whole decode, since numbers are supplementary to the core table data:

```js
function originsFromPayload(payload, taskCount) {
  const numbers = payload.o;
  const repo = Array.isArray(payload.r) && payload.r.length === 2 && payload.r.every((s) => typeof s === 'string')
    ? { owner: payload.r[0], name: payload.r[1] }
    : null;
  const ok = Array.isArray(numbers) && numbers.length === taskCount &&
    numbers.every((n) => n === null || (typeof n === 'number' && Number.isInteger(n)));
  if (!ok) return { origins: Array.from({ length: taskCount }, () => ({ kind: 'manual' })), repo: null };
  return {
    origins: numbers.map((n) => (n === null ? { kind: 'manual' } : { kind: 'imported', area: null, number: n, labels: [] })),
    repo,
  };
}
```

`toCrewDataOrNull` calls this once tasks/agents/hours/strengths are validated, and merges the result in. The Token never passes through `share.js` at all — nothing in `encodeCrewData`'s signature or `CrewData` carries a token, so there is no code path that could place one in a Share_Link (R11.1, R8.2).

### 11. `coach.js`: step 4 line for a GitHub_Import

`coachStep`'s snapshot grows one optional flag, `githubImport`, set by `events-coach.js`'s `snapshot()` from `ui.crew.repo != null`. `data.js` gains one constant:

```js
export const COACH_STEP4_GITHUB = 'Done. Send the split to GitHub so each agent picks up its issues.';
```

```js
// coach.js
const text = step === 1 && key !== 'none'
  ? COACH_STEP1_BY_SOURCE[key]
  : (step === 4 && isOn(s.githubImport) ? COACH_STEP4_GITHUB : COACH_LINES[step - 1]);
```

Every other source keeps `COACH_LINES[3]` unchanged (R10.2); the existing prepared fallback text in `coach.js` (the `try`/`catch` defaulting to step 1, `COACH_LINES[0]`) is untouched, so the fallback requirement (R10.3) holds without further change.

## Data Models

```js
// Action: one GitHub write per Imported_Issue, built only by assign.js.
{ number: number, label: string, removeLabels: string[] }

// Writer result
{ ok: true, labelled: number } | { ok: false, reason: 'unauthorized'|'forbidden'|'rate_limit'|'network', labelled: number }

// Repo_Ref, stored on CrewData and in the Share_Link's `r` field
{ owner: string, name: string }
```

## Error Handling

| Situation | Failure_Reason | Status_Line text |
|---|---|---|
| 401 response | `unauthorized` | "That token was not accepted." |
| 404, or 403 without `x-ratelimit-remaining: 0` | `forbidden` | "That token cannot edit issues on this repo." |
| 429, or 403 with `x-ratelimit-remaining: 0` | `rate_limit` | "GitHub rate limit reached. Try again later." |
| any other failure, thrown error, non-ok response | `network` | "Could not reach GitHub." |

`reasonFor` in `github-write.js` is the single place this mapping lives, checked before the generic 403/404 branch so a rate-limited 403 is never misreported as `forbidden` (R7.4, R7.5). On any failure, `events-assign.js` appends the count already labelled (`result.labelled`) to the fixed message, satisfying "show how many issues were labelled before the stop" (R7.7) without ever interpolating raw GitHub response text (R7.9).

## Token safety approach

The Token is read fresh from `$('send-token').value` exactly once per click (`readToken()` inside `onSendClick`) and passed straight into `sendLabels` as a function argument. It is never:
- assigned to `ui` or any other object in `state.js` (`ui.sending` is a boolean, not the token),
- included in the Share_Link (`share.js`'s `encodeCrewData` has no token parameter at all),
- written to `localStorage`/`sessionStorage`/a cookie (no code path touches storage for this feature),
- logged (`github-write.js` has no `console.*` calls), or
- present in any returned value: `sendLabels`'s success and failure shapes carry only `labelled`/`reason`, and `reasonFor` only ever reads `status`/a header, never the request it came from.

On success the Token_Input is cleared (`clearSendToken()`, R8.5); on failure it is left as typed so the visitor can fix the token and retry without re-pasting it (R8.6). The button stays disabled whenever the input is empty, re-checked on every `input` event (R8.7, R8.8), and `onSendClick` re-checks the token at the top before doing anything else, so a programmatic click with an empty input is a no-op with no request and no Status_Line change (R8.9).

## Testing Strategy

### Unit / example tests

- **`assign.test.js`** (new): `agentLabel` for names with spaces/capitals (e.g. "Mo Li" → "agent:mo-li"); a Manual_Row and a row with no `origin.number` produce no Action; an issue with an existing different `agent:` label produces a `removeLabels` entry for exactly that label and not for a matching one.
- **`github-write.test.js`** (new): with a fake fetch, assert URL, method, headers (`Authorization`, `Accept`, `X-GitHub-Api-Version`) and JSON body for one POST and one DELETE; assert DELETE happens before POST for the same Action; assert a DELETE 404 is swallowed and the POST still runs; assert 401/403 (with and without `x-ratelimit-remaining: 0`)/404/429/thrown-error map to the right reason; assert the token string passed in never appears anywhere in the returned `{ ok, reason, labelled }` object (string search over `JSON.stringify(result)`).
- **`events-assign.test.js`** (new): Send_Section hidden for the sample crew, a Kiro import, and any crew with a Manual_Row; Send_Button disabled before a deal/Skip to end; disabled while the token field is empty and re-enabled on an `input` event once non-empty; a click with an empty token sends no request (fake fetch call count stays 0) and leaves Status_Line text unchanged; progress text during a multi-step send; Token_Input cleared after success and kept after failure; Status_Line shows the labelled count on a mid-send failure; Send_Button stays disabled and `MSG_LABEL_COLLISION` shows while two agents collide.
- **`render-assign.test.js`** or an addition to `render.test.js`: the Agent_Label tag's `textContent` matches `agentLabel(name)` and no tag exists before a send succeeds; `coach.test.js` addition for the step 4 line toggling on `githubImport`.
- **`import-crew.test.js`** additions: `issuesToCrewData` keeps issue number, labels and `Repo_Ref`; `github.test.js` addition: a label like `agent:pixel` with a 40-character suffix, or an 11th `agent:` label among other labels, survives in full and uncounted toward `LABEL_MAX`.

### Property-based tests (fast-check, ≥100 runs)

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Imported origins carry their source issue's number and labels

For any array of issues (each with a `number`, a `title`, and an optional `labels` array of label names) and any base crew, `issuesToCrewData(issues, crew, repo).origins[i]` has `kind: 'imported'`, `number === issues[i].number`, and `labels` equal to the labels `github.js` would keep for that issue, for every index `i`.

**Validates: Requirements 1.1**

### Property 2: Repo_Ref round trip through import

For any owner/name pair and any issues/crew, `issuesToCrewData(issues, crew, { owner, name }).repo` equals `{ owner, name }`, and calling it with no repo argument leaves `repo` as `null`.

**Validates: Requirements 1.2**

### Property 3: Re-estimating hours never touches issue identity

For any imported crew, `reestimateHours(crew).origins[i].number`, `.labels`, and `reestimateHours(crew).repo` are deep-equal to `crew.origins[i].number`, `.labels`, and `crew.repo` for every `i`, even though `.hours` changes.

**Validates: Requirements 1.3**

### Property 4: Agent labels on an issue are never cut or capped

For any list of raw GitHub labels containing some labels whose name starts with `"agent:"` (of any length, including over `LABEL_LENGTH_MAX`) mixed with up to `LABEL_MAX + 5` other labels, every `agent:`-prefixed label survives in `labelsOf` unmodified and none is dropped for exceeding `LABEL_MAX`, while the non-`agent:` labels are still trimmed to `LABEL_LENGTH_MAX` and capped at `LABEL_MAX` among themselves.

**Validates: Requirements 1.4**

### Property 5: Manual and Kiro-sourced rows carry no issue number

For any crew produced by `kiroTasksToCrewData` or by `addTask`, every resulting origin has no `number` property.

**Validates: Requirements 1.5**

### Property 6: Actions exist exactly for imported issues, labelled with the assigned agent

For any CrewData built with a mix of imported rows (each with a distinct issue number) and manual rows, and any `roundRobin` bundles over that crew's tasks and hours, `buildActions(crew, bundles)` returns exactly one Action per imported row (none for manual rows or rows without a number), and each Action's `label` equals `agentLabel` of the agent whose bundle contains that row's task.

**Validates: Requirements 2.1, 2.2, 2.4**

### Property 7: Agent_Label formatting

For any agent name containing any mix of letters, digits, spaces and capitals, `agentLabel(name)` equals `"agent:"` followed by the name lowercased with every run of whitespace replaced by a single hyphen.

**Validates: Requirements 2.3**

### Property 8: removeLabels holds exactly the stale agent labels

For any Imported_Issue whose stored labels include zero or more `agent:`-prefixed labels and any Kit_Result assigning it to some agent, the Action's `removeLabels` equals the issue's `agent:`-prefixed labels minus the one equal to the Action's own `label` — so a label that already matches is left out, and every label that differs is listed.

**Validates: Requirements 2.5, 2.6**

### Property 9: buildActions is deterministic

For any CrewData and Kit_Result, calling `buildActions` on them twice produces deep-equal Action arrays.

**Validates: Requirements 2.9**

### Property 10: Label collision detection is exact

For any list of agent names, `hasLabelCollision(agents)` is `true` if and only if some two distinct positions in the list produce the same `agentLabel`.

**Validates: Requirements 3.2, 3.3**

### Property 11: Send_Section eligibility matches the origin and result shape

For any CrewData and any value of `ui.currentState` (present or `null`), the Send_Section is eligible exactly when `currentState` is non-null, `crew.repo` is set, `crew.origins` is non-empty, and every origin is `kind: 'imported'` with a numeric `number` — covering the sample (no repo), a Kiro import (no repo), any crew with a Manual_Row (one non-imported or number-less origin), and a Share_Link with no issue numbers (same shape as a Kiro import after decoding).

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 11.4**

### Property 12: The Writer sends exactly the expected request sequence

For any Repo_Ref and any list of Actions (each with a number, a label, and zero or more removeLabels), `sendLabels` issues, in order, one `DELETE .../labels/{name}` per `removeLabels` entry followed by one `POST .../labels` with body `{"labels":["<label>"]}`, for every Action in array order, all with the fixed header set and the DELETE label name URL-encoded — provided every request answers success.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.6**

### Property 13: Response status and headers map to one fixed Failure_Reason

For any HTTP status among 401, 403, 404, 429 and any value of the `x-ratelimit-remaining` header, `reasonFor` returns `unauthorized` only for 401, `rate_limit` for 429 or for 403 with `x-ratelimit-remaining: 0`, `forbidden` for 404 or for 403 without that header at 0, and `network` for anything else — and the Writer's returned reason for a failing request always matches this mapping.

**Validates: Requirements 7.3, 7.4, 7.5, 7.6**

### Property 14: The Token never appears in the Writer's output

For any token string and any Actions/repo/fake-fetch (including a fetch that echoes the token back in a response body or throws an error containing the token), the Writer's returned value, once serialized, never contains the token string.

**Validates: Requirements 8.2, 8.3**

### Property 15: Share_Link version 3 round-trips issue numbers and Repo_Ref

For any CrewData with a `repo` and origins carrying issue numbers, `decodeCrewData(encodeCrewData(crew))` yields a CrewData whose origins carry the same numbers (manual rows decode back to manual) and whose `repo` equals the original.

**Validates: Requirements 11.2**

### Property 16: Earlier Share_Link versions still decode

For any valid version-1 or version-2 payload (as accepted today), `decodeCrewData` of its encoded form returns CrewData with every origin `kind: 'manual'` and `repo: null`.

**Validates: Requirements 11.3**

### Property 17: Coach step 4 line follows the GitHub_Import flag only at step 4

For any coach snapshot reaching step 4, the shown text is the GitHub-specific line when `githubImport` is true and the existing step 4 line otherwise; for any snapshot at steps 1-3, the flag has no effect on the shown text.

**Validates: Requirements 10.1, 10.2**

### Testing notes

Properties 6, 8, 9 and 10 are exercised against the Kit's real `roundRobin` (imported from `/kit/fair.js`, as `crew-ef1.test.js` already does for other Agents_App tests) so that "the agent the Kit assigned" in the design document matches the Kit's actual output, not a stand-in. Property 12's generator produces 0-6 Actions with 0-3 `removeLabels` each, a small repo, and asserts against the fake fetch's recorded call list (url, method, headers, body) in order, mirroring the existing `fakeFetch`/`calls` pattern in `github.test.js`. Property 14 includes adversarial fakes: a fetch that resolves with the token inside the JSON body, and one that rejects with an `Error` whose message contains the token, to make sure no code path (including the `catch` branch) leaks it.

Unit tests stay few and example-driven, per `coach.test.js`/`events-import.test.js` conventions elsewhere in the app: one or two concrete cases per branch, with the properties above providing the input-space coverage.

### Separation guard additions (`separation.test.js`)

- Add `assign.js` to `PURE` (must exist, no browser API, no top-level mutable state).
- Add `github-write.js` to `IO_MODULES` (must exist, no DOM/storage API, no top-level mutable state, and — like `github.js` — no reference to the bare global `fetch`).
- Add `render-assign.js` to `RENDER` (must exist, no `addEventListener`, must not import `events.js`, no top-level state) and assert it stays under 250 lines.
- Add `events-assign.js` to `EVENT_FILES` (no top-level state, must not import `events.js`).
- Add `assign.js`, `github-write.js`, `render-assign.js`, `events-assign.js` to `CHECKED_FOR_EVAL` (no `eval`, `new Function`, or `innerHTML`).
- Add/keep the assertion that `events.js` stays at or below 364 lines (it gains one import and one call; if it would cross the line, the refresh call moves into `bindAssignEvents` triggering off `ui.currentState` changes instead — the design above keeps it to one line).

### Running the suite

After implementation, run `npx vitest run` and report the new total test count (R13.9).
