import { plateTotals, pickOrder, cutterEnvies, nextCutter } from '../../kit/fair.js';

const CUTTER = 0; // Person 1 cuts. Change this to rotate the cutter.

const $ = (id) => document.getElementById(id);
let items = [];
let n = 3;
let ratings = [];
let plateOf = [];
let picks = []; // picks[s] = plate chosen by the s-th picker in pickOrder

function option(value, label, selected) {
  const o = document.createElement('option');
  o.value = String(value);
  o.textContent = label;
  o.selected = selected;
  return o;
}

function select(id, labelText, options, onChange) {
  const el = document.createElement('select');
  el.id = id;
  el.setAttribute('aria-label', labelText);
  options.forEach((o) => el.append(o));
  el.addEventListener('change', onChange);
  return el;
}

function setup(event) {
  event.preventDefault();
  items = $('items').value.split('\n').map((s) => s.trim()).filter(Boolean);
  n = Number($('people').value);
  ratings = items.map(() => 3);
  plateOf = items.map((_, i) => i % n);
  picks = Array.from({ length: n - 1 }, (_, s) => s);

  const rows = $('rows');
  rows.replaceChildren();
  items.forEach((item, i) => {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = item;

    const ratingCell = document.createElement('td');
    ratingCell.append(select(
      `rating-${i}`, `Rating for ${item}`,
      [1, 2, 3, 4, 5].map((v) => option(v, v, v === 3)),
      (e) => { ratings[i] = Number(e.target.value); render(); },
    ));

    const plateCell = document.createElement('td');
    plateCell.append(select(
      `plate-${i}`, `Plate for ${item}`,
      Array.from({ length: n }, (_, p) => option(p, `Plate ${p + 1}`, p === plateOf[i])),
      (e) => { plateOf[i] = Number(e.target.value); render(); },
    ));

    tr.append(th, ratingCell, plateCell);
    rows.append(tr);
  });

  const order = pickOrder(n, CUTTER);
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
      Array.from({ length: n }, (_, p) => option(p, `Plate ${p + 1}`, p === picks[s])),
      (e) => { picks[s] = Number(e.target.value); render(); },
    );
    sel.removeAttribute('aria-label');
    div.append(label, sel);
    box.append(div);
  });

  ['cut', 'pick', 'result'].forEach((id) => { $(id).hidden = false; });
  render();
}

function render() {
  const totals = plateTotals(ratings, plateOf, n);
  const taken = new Set(picks);
  const status = $('envy');
  const next = $('next');
  $('totals').textContent =
    `Plate totals (cutter's ratings): ${totals.map((t, p) => `Plate ${p + 1} = ${t}`).join(', ')}.`;

  if (taken.size !== picks.length) {
    status.className = 'warn';
    status.textContent = 'Two pickers chose the same plate. Give each picker a different plate.';
    next.textContent = '';
    return;
  }
  const cutterPlate = [...totals.keys()].find((p) => !taken.has(p));
  const envies = cutterEnvies(totals, cutterPlate);
  status.className = envies ? 'warn' : 'ok';
  status.textContent =
    `Cutter gets Plate ${cutterPlate + 1}. cutterEnvies: ${envies}. ` +
    (envies ? 'The cut was not fair.' : 'The cut was fair.');
  next.textContent = `Next round, Person ${nextCutter(CUTTER, n) + 1} cuts.`;
}

$('setup').addEventListener('submit', setup);
