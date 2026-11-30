// Ghost coach events: watches the table, the Replay button and the Hide button, then moves the strip on.
// `announce` is passed in, so this file does not import events.js. Flags live in state.js (ui.coach).
import { ui } from './state.js';
import { coachStep, coachTarget } from './coach.js';
import { COACH_ANNOUNCE_DELAY_MS, COACH_GLOW_MS, SOURCE_KEYS } from './data.js';
import { showCoachLine, setCoachHidden, revealControl, clearGlow } from './render-coach.js';
import { $ } from './render-util.js';
// The source only counts once the visitor has pressed a source button; ui.source starts as 'github'.
function snapshot() {
  const source = ui.coach.sourceChosen ? ui.source : null;
  return { ...ui.coach, source, dealReady: ui.currentState !== null, githubImport: ui.crew?.repo != null };
}
export function makeCoachHandlers(announce = () => { }) {
  // Shows the current line. Announces once per change of line, after a short delay.
  function refresh() {
    const { step, text, label } = coachStep(snapshot());
    const changed = text !== ui.coach.text;
    ui.coach.step = step;
    ui.coach.text = text;
    showCoachLine(text, label);
    if (!changed || ui.coach.hidden) return;
    setTimeout(() => {
      if (ui.coach.text === text && !ui.coach.hidden) announce(`${label}. ${text}`);
    }, COACH_ANNOUNCE_DELAY_MS);
  }
  // The table is rebuilt on every crew change (edit, import, reset).
  function onTableChanged() {
    ui.coach.touched = true;
    ui.coach.reviewed = false;
    if (ui.crew?.origins?.some?.((o) => o?.kind === 'imported')) ui.coach.imported = true;
    refresh();
  }
  // Leaving the table section after a change means the visitor has looked at the hours.
  function onFocusOut(event) {
    if (!ui.coach.touched || !event.target?.closest?.('#hours')) return;
    if (event.relatedTarget?.closest?.('#hours')) return;
    ui.coach.reviewed = true;
    refresh();
  }
  function onReplayChanged() {
    if ($('replay-btn')?.disabled === false) ui.coach.dealt = true;
    refresh();
  }
  function onSourceClick(event) {
    const source = event.target?.closest?.('.source-choice')?.dataset?.source;
    if (!SOURCE_KEYS.includes(source)) return;
    ui.coach.sourceChosen = true;
    refresh();
  }
  function onHideClick(event) {
    if (!event.target?.closest?.('[data-action="hide-coach"]')) return;
    ui.coach.hidden = true;
    setCoachHidden(true);
  }
  // The glow ring lasts COACH_GLOW_MS, then goes.
  function onShowClick(event) {
    if (!event.target?.closest?.('[data-action="show-coach-target"]')) return;
    clearTimeout(ui.coach.glowTimer);
    if (!revealControl(coachTarget(snapshot()))) return;
    ui.coach.glowTimer = setTimeout(clearGlow, COACH_GLOW_MS);
  }
  return { refresh, onTableChanged, onFocusOut, onReplayChanged, onSourceClick, onHideClick, onShowClick };
}
export function bindCoachEvents(announce) {
  const h = makeCoachHandlers(announce);
  h.refresh();
  document.addEventListener('focusout', h.onFocusOut);
  document.addEventListener('click', h.onSourceClick);
  document.addEventListener('click', h.onHideClick);
  document.addEventListener('click', h.onShowClick);
  new MutationObserver(h.onTableChanged).observe($('hours-body'), { childList: true });
  new MutationObserver(h.onReplayChanged).observe($('replay-btn'), { attributes: true, attributeFilter: ['disabled'] });
  return h;
}
