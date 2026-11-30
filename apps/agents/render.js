// Agents column rendering: naive and fair columns, controls, counters and pick motion.
// Reads state, writes the page. No listeners. Table, focus and result rendering live in render-*.js.
import { kit, ui, hoursFor, PICK_MS } from './state.js';
import { $, el } from './render-util.js';

// Import form and share link controls live in render-share.js; re-exported here so callers have one render entry.
export {
  renderImportAndShare,
  renderImportForm,
  setImportLoading,
  setImportMessage,
  renderCopyLinkControls,
  setCopyLinkEnabled,
  showLinkField,
  hideLinkField,
} from './render-share.js';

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
  const name = ui.crew.agents[agentIndex];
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
  // The Sample specialty only shows while the agent still has its Sample name.
  const name = ui.crew.agents[agentIndex];
  const specialty = kit.AGENTS?.[agentIndex]?.name === name ? kit.AGENTS[agentIndex].specialty : '';
  const agent = { name, specialty };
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
  const slowestHours = state.compare.baselineFinish; // from the kit (compareSlowest)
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
  const totals = picksShown > 0 ? state.picks[picksShown - 1].totals : ui.crew.agents.map(() => 0);
  const final = picksShown === state.picks.length;
  const slowestHours = state.compare.fairFinish; // from the kit (compareSlowest)

  const picked = new Set(shown.map((pick) => pick.item));
  const pool = $('pool-tickets');
  pool.replaceChildren();
  for (const task of ui.crew.tasks) {
    if (picked.has(task)) continue;
    const li = el('li', 'ticket');
    li.append(el('span', 'ticket-name', task));
    pool.append(li);
  }

  const list = $('fair-agents');
  list.replaceChildren();
  ui.crew.agents.forEach((_, agentIndex) => {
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

// Empties both columns and the pool. Used when the crew changes, before any new state exists.
export function clearColumns() {
  for (const id of ['naive-agents', 'fair-agents', 'pool-tickets']) $(id)?.replaceChildren();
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
