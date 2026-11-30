// Agents events: the pick player, announcements, focus and listeners.
import { ui, buildState, recordPick, PICK_MS, GAP_MS, NOT_FINISHED_HEADLINE } from './state.js';
import { $, prefersReducedMotion } from './render-util.js';
import {
  renderRight,
  setControls,
  setCounter,
  setLiveText,
  cancelPickAnimations,
  clearPicking,
  playPickMotion,
  clearColumns,
  renderNaive,
  showKitError,
} from './render.js';
import {
  renderHoursTable,
  renderAgentCountControl,
  setGuidanceText,
} from './render-table.js';
import {
  setImportLoading,
  setImportMessage,
  setCopyLinkEnabled,
  showLinkField,
  hideLinkField,
  showLinkCopied,
  hideLinkCopied,
} from './render-share.js';
import {
  formatHeadline,
  showHeadline,
  showBadges,
  hideBadges,
  setDealEnabled,
  clearCostRow,
  renderCostRow,
} from './render-result.js';
import { captureFieldFocus, restoreFieldFocus, focusAfterRemove, focusAfterAdd } from './render-focus.js';
import { costRowLines, costRowAnnouncement } from './format.js';
import { validateCrewData, isEdited } from './crew.js';
import { issuesToCrewData } from './import-crew.js';
import { bindImportEvents } from './events-import.js';
import { bindCoachEvents } from './events-coach.js';
import { withChop } from './events-chop.js';
import { renderImportControls } from './render-import.js';
import { REASON_DEAL_DISABLED, IMPORT_REASON_MESSAGES, MSG_IMPORT_SUCCESS, MSG_LINK_COPIED, LINK_COPIED_VISIBLE_MS } from './data.js';
import { fetchOpenIssues, parseRepoSlug } from './github.js';
import { encodeCrewData } from './share.js';
import { writeShareHash, copyCurrentUrl } from './link.js';
import {
  setTaskName,
  setAgentName,
  setHour,
  addTask,
  removeTask,
  setAgentCount,
  resetToSample,
} from './crew.js';

// ---------- Announcements ----------

// Clear, then set on a later tick, so a repeated identical message is still read.
function announce(text) {
  ui.announceToken += 1;
  const token = ui.announceToken;
  setLiveText('');
  setTimeout(() => {
    if (token === ui.announceToken) setLiveText(text);
  }, 50);
}

function clearAnnouncement() {
  ui.announceToken += 1;
  setLiveText('');
}

function onPickSettled(pick) {
  announce(recordPick(pick));
}

function onFinished({ skipped }) {
  const { headline } = formatHeadline(ui.currentState.compare);
  showHeadline(headline);
  ui.lastPickText = '';
  const { cost, compare } = ui.currentState;
  renderCostRow(cost, compare);
  // One message per finished Deal: the Headline text plus the Cost_Row lines.
  announce(costRowAnnouncement(headline, costRowLines(cost, compare)));
  // Badges appear after the headline. Only a full, motion-enabled run fades them in.
  showBadges(ui.currentState.fair.ef1.pairs, { fade: !skipped && !prefersReducedMotion() });
}

function onReset() {
  hideBadges();
  showHeadline(NOT_FINISHED_HEADLINE);
  ui.lastPickText = '';
  clearAnnouncement();
}

// ---------- Player ----------

function schedule(run, ms, fn) {
  const id = setTimeout(() => {
    if (run !== ui.player.run) return; // stale timer from a cancelled run
    fn();
  }, ms);
  ui.player.timers.push(id);
}

function cancelRun() {
  ui.player.run += 1;
  ui.player.timers.forEach((id) => clearTimeout(id));
  ui.player.timers = [];
  cancelPickAnimations();
}

// A control that was just disabled or hidden drops focus to <body>. Hand focus to the next
// usable control, but only when focus was on one of the three buttons (or lost).
function moveFocusTo(id) {
  const active = document.activeElement;
  const lost = !active || active === document.body || ['deal-btn', 'skip-btn', 'replay-btn'].includes(active.id);
  if (lost) $(id).focus();
}

function playPick(k) {
  const state = ui.currentState;
  const pick = state.picks[k - 1];
  playPickMotion(k, state);
  setCounter(`Pick ${k} of ${state.picks.length} · ${ui.crew.agents[pick.agent]}`);
}

