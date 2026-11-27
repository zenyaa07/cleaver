// Agents events: the pick player, announcements, focus and listeners.
import { kit, ui, recordPick, PICK_MS, GAP_MS, NOT_FINISHED_HEADLINE } from './state.js';
import {
  $,
  formatHeadline,
  showHeadline,
  showBadges,
  hideBadges,
  prefersReducedMotion,
  renderRight,
  setControls,
  setCounter,
  setLiveText,
  cancelPickAnimations,
  clearPicking,
  playPickMotion,
} from './render.js';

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
  const { headline, support } = formatHeadline(ui.currentState.compare);
  showHeadline(headline, support);
  // The last pick and the result settle together; one message keeps the last pick from being cut off.
  const lead = !skipped && ui.lastPickText ? `${ui.lastPickText}. ` : '';
  ui.lastPickText = '';
  announce(`${lead}${headline}. ${support}`);
  // Badges appear after the headline. Only a full, motion-enabled run fades them in.
  showBadges(ui.currentState.fair.ef1.pairs, { fade: !skipped && !prefersReducedMotion() });
}

function onReset() {
  hideBadges();
  showHeadline(NOT_FINISHED_HEADLINE, '');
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
  setCounter(`Pick ${k} of ${state.picks.length} · ${kit.AGENTS[pick.agent].name}`);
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

export function bindEvents() {
  $('deal-btn').addEventListener('click', deal);
  $('skip-btn').addEventListener('click', skip);
  $('replay-btn').addEventListener('click', replay);
  $('ef1-badges').addEventListener('click', toggleBadge);
}
