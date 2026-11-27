// Agents app entry. Wires state, render and events; all splits come from /kit via state.js.
import { loadKit, buildState, ui, NOT_FINISHED_HEADLINE } from './state.js';
import { renderHoursTable, renderNaive, renderRight, showHeadline, showKitError } from './render.js';
import { bindEvents } from './events.js';

function start(kitError) {
  if (kitError) return showKitError(kitError); // a failed kit import shows the fallback message (R15.1)
  renderHoursTable();
  const built = buildState();
  if (!built.ok) return showKitError(built.error);
  ui.currentState = built.value;
  renderNaive(built.value);
  renderRight(0, built.value);
  showHeadline(NOT_FINISHED_HEADLINE, '');
  bindEvents();
}

start(await loadKit());