function finish({ skipped }) {
  ui.player.phase = 'done';
  setCounter('');
  setControls({ deal: false, skip: false, replay: true });
  moveFocusTo('replay-btn');
  onFinished({ skipped });
}

function deal() {
  if (!ui.currentState || ui.player.phase === 'playing') return;
  cancelRun();
  const state = ui.currentState;
  const total = state.picks.length;
  if (prefersReducedMotion()) {
    renderRight(total, state);
    finish({ skipped: false });
    return;
  }
  const run = ui.player.run;
  ui.player.phase = 'playing';
  setControls({ deal: false, skip: true, replay: false });
  moveFocusTo('skip-btn');
  renderRight(0, state);
  for (let k = 1; k <= total; k += 1) {
    const start = (k - 1) * (PICK_MS + GAP_MS);
    schedule(run, start, () => playPick(k));
    schedule(run, start + PICK_MS, () => {
      clearPicking();
      onPickSettled(state.picks[k - 1]);
      if (k === total) finish({ skipped: false });
    });
  }
}

function skip() {
  if (ui.player.phase !== 'playing') return;
  cancelRun();
  renderRight(ui.currentState.picks.length, ui.currentState);
  finish({ skipped: true });
}

function replay() {
  if (!ui.currentState || ui.player.phase !== 'done') return;
  cancelRun();
  onReset();
  if (prefersReducedMotion()) {
    renderRight(ui.currentState.picks.length, ui.currentState);
    finish({ skipped: false });
    return;
  }
  ui.player.phase = 'idle';
  setCounter('');
  renderRight(0, ui.currentState);
  setControls({ deal: true, skip: false, replay: false });
  moveFocusTo('deal-btn');
}

// One delegated listener opens and closes the EF1 detail panels.
function toggleBadge(event) {
  const button = event.target.closest?.('.ef1-badge');
  if (!button) return;
  button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
}

// ---------- Crew edits ----------

// Runs after the crew is stored and validated. While any field is invalid no Kit function is
// called and there is no state to deal. When valid, buildState() feeds the start state; a failed
// Kit call shows the Kit error element (columns hidden).
function refreshState(validation) {
  ui.currentState = null;
  clearColumns();
  if (!validation.valid) return;
  const built = buildState();
  if (!built.ok) {
    showKitError(built.error);
    return;
  }
  for (const id of ['columns', 'headline-block']) {
    const node = $(id);
    if (node) node.hidden = false;
  }
  const message = $('error-message');
  if (message) message.hidden = true;
  ui.currentState = built.value;
  renderNaive(built.value);
  renderRight(0, built.value);
}

// The one path for every crew edit and for Reset. Table fields keep focus and caret.
function onCrewChanged(next) {
  cancelRun();
  ui.player.phase = 'idle';
  ui.crew = next;
  const validation = validateCrewData(next);
  const saved = captureFieldFocus();
  renderHoursTable(next, validation);
  renderAgentCountControl(next.agents.length);
  renderImportControls(next, ui.source);
  restoreFieldFocus(saved);
  setGuidanceText(isEdited(next));
  onReset(); // Start_Headline, no badges, announcement cleared
  setCounter('');
  clearCostRow();
  refreshState(validation);
  setControls({ deal: validation.valid, skip: false, replay: false });
  setDealEnabled(validation.valid, REASON_DEAL_DISABLED);
  setCopyLinkEnabled(validation.valid, REASON_DEAL_DISABLED);
}

// Finite numbers become numbers; anything else (empty, "abc", "1e999") stays as typed.
function parseHour(raw) {
  const text = String(raw).trim();
  if (text === '') return raw;
  const n = Number(text);
  return Number.isFinite(n) ? n : raw;
}

// Delegated from document: render.js recreates the controls and creates some containers lazily.
function onFieldEdit(event) {
  const input = event.target.closest?.('input[data-kind]');
  if (!input) return;
  const { kind } = input.dataset;
  const task = Number(input.dataset.task);
  const agent = Number(input.dataset.agent);
  if (kind === 'task-name') onCrewChanged(setTaskName(ui.crew, task, input.value));
  else if (kind === 'agent-name') onCrewChanged(setAgentName(ui.crew, agent, input.value));
  else if (kind === 'hour') onCrewChanged(setHour(ui.crew, agent, task, parseHour(input.value)));
}

