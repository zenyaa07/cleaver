// Result rendering: headline, EF1 badges, Deal reason and Cost_Row. No listeners.
// The badge expand/collapse click is handled by one delegated listener in events.js.
import { ui } from './state.js';
import { costRowLines } from './format.js';
import { $, el, ensure, formatHours } from './render-util.js';

// Pure: turns a compareSlowest result into the headline text (R11.1, R11.2, R11.5).
// The slowest finishes are shown by the cost row, so there is no support line.
export function formatHeadline(compare) {
  const headline =
    compare.percentSooner > 0
      ? `Slowest agent finishes ${Math.round(compare.percentSooner)}% sooner`
      : 'Fair split finishes at the same time or later';
  return { headline };
}

export function showHeadline(headline) {
  $('headline').textContent = headline;
}

// "Pixel values own bundle at 8 h and the other bundle at 10 h". Numbers come from the kit.
export function formatEf1Direction(name, direction) {
  return `${name} values own bundle at ${formatHours(direction.ownCost)} and the other bundle at ${formatHours(direction.otherCost)}`;
}

function renderBadge(pair, index) {
  const nameA = ui.crew.agents[pair.a];
  const nameB = ui.crew.agents[pair.b];
  const detailId = `ef1-detail-${index}`;
  const item = el('li', 'ef1-item');

  const button = el('button', 'ef1-badge');
  button.type = 'button';
  button.dataset.ef1 = pair.ef1 ? 'pass' : 'fail';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', detailId);
  const state = el('span', 'ef1-state');
  state.append(el('span', '', pair.ef1 ? 'EF1 \u2713' : 'EF1 \u2717'));
  state.append(el('span', 'visually-hidden', pair.ef1 ? ' passes' : ' fails'));
  button.append(el('span', 'ef1-pair', `${nameA} and ${nameB}`), state);

  const detail = el('div', 'ef1-detail');
  detail.id = detailId;
  detail.append(
    el('p', '', formatEf1Direction(nameA, pair.aToB)),
    el('p', '', formatEf1Direction(nameB, pair.bToA)),
  );
  item.append(button, detail);
  return item;
}

export function showBadges(pairs, { fade }) {
  const list = $('ef1-badges');
  list.replaceChildren(...pairs.map(renderBadge));
  list.hidden = false;
  // Visible by default; the fade is an enhancement and never gates visibility.
  if (fade) list.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-out' });
}

export function hideBadges() {
  const list = $('ef1-badges');
  list.getAnimations?.().forEach((animation) => animation.cancel());
  list.hidden = true;
  list.replaceChildren();
}

// Enables or disables Deal and shows the reason text beside it. `reason` is a fixed string.
export function setDealEnabled(valid, reason = '') {
  const deal = $('deal-btn');
  deal.disabled = !valid;
  const note = ensure(
    'deal-reason',
    () => el('p', 'deal-reason'),
    (node) => deal.after(node),
  );
  note.textContent = valid ? '' : reason;
  note.hidden = valid || !reason;
  if (!valid && reason) deal.setAttribute('aria-describedby', 'deal-reason');
  else deal.removeAttribute('aria-describedby');
}

// Writes the two Cost_Row lines from format.js directly under the Headline.
export function renderCostRow(cost, compare) {
  const lines = costRowLines(cost, compare);
  const row = ensure(
    'cost-row',
    () => el('p', 'cost-row'),
    (node) => $('headline-block')?.append(node),
  );
  row.replaceChildren(el('span', 'cost-line', lines.total), el('span', 'cost-line', lines.slowest));
  row.hidden = false;
}

export function clearCostRow() {
  const row = $('cost-row');
  if (!row) return;
  row.replaceChildren();
  row.hidden = true;
}
