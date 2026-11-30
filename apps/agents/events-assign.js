// Send to GitHub events: token input, Send click, and keeping the Send_Section in step with the crew and result.
// Does not import events.js and never calls onCrewChanged: a send changes GitHub and the label tags, not the crew.
// events.js cannot call refresh, so bindAssignEvents re-checks after the existing handlers (see settleSoon).
import { ui } from './state.js';
import { hasLabelCollision, buildActions, agentLabel } from './assign.js';
import { sendLabels } from './github-write.js';
import {
  setSendVisible, setSendEnabled, setSendStatus, clearSendToken, showAgentLabelTags, clearAgentLabelTags,
} from './render-assign.js';
import {
  MSG_SEND_PROGRESS, MSG_SEND_DONE, MSG_SEND_NETWORK, MSG_LABEL_COLLISION, SEND_REASON_MESSAGES,
} from './data.js';
import { $ } from './render-util.js';

const RECHECK_MS = 100;

// True only while every row is an Imported_Issue from a GitHub_Import and a Fair_Split_Result exists.
function isEligible() {
  const { crew, currentState } = ui;
  return Boolean(
    currentState &&
      crew?.repo &&
      crew.origins?.length > 0 &&
      crew.origins.every((origin) => origin.kind === 'imported' && Number.isInteger(origin.number)),
  );
}

// Work still going on that can re-render rows or replace the crew without a further DOM event.
function isBusy() {
  return Boolean(ui.importing || ui.player?.phase === 'playing');
}

export function makeAssignHandlers(deps = {}) {
  const { readToken = () => $('send-token')?.value ?? '' } = deps;
  // Non-secret record of a successful send: the result it belongs to and the label text per agent.
  let sent = null;

  // Writes the collision text only while a collision exists; clears the line only if it shows that text.
  function syncCollisionText(collision) {
    const shown = $('send-status')?.textContent ?? '';
    if (collision && shown !== MSG_LABEL_COLLISION) setSendStatus(MSG_LABEL_COLLISION);
    else if (!collision && shown === MSG_LABEL_COLLISION) setSendStatus('');
  }

  // Safe to call at any time and as often as needed. Never touches progress, done or failure messages.
  function refresh() {
    if (sent && sent.state !== ui.currentState) sent = null; // the result changed or was cleared
    if (!sent) clearAgentLabelTags();
    else showAgentLabelTags(sent.labels); // rows are re-created on render, so put the tags back
    const eligible = isEligible();
    setSendVisible(eligible);
    const collision = eligible && hasLabelCollision(ui.crew.agents);
    syncCollisionText(collision);
    setSendEnabled(eligible && !collision && !ui.sending && readToken() !== '');
  }

  function onTokenInput() {
    refresh();
  }

  async function onSendClick(event, sendDeps = {}) {
    const { fetchFn = (...args) => globalThis.fetch(...args) } = sendDeps;
    const button = event.target?.closest?.('#send-btn');
    if (!button || button.disabled || ui.sending) return;
    const token = readToken(); // read once; lives only in this local variable
    if (token === '') return;
    if (!isEligible() || hasLabelCollision(ui.crew.agents)) return;

    const { crew, currentState } = ui;
    const actions = buildActions(crew, currentState.fair.bundles);
    ui.sending = true;
    setSendEnabled(false);
    try {
      const result = await sendLabels(crew.repo, actions, token, fetchFn, (i, total) =>
        setSendStatus(MSG_SEND_PROGRESS.replace('{n}', String(i + 1)).replace('{total}', String(total))),
      );
      if (result.ok) {
        setSendStatus(MSG_SEND_DONE.replace('{total}', String(result.labelled)));
        clearSendToken();
        sent = { state: currentState, labels: crew.agents.map(agentLabel) };
      } else {
        const reason = SEND_REASON_MESSAGES[result.reason] ?? MSG_SEND_NETWORK;
        setSendStatus(`${reason} ${result.labelled} issues labelled.`); // token input keeps its text for a retry
      }
    } finally {
      ui.sending = false;
      refresh();
    }
  }

  return { refresh, onTokenInput, onSendClick };
}

// Call after bindEvents() so these document listeners run after the main handlers for the same event.
export function bindAssignEvents() {
  const handlers = makeAssignHandlers();
  let timer = null;

  // events.js handlers change the crew and result without calling refresh, some of them later than the
  // event itself (a pick-by-pick Deal re-renders the agent rows; an import resolves after a fetch).
  // So after any click, input, change or submit: refresh once the current handlers are done, then keep
  // re-checking every RECHECK_MS while a deal or import is running, and once more when it ends.
  function settle() {
    timer = null;
    handlers.refresh();
    if (isBusy()) timer = setTimeout(settle, RECHECK_MS);
  }
  function settleSoon() {
    if (timer === null) timer = setTimeout(settle, 0);
  }

  document.addEventListener('input', handlers.onTokenInput);
  document.addEventListener('click', (event) => handlers.onSendClick(event));
  for (const type of ['click', 'input', 'change', 'submit']) document.addEventListener(type, settleSoon);
  handlers.refresh();
  return handlers;
}
