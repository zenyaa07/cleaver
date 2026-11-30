// Agents app entry. Wires state, render and events; all splits come from /kit via state.js.
import { loadKit, buildState, ui, NOT_FINISHED_HEADLINE } from './state.js';
import { createCrewData, validateCrewData } from './crew.js';
import { decodeCrewData } from './share.js';
import { renderNaive, renderRight, showKitError } from './render.js';
import { renderHoursTable, renderAgentCountControl, setGuidanceText } from './render-table.js';
import { renderImportControls } from './render-import.js';
import { setDealEnabled, showHeadline } from './render-result.js';
import { renderSendSection } from './render-assign.js';
import { bindEvents } from './events.js';
import { bindAssignEvents } from './events-assign.js';

function start(kitError) {
  if (kitError) return showKitError(kitError); // a failed kit import shows the fallback message (R15.1)
  const shared = decodeCrewData(location.hash.slice(1)); // the only hash read (R10.6)
  const useShared = shared !== null && validateCrewData(shared).valid; // else the Sample, silently (R10.4, R10.5)
  ui.crew = useShared ? shared : createCrewData();
  renderHoursTable(ui.crew);
  renderAgentCountControl(ui.crew.agents.length);
  renderImportControls(ui.crew, ui.source); // Source note and Re-estimate button for a shared or sample crew
  setGuidanceText(useShared); // edited wording only for a shared table (R10.2)
  const built = buildState();
  if (!built.ok) return showKitError(built.error);
  ui.currentState = built.value;
  renderNaive(built.value);
  renderRight(0, built.value);
  showHeadline(NOT_FINISHED_HEADLINE);
  setDealEnabled(true, '');
  renderSendSection();
  bindEvents();
  bindAssignEvents(); // after bindEvents so its document listeners run after the main handlers
}

start(await loadKit());
