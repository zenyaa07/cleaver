// Import and strength events: Strength changes, the Re-estimate button, the source choice and the Kiro form.
// onCrewChanged and announce are passed in, so this file does not import events.js. Handlers hold no state;
// the crew, the chosen source and the checkbox value live in state.js.
import { ui } from './state.js';
import {
  STRENGTH_KEYS, SOURCE_KEYS, TASK_MIN, KIRO_INPUT_MAX, MSG_KIRO_TOO_LONG, MSG_KIRO_TOO_FEW, MSG_KIRO_SUCCESS,
} from './data.js';
import { setStrength } from './crew.js';
import { reestimateHours, kiroTasksToCrewData } from './import-crew.js';
import { parseKiroTasks } from './kirotasks.js';
import { setSourceChosen, setKiroMessage } from './render-import.js';
import { $ } from './render-util.js';
// Handlers for one onCrewChanged and one announce. Kept apart from the listener wiring so tests can call them directly.
export function makeImportHandlers(onCrewChanged, announce = () => {}) {
  function onStrengthChange(event) {
    const select = event.target?.closest?.('select[data-kind="strength"]');
    if (!select || !STRENGTH_KEYS.includes(select.value)) return;
    onCrewChanged(setStrength(ui.crew, Number(select.dataset.agent), select.value));
  }
  function onReestimateClick(event) {
    const button = event.target?.closest?.('[data-action="reestimate"]');
    if (!button || button.disabled) return;
    onCrewChanged(reestimateHours(ui.crew));
  }
  // Only the chosen source and the shown form change. The crew and the typed text are left alone.
  function onSourceClick(event) {
    const button = event.target?.closest?.('.source-choice');
    const source = button?.dataset?.source;
    if (!SOURCE_KEYS.includes(source)) return;
    ui.source = source;
    setSourceChosen(source);
  }
  function onUnfinishedChange(event) {
    const box = event.target?.closest?.('#kiro-unfinished');
    if (box) ui.onlyUnfinished = Boolean(box.checked);
  }
  // Messages are fixed strings from data.js; pasted text is never echoed.
  function shownKiroMessage(text) {
    setKiroMessage(text);
    announce(text);
  }
  // `deps` lets tests inject the text; the default reads the textarea.
  function onKiroSubmit(event, deps = {}) {
    const { readText = () => $('kiro-textarea')?.value ?? '' } = deps;
    event?.preventDefault?.();
    setKiroMessage('');
    const text = readText();
    if (text.length > KIRO_INPUT_MAX) return shownKiroMessage(MSG_KIRO_TOO_LONG);
    const tasks = parseKiroTasks(text, { onlyUnfinished: ui.onlyUnfinished });
    if (tasks.length < TASK_MIN) return shownKiroMessage(MSG_KIRO_TOO_FEW);
    onCrewChanged(kiroTasksToCrewData(tasks, ui.crew));
    return shownKiroMessage(MSG_KIRO_SUCCESS.replace('{n}', String(tasks.length)));
  }
  function onKiroFormSubmit(event) {
    if (event.target?.id === 'kiro-form') onKiroSubmit(event);
  }
  return { onStrengthChange, onReestimateClick, onSourceClick, onUnfinishedChange, onKiroSubmit, onKiroFormSubmit };
}
// Delegated from document, like the listeners in events.js: the controls are recreated on every render.
export function bindImportEvents(onCrewChanged, announce) {
  const handlers = makeImportHandlers(onCrewChanged, announce);
  document.addEventListener('change', handlers.onStrengthChange);
  document.addEventListener('change', handlers.onUnfinishedChange);
  document.addEventListener('click', handlers.onReestimateClick);
  document.addEventListener('click', handlers.onSourceClick);
  document.addEventListener('submit', handlers.onKiroFormSubmit);
}