function onCrewClick(event) {
  const target = event.target.closest?.('[data-action], .count-choice, #reset-btn');
  if (!target || target.disabled) return;
  const { action } = target.dataset;
  if (target.classList.contains('count-choice')) {
    const before = ui.crew.agents.length;
    onCrewChanged(setAgentCount(ui.crew, Number(target.dataset.count)));
    if (ui.crew.agents.length !== before) announce(`${ui.crew.agents.length} agents.`);
  } else if (action === 'add-task') {
    const before = ui.crew.tasks.length;
    onCrewChanged(addTask(ui.crew));
    if (ui.crew.tasks.length !== before) announce(`${ui.crew.tasks.length} tasks.`);
    focusAfterAdd();
  } else if (action === 'remove-task') {
    const index = Number(target.dataset.task);
    const before = ui.crew.tasks.length;
    onCrewChanged(removeTask(ui.crew, index));
    if (ui.crew.tasks.length !== before) announce(`${ui.crew.tasks.length} tasks.`);
    focusAfterRemove(index);
  } else if (action === 'reset' || target.id === 'reset-btn') {
    onCrewChanged(resetToSample());
  }
}

// ---------- Import and share ----------

function shownImportMessage(text) {
  setImportMessage(text);
  announce(text);
}

// `deps` lets tests inject fakes; the defaults are the real browser pieces.
export async function onImportSubmit(event, deps = {}) {
  const { fetchFn = (...args) => globalThis.fetch(...args), readSlug = () => $('import-repo')?.value ?? '' } = deps;
  event?.preventDefault?.();
  if (ui.importing) return;
  setImportMessage('');
  ui.importing = true; setImportLoading(true);
  try {
    const result = await fetchOpenIssues(readSlug(), fetchFn);
    if (result.ok) {
      const slug = parseRepoSlug(readSlug());
      onCrewChanged(issuesToCrewData(result.issues, ui.crew, slug && { owner: slug.owner, name: slug.repo }));
      shownImportMessage(MSG_IMPORT_SUCCESS.replace('{n}', String(result.issues.length)));
    } else {
      shownImportMessage(IMPORT_REASON_MESSAGES[result.reason] ?? IMPORT_REASON_MESSAGES.network);
    }
  } finally {
    ui.importing = false;
    setImportLoading(false);
  }
}

// Shows the visible note for about 3 seconds; a repeat click restarts the timer.
function flashLinkCopied() {
  clearTimeout(ui.linkCopiedTimer);
  showLinkCopied();
  ui.linkCopiedTimer = setTimeout(() => {
    ui.linkCopiedTimer = null;
    hideLinkCopied();
  }, LINK_COPIED_VISIBLE_MS);
}
export async function onCopyLink(deps = {}) {
  const { writeHash = writeShareHash, copyUrl = copyCurrentUrl, getHref = () => location.href } = deps;
  if (!validateCrewData(ui.crew).valid) return;
  writeHash(encodeCrewData(ui.crew));
  const copied = await copyUrl();
  if (copied) {
    hideLinkField();
    flashLinkCopied();
    announce(MSG_LINK_COPIED);
  } else {
    clearTimeout(ui.linkCopiedTimer);
    hideLinkCopied();
    const wrap = showLinkField(getHref());
    const input = wrap?.querySelector?.('input');
    input?.focus?.();
    input?.select?.();
  }
}

function onCopyLinkClick(event) {
  const button = event.target.closest?.('#copy-link-btn');
  if (!button || button.disabled) return;
  onCopyLink();
}

export function bindEvents() {
  document.addEventListener('submit', (event) => {
    if (event.target?.id === 'import-form') onImportSubmit(event);
  });
  document.addEventListener('click', onCopyLinkClick);
  document.addEventListener('input', onFieldEdit);
  document.addEventListener('change', onFieldEdit);
  document.addEventListener('click', onCrewClick);
  $('deal-btn').addEventListener('click', withChop(deal));
  $('skip-btn').addEventListener('click', skip);
  $('replay-btn').addEventListener('click', replay);
  $('ef1-badges').addEventListener('click', toggleBadge);
  bindImportEvents(onCrewChanged, announce);
  bindCoachEvents(announce);
}
