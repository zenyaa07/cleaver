// Agents rendering. Reads state, writes the page. No listeners and no focus handling here.
import { kit, hoursFor, PICK_MS } from './state.js';

export const $ = (id) => document.getElementById(id);

// Replaces the columns (and the result headline) with the alert message and logs the error.
export function showKitError(error) {
  console.error('Kit call failed', error);
  const message = $('error-message');
  if (message) message.hidden = false;
  const columns = $('columns');
  if (columns) columns.hidden = true;
  const headline = $('headline-block');
  if (headline) headline.hidden = true;
}

// ---------- Small helpers ----------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Same hour format as the bars and tickets.
export function formatHours(hours) {
  return `${hours} h`;
}

export function prefersReducedMotion() {
  return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

// ---------- Columns ----------

function renderTicket(task, agentIndex, pickNumber) {
  const li = el('li', 'ticket');
  if (pickNumber !== undefined) {
    const badge = el('span', 'pick-badge', String(pickNumber));
    badge.setAttribute('aria-label', `Pick ${pickNumber}`);
    li.append(badge);
  }
  li.append(el('span', 'ticket-name', task), el('span', 'ticket-hours', `${hoursFor(agentIndex, task)} h`));
  return li;
}

function renderMeter(agentIndex, hours, scaleMax) {
  const name = kit.AGENTS[agentIndex].name;
  const meter = el('div', 'meter');
  meter.setAttribute('role', 'meter');
  meter.setAttribute('aria-label', `${name} workload, ${hours} hours`);
  meter.setAttribute('aria-valuenow', String(hours));
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', String(scaleMax));
  const fill = el('span', 'meter-fill');
  fill.style.setProperty('--load', String(scaleMax > 0 ? (hours / scaleMax) * 100 : 0));
  meter.append(fill);
  return meter;
}

// One agent row. `bundle` is a list of task names, `hours` the kit total for this agent.
// `slowest` controls the "Slowest" label (text, not color alone).
function renderAgentRow({ agentIndex, bundle, pickNumbers, hours, scaleMax, slowest }) {
  const agent = kit.AGENTS[agentIndex];
  const row = el('li', 'agent-row');
  row.dataset.agent = String(agentIndex);

  const ghost = el('div', 'ghost');
  ghost.innerHTML = kit.ghostSvg(agentIndex);

  const body = el('div', 'agent-body');
  const tickets = el('ul', 'ticket-list');
  tickets.setAttribute('aria-label', `${agent.name} tasks`);
  bundle.forEach((task, i) => tickets.append(renderTicket(task, agentIndex, pickNumbers?.[i])));

  const load = el('div', 'load');
  const hoursLabel = el('span', 'load-hours', `${hours} h`);
  const mark = el('span', 'slowest-mark', 'Slowest');
  mark.hidden = !slowest;
  load.append(renderMeter(agentIndex, hours, scaleMax), hoursLabel, mark);

  body.append(el('span', 'agent-name', agent.name), el('span', 'agent-specialty', agent.specialty), tickets, load);
  row.append(ghost, body);
  return row;
}

// Left column: complete from naiveSplit. No EF1 badges here (R12.8).
export function renderNaive(state) {
  const list = $('naive-agents');
  list.replaceChildren();
  const slowestHours = Math.max(...state.naive.totals);
  state.naive.bundles.forEach((bundle, agentIndex) => {
    const hours = state.naive.totals[agentIndex];
    list.append(
      renderAgentRow({ agentIndex, bundle, hours, scaleMax: state.scaleMax, slowest: hours === slowestHours }),
    );
  });
}

// Right column: a pure render of the first `picksShown` (0 to 9) kit picks. Depends only on
// state and picksShown, so it is idempotent. Bars read `totals` from the kit picks; nothing is summed.
export function renderRight(picksShown, state) {
  const shown = state.picks.slice(0, picksShown);
  const totals = picksShown > 0 ? state.picks[picksShown - 1].totals : kit.AGENTS.map(() => 0);
  const final = picksShown === state.picks.length;
  const slowestHours = Math.max(...state.fair.totals);

  const picked = new Set(shown.map((pick) => pick.item));
  const pool = $('pool-tickets');
  pool.replaceChildren();
  for (const task of kit.TASKS) {
    if (picked.has(task)) continue;
    const li = el('li', 'ticket');
    li.append(el('span', 'ticket-name', task));
    pool.append(li);
  }

  const list = $('fair-agents');
  list.replaceChildren();
  kit.AGENTS.forEach((_, agentIndex) => {
    const mine = shown.map((pick, i) => ({ pick, number: i + 1 })).filter(({ pick }) => pick.agent === agentIndex);
    list.append(
      renderAgentRow({
        agentIndex,
        bundle: mine.map(({ pick }) => pick.item),
        pickNumbers: mine.map(({ number }) => number),
        hours: totals[agentIndex],
        scaleMax: state.scaleMax,
        slowest: final && state.fair.totals[agentIndex] === slowestHours,
      }),
    );
  });
}

export function renderHoursTable() {
  const head = $('hours-head');
  head.replaceChildren();
  const taskHead = el('th', '', 'Task');
  taskHead.scope = 'col';
  head.append(taskHead);
  for (const agent of kit.AGENTS) {
    const th = el('th', '', agent.name);
    th.scope = 'col';
    head.append(th);
  }
  const body = $('hours-body');
  body.replaceChildren();
  kit.TASKS.forEach((task, t) => {
    const tr = el('tr');
    const th = el('th', '', task);
    th.scope = 'row';
    tr.append(th);
    const rowMin = Math.min(...kit.COSTS_PER_AGENT.map((hours) => hours[t]));
    kit.COSTS_PER_AGENT.forEach((hours) => {
      const td = el('td', hours[t] === rowMin ? 'is-min' : '', `${hours[t]} h`);
      tr.append(td);
    });
    body.append(tr);
  });
}

// ---------- Headline and badges ----------

// Pure: turns a compareSlowest result into headline and support text (R11.1, R11.2, R11.5).
export function formatHeadline(compare) {
  const support = `Naive: ${formatHours(compare.baselineFinish)}. Fair: ${formatHours(compare.fairFinish)}.`;
  const headline =
    compare.percentSooner > 0
      ? `Slowest agent finishes ${Math.round(compare.percentSooner)}% sooner`
      : 'Fair split finishes at the same time or later';
  return { headline, support };
}

export function showHeadline(headline, support) {
  $('headline').textContent = headline;
  $('headline-support').textContent = support;
}

// "Pixel values own bundle at 8 h and the other bundle at 10 h". Numbers come from the kit.
export function formatEf1Direction(name, direction) {
  return `${name} values own bundle at ${formatHours(direction.ownCost)} and the other bundle at ${formatHours(direction.otherCost)}`;
}

// The expand/collapse click is handled by one delegated listener in events.js.
function renderBadge(pair, index) {
  const nameA = kit.AGENTS[pair.a].name;
  const nameB = kit.AGENTS[pair.b].name;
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

// ---------- Controls, counter, announcements text ----------

export function setControls({ deal, skip, replay }) {
  $('deal-btn').disabled = !deal;
  $('skip-btn').hidden = !skip;
  $('replay-btn').disabled = !replay;
}

export function setCounter(text) {
  $('pick-counter').textContent = text;
}

export function setLiveText(text) {
  $('live-region').textContent = text;
}

// ---------- Pick motion ----------

function loadsByAgent() {
  const loads = new Map();
  document.querySelectorAll('#fair-agents .agent-row').forEach((row) => {
    loads.set(row.dataset.agent, row.querySelector('.meter-fill')?.style.getPropertyValue('--load') ?? '0');
  });
  return loads;
}

function direction(delta) {
  return Math.abs(delta) < 8 ? 0 : Math.sign(delta);
}

export function cancelPickAnimations() {
  document.querySelectorAll('#fair-agents .ghost, #fair-agents .ticket').forEach((node) => {
    node.getAnimations?.().forEach((animation) => animation.cancel());
  });
}

export function clearPicking() {
  document.querySelectorAll('#fair-agents .agent-row.is-picking').forEach((r) => r.classList.remove('is-picking'));
}

// Show pick number `k` (1-based): move the ticket, hop the picker, look at the ticket,
// grow the bars. Bar values come from the pick's own `totals` via renderRight.
export function playPickMotion(k, state) {
  const pick = state.picks[k - 1];
  const pickedEl = [...$('pool-tickets').children].find((li) => li.querySelector('.ticket-name')?.textContent === pick.item);
  const fromRect = pickedEl?.getBoundingClientRect();
  const ghostRect = document
    .querySelector(`#fair-agents .agent-row[data-agent="${pick.agent}"] .ghost`)
    ?.getBoundingClientRect();
  const oldLoads = loadsByAgent();

  renderRight(k, state);

  const row = document.querySelector(`#fair-agents .agent-row[data-agent="${pick.agent}"]`);
  if (row) {
    row.classList.add('is-picking');
    if (fromRect && ghostRect) {
      const dx = fromRect.left + fromRect.width / 2 - (ghostRect.left + ghostRect.width / 2);
      const dy = fromRect.top + fromRect.height / 2 - (ghostRect.top + ghostRect.height / 2);
      row.style.setProperty('--eye-x', String(direction(dx)));
      row.style.setProperty('--eye-y', String(direction(dy)));
    }
    // FLIP for the ticket: transform and opacity only.
    const arrived = [...row.querySelectorAll('.ticket')].find(
      (li) => li.querySelector('.ticket-name')?.textContent === pick.item,
    );
    if (arrived && fromRect && arrived.animate) {
      const to = arrived.getBoundingClientRect();
      arrived.animate(
        [
          { transform: `translate(${fromRect.left - to.left}px, ${fromRect.top - to.top}px)`, opacity: 0.7 },
          { transform: 'translate(0, 0)', opacity: 1 },
        ],
        { duration: PICK_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      );
    }
  }

  // Bars: start each fill at its previous width, then set the new one so the width transition runs.
  const fills = [...document.querySelectorAll('#fair-agents .agent-row')].map((r) => ({
    fill: r.querySelector('.meter-fill'),
    next: r.querySelector('.meter-fill')?.style.getPropertyValue('--load'),
    prev: oldLoads.get(r.dataset.agent) ?? '0',
  }));
  fills.forEach(({ fill, prev }) => fill?.style.setProperty('--load', prev));
  void document.body?.offsetWidth; // flush styles so the transition starts from `prev`
  fills.forEach(({ fill, next }) => fill?.style.setProperty('--load', next));
}
