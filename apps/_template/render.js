// DOM building from state. No listeners, no focus, no state of its own.
import { RATING_VALUES, DEFAULT_RATING, REVEAL_IDS, DUPLICATE_PICK_TEXT } from './data.js';

export const $ = (id) => document.getElementById(id);

function option(value, label, selected) {
  const o = document.createElement('option');
  o.value = String(value);
  o.textContent = label;
  o.selected = selected;
  return o;
}

function select(id, labelText, options) {
  const el = document.createElement('select');
  el.id = id;
  el.setAttribute('aria-label', labelText);
  options.forEach((o) => el.append(o));
  return el;
}

export function renderRows(state) {
  const rows = $('rows');
  rows.replaceChildren();
  state.items.forEach((item, i) => {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = item;

    const ratingCell = document.createElement('td');
    ratingCell.append(select(
      `rating-${i}`, `Rating for ${item}`,
      RATING_VALUES.map((v) => option(v, v, v === DEFAULT_RATING)),
    ));

    const plateCell = document.createElement('td');
    plateCell.append(select(
      `plate-${i}`, `Plate for ${item}`,
      Array.from({ length: state.n }, (_, p) => option(p, `Plate ${p + 1}`, p === state.plateOf[i])),
    ));

    tr.append(th, ratingCell, plateCell);
    rows.append(tr);
  });
}

export function renderPicks(state, order) {
  $('order').textContent =
    `Pick order: ${order.map((p) => `Person ${p + 1}`).join(', then ')}. The cutter picks last.`;

  const box = $('picks');
  box.replaceChildren();
  order.slice(0, -1).forEach((person, s) => {
    const div = document.createElement('div');
    div.className = 'pick';
    const label = document.createElement('label');
    label.htmlFor = `pick-${s}`;
    label.textContent = `Person ${person + 1} takes`;
    const sel = select(
      `pick-${s}`, `Plate taken by Person ${person + 1}`,
      Array.from({ length: state.n }, (_, p) => option(p, `Plate ${p + 1}`, p === state.picks[s])),
    );
    sel.removeAttribute('aria-label');
    div.append(label, sel);
    box.append(div);
  });
}

export function revealSections() {
  REVEAL_IDS.forEach((id) => { $(id).hidden = false; });
}

export function renderResult(view) {
  const status = $('envy');
  const next = $('next');
  $('totals').textContent =
    `Plate totals (cutter's ratings): ${view.totals.map((t, p) => `Plate ${p + 1} = ${t}`).join(', ')}.`;

  if (view.duplicate) {
    status.className = 'warn';
    status.textContent = DUPLICATE_PICK_TEXT;
    next.textContent = '';
    return;
  }
  status.className = view.envies ? 'warn' : 'ok';
  status.textContent =
    `Cutter gets Plate ${view.cutterPlate + 1}. cutterEnvies: ${view.envies}. ` +
    (view.envies ? 'The cut was not fair.' : 'The cut was fair.');
  next.textContent = `Next round, Person ${view.next + 1} cuts.`;
}
