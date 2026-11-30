// Agents app entry. Wires state, render and events; all splits come from /kit via state.js.
import { loadKit, buildState, ui, NOT_FINISHED_HEADLINE } from './state.js';
import { createCrewData, isEdited } from './crew.js';
import { renderNaive, renderRight, showKitError } from './render.js';
import { renderHoursTable, renderAgentCountControl, setGuidanceText } from './render-table.js';
import { setDealEnabled, showHeadline } from './render-result.js';
import { bindEvents } from './events.js';

function start(kitError) {
  if (kitError) return showKitError(kitError); // a failed kit import shows the fallback message (R15.1)
  ui.crew = createCrewData(); // boot on the Sample (R1.1, R1.2)
  renderHoursTable(ui.crew);
  renderAgentCountControl(ui.crew.agents.length);
  setGuidanceText(isEdited(ui.crew));
  const built = buildState();
  if (!built.ok) return showKitError(built.error);
  ui.currentState = built.value;
  renderNaive(built.value);
  renderRight(0, built.value);
  showHeadline(NOT_FINISHED_HEADLINE);
  setDealEnabled(true, '');
  bindEvents();
}

start(await loadKit());
