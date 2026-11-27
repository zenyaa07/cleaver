// Listeners. Reads the form, updates state, asks render.js to redraw.
import { state, setup, setRating, setPlate, setPick, order, derive } from './state.js';
import { $, renderRows, renderPicks, revealSections, renderResult } from './render.js';

const onSetup = (event) => {
  event.preventDefault();
  setup($('items').value, $('people').value);
  renderRows(state);
  renderPicks(state, order());
  revealSections();
  renderResult(derive());
};

// Change handlers use the select id (rating-0, plate-2, pick-1) to find the row.
const onChange = (kind, update) => (event) => {
  const match = event.target.id.match(new RegExp(`^${kind}-(\\d+)$`));
  if (!match) return;
  update(Number(match[1]), event.target.value);
  renderResult(derive());
};

export function bindEvents() {
  $('setup').addEventListener('submit', onSetup);
  $('rows').addEventListener('change', (event) => {
    onChange('rating', setRating)(event);
    onChange('plate', setPlate)(event);
  });
  $('picks').addEventListener('change', onChange('pick', setPick));
}
