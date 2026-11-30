// Ghost coach events: watches the table, the Replay button and the Hide button, then moves the strip on.
// `announce` is passed in, so this file does not import events.js. Flags live in state.js (ui.coach).
import { ui } from './state.js';
import { coachStep } from './coach.js';
import { COACH_ANNOUNCE_DELAY_MS } from './data.js';
import { showCoachLine, setCoachHidden } from './render-coach.js';
import { $ } from './render-util.js';
function snapshot() {
  return { ...ui.coach, dealReady: ui.currentState !== null };
}
// Shows the line for the current snapshot. Announces once per step change, after a short delay.
export function makeCoachHandlers(announce = () => {}) {
  function refresh() {
    const { step, text } = coachStep(snapshot());
    const changed = step !== ui.coach.step;
    ui.coach.step = step;
    showCoachLine(text);
    if (!changed || ui.coach.hidden) return;
    setTimeout(() => {
      if (ui.coach.step === step && !ui.coach.hidden) announce(text);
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
  function onHideClick(event) {
    if (!event.target?.closest?.('[data-action="hide-coach"]')) return;
    ui.coach.hidden = true;
    setCoachHidden(true);
  }
  return { refresh, onTableChanged, onFocusOut, onReplayChanged, onHideClick };
}
export function bindCoachEvents(announce) {
  const h = makeCoachHandlers(announce);
  h.refresh();
  document.addEventListener('focusout', h.onFocusOut);
  document.addEventListener('click', h.onHideClick);
  new MutationObserver(h.onTableChanged).observe($('hours-body'), { childList: true });
  new MutationObserver(h.onReplayChanged).observe($('replay-btn'), { attributes: true, attributeFilter: ['disabled'] });
  return h;
}
