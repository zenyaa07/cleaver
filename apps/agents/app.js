// Agents app. All splits, totals and EF1 results come from /kit; this file only renders them.

const $ = (id) => document.getElementById(id);

// ---------- Kit import and error fallback (R15.1) ----------

// Dynamic imports, so a failed kit import is caught here instead of stopping the module silently.
let naiveSplit, roundRobin, roundRobinPicks, evaluateEF1, compareSlowest;
let TASKS, AGENTS, COSTS_PER_AGENT;
let ghostSvg;
let importFailed = false;

// Replaces the columns (and the result headline) with the alert message and logs the error.
function showKitError(error) {
  console.error('Kit call failed', error);
  const message = $('error-message');
  if (message) message.hidden = false;
  const columns = $('columns');
  if (columns) columns.hidden = true;
  const headline = $('headline-block');
  if (headline) headline.hidden = true;
}

try {
  ({ naiveSplit, roundRobin, roundRobinPicks, evaluateEF1, compareSlowest } = await import('../../kit/fair.js'));
  ({ TASKS, AGENTS, COSTS_PER_AGENT } = await import('./data.js'));
  ({ ghostSvg } = await import('./ghosts.js'));
} catch (error) {
  importFailed = true;
  showKitError(error);
}

function callKit(fn) {
  try {
    return fn();
  } catch (error) {
    showKitError(error);
    return null;
  }
}

// ---------- Small DOM helpers ----------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function hoursFor(agentIndex, task) {
  return COSTS_PER_AGENT[agentIndex][TASKS.indexOf(task)];
}

// ---------- Rendering ----------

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
  const name = AGENTS[agentIndex].name;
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
  const agent = AGENTS[agentIndex];
  const row = el('li', 'agent-row');
  row.dataset.agent = String(agentIndex);

  const ghost = el('div', 'ghost');
  ghost.innerHTML = ghostSvg(agentIndex);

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
export function renderRight(picksShown, state = currentState) {
  const shown = state.picks.slice(0, picksShown);
  const totals = picksShown > 0 ? state.picks[picksShown - 1].totals : AGENTS.map(() => 0);
  const final = picksShown === state.picks.length;
  const slowestHours = Math.max(...state.fair.totals);

  const picked = new Set(shown.map((pick) => pick.item));
  const pool = $('pool-tickets');
  pool.replaceChildren();
  for (const task of TASKS) {
    if (picked.has(task)) continue;
    const li = el('li', 'ticket');
    li.append(el('span', 'ticket-name', task));
    pool.append(li);
  }

  const list = $('fair-agents');
  list.replaceChildren();
  AGENTS.forEach((_, agentIndex) => {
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
  for (const agent of AGENTS) {
    const th = el('th', '', agent.name);
    th.scope = 'col';
    head.append(th);
  }
  const body = $('hours-body');
  body.replaceChildren();
  TASKS.forEach((task, t) => {
    const tr = el('tr');
    const th = el('th', '', task);
    th.scope = 'row';
    tr.append(th);
    const rowMin = Math.min(...COSTS_PER_AGENT.map((hours) => hours[t]));
    COSTS_PER_AGENT.forEach((hours) => {
      const td = el('td', hours[t] === rowMin ? 'is-min' : '', `${hours[t]} h`);
      tr.append(td);
    });
    body.append(tr);
  });
}

// ---------- State ----------

// Everything the renderers read comes from kit calls. Returns null if the kit fails.
function buildState() {
  return callKit(() => {
    const naiveBundles = naiveSplit(TASKS, AGENTS.length);
    const fairBundles = roundRobin(TASKS, COSTS_PER_AGENT);
    const picks = roundRobinPicks(TASKS, COSTS_PER_AGENT);
    const naive = evaluateEF1(TASKS, COSTS_PER_AGENT, naiveBundles);
    const fair = evaluateEF1(TASKS, COSTS_PER_AGENT, fairBundles);
    const compare = compareSlowest(TASKS, COSTS_PER_AGENT, naiveBundles, fairBundles);
    return {
      compare,
      naive: { bundles: naiveBundles, totals: naive.totals },
      picks,
      fair: { bundles: fairBundles, totals: fair.totals, ef1: fair },
      // Shared scale: the largest load across both splits (a max over kit totals, no sums).
      scaleMax: Math.max(...naive.totals, ...fair.totals),
    };
  });
}

let currentState = null;

// ---------- Pick animation (task 17) ----------

const PICK_MS = 900; // one pick, start to settle (matches --duration-pick)
const GAP_MS = 300; // pause between picks

// ---------- Headline and announcements (task 18) ----------

const NOT_FINISHED_HEADLINE = 'Deal the picks to see the result';

// Same hour format as the bars and tickets.
function formatHours(hours) {
  return `${hours} h`;
}

// Pure: turns a compareSlowest result into headline and support text (R11.1, R11.2, R11.5).
export function formatHeadline(compare) {
  const support = `Naive: ${formatHours(compare.baselineFinish)}. Fair: ${formatHours(compare.fairFinish)}.`;
  const headline =
    compare.percentSooner > 0
      ? `Slowest agent finishes ${Math.round(compare.percentSooner)}% sooner`
      : 'Fair split finishes at the same time or later';
  return { headline, support };
}

function showHeadline(headline, support) {
  $('headline').textContent = headline;
  $('headline-support').textContent = support;
}

let announceToken = 0;

// Clear, then set on a later tick, so a repeated identical message is still read.
function announce(text) {
  const region = $('live-region');
  announceToken += 1;
  const token = announceToken;
  region.textContent = '';
  setTimeout(() => {
    if (token === announceToken) region.textContent = text;
  }, 50);
}

function clearAnnouncement() {
  announceToken += 1;
  $('live-region').textContent = '';
}

let lastPickText = '';

function onPickSettled(pick) {
  const hours = hoursFor(pick.agent, pick.item);
  lastPickText = `${AGENTS[pick.agent].name} picked ${pick.item}, ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  announce(lastPickText);
}

function onFinished({ skipped }) {
  const { headline, support } = formatHeadline(currentState.compare);
  showHeadline(headline, support);
  // The last pick and the result settle together; one message keeps the last pick from being cut off.
  const lead = !skipped && lastPickText ? `${lastPickText}. ` : '';
  lastPickText = '';
  announce(`${lead}${headline}. ${support}`);
  // Badges appear after the headline. Only a full, motion-enabled run fades them in.
  showBadges(currentState.fair.ef1.pairs, { fade: !skipped && !prefersReducedMotion() });
}

// ---------- EF1 badges (task 19) ----------

// "Pixel values own bundle at 8 h and the other bundle at 10 h". Numbers come from the kit.
export function formatEf1Direction(name, direction) {
  return `${name} values own bundle at ${formatHours(direction.ownCost)} and the other bundle at ${formatHours(direction.otherCost)}`;
}

function renderBadge(pair, index) {
  const nameA = AGENTS[pair.a].name;
  const nameB = AGENTS[pair.b].name;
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
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!open));
  });

  const detail = el('div', 'ef1-detail');
  detail.id = detailId;
  detail.append(
    el('p', '', formatEf1Direction(nameA, pair.aToB)),
    el('p', '', formatEf1Direction(nameB, pair.bToA)),
  );
  item.append(button, detail);
  return item;
}

function showBadges(pairs, { fade }) {
  const list = $('ef1-badges');
  list.replaceChildren(...pairs.map(renderBadge));
  list.hidden = false;
  // Visible by default; the fade is an enhancement and never gates visibility.
  if (fade) list.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-out' });
}

function hideBadges() {
  const list = $('ef1-badges');
  list.getAnimations?.().forEach((animation) => animation.cancel());
  list.hidden = true;
  list.replaceChildren();
}

function onReset() {
  hideBadges();
  showHeadline(NOT_FINISHED_HEADLINE, '');
  lastPickText = '';
  clearAnnouncement();
}

const player = { run: 0, timers: [], phase: 'idle' }; // phase: idle | playing | done

function prefersReducedMotion() {
  return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function schedule(run, ms, fn) {
  const id = setTimeout(() => {
    if (run !== player.run) return; // stale timer from a cancelled run
    fn();
  }, ms);
  player.timers.push(id);
}

function cancelRun() {
  player.run += 1;
  player.timers.forEach((id) => clearTimeout(id));
  player.timers = [];
  document.querySelectorAll('#fair-agents .ghost, #fair-agents .ticket').forEach((node) => {
    node.getAnimations?.().forEach((animation) => animation.cancel());
  });
}

function setControls({ deal, skip, replay }) {
  $('deal-btn').disabled = !deal;
  $('skip-btn').hidden = !skip;
  $('replay-btn').disabled = !replay;
}

// A control that was just disabled or hidden drops focus to <body>. Hand focus to the next
// usable control, but only when focus was on one of the three buttons (or lost).
function moveFocusTo(id) {
  const active = document.activeElement;
  const lost = !active || active === document.body || ['deal-btn', 'skip-btn', 'replay-btn'].includes(active.id);
  if (lost) $(id).focus();
}

function setCounter(text) {
  $('pick-counter').textContent = text;
}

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

// Show pick number `k` (1-based): move the ticket, hop the picker, look at the ticket,
// grow the bars. Bar values come from the pick's own `totals` via renderRight.
function playPick(k) {
  const pick = currentState.picks[k - 1];
  const pickedEl = [...$('pool-tickets').children].find((li) => li.querySelector('.ticket-name')?.textContent === pick.item);
  const fromRect = pickedEl?.getBoundingClientRect();
  const ghostRect = document
    .querySelector(`#fair-agents .agent-row[data-agent="${pick.agent}"] .ghost`)
    ?.getBoundingClientRect();
  const oldLoads = loadsByAgent();

  renderRight(k);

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

  setCounter(`Pick ${k} of ${currentState.picks.length} · ${AGENTS[pick.agent].name}`);
}

function finish({ skipped }) {
  player.phase = 'done';
  setCounter('');
  setControls({ deal: false, skip: false, replay: true });
  moveFocusTo('replay-btn');
  onFinished({ skipped });
}

function deal() {
  if (!currentState || player.phase === 'playing') return;
  cancelRun();
  const total = currentState.picks.length;
  if (prefersReducedMotion()) {
    renderRight(total);
    finish({ skipped: false });
    return;
  }
  const run = player.run;
  player.phase = 'playing';
  setControls({ deal: false, skip: true, replay: false });
  moveFocusTo('skip-btn');
  renderRight(0);
  for (let k = 1; k <= total; k += 1) {
    const start = (k - 1) * (PICK_MS + GAP_MS);
    schedule(run, start, () => playPick(k));
    schedule(run, start + PICK_MS, () => {
      document.querySelectorAll('#fair-agents .agent-row.is-picking').forEach((r) => r.classList.remove('is-picking'));
      onPickSettled(currentState.picks[k - 1]);
      if (k === total) finish({ skipped: false });
    });
  }
}

function skip() {
  if (player.phase !== 'playing') return;
  cancelRun();
  renderRight(currentState.picks.length);
  finish({ skipped: true });
}

function replay() {
  if (!currentState || player.phase !== 'done') return;
  cancelRun();
  onReset();
  if (prefersReducedMotion()) {
    renderRight(currentState.picks.length);
    finish({ skipped: false });
    return;
  }
  player.phase = 'idle';
  setCounter('');
  renderRight(0);
  setControls({ deal: true, skip: false, replay: false });
  moveFocusTo('deal-btn');
}

function init() {
  if (importFailed) return; // the fallback message is already showing
  renderHoursTable();
  const state = buildState();
  if (!state) return; // callKit already showed the fallback
  currentState = state;
  renderNaive(state);
  renderRight(0);
  showHeadline(NOT_FINISHED_HEADLINE, '');
  $('deal-btn').addEventListener('click', deal);
  $('skip-btn').addEventListener('click', skip);
  $('replay-btn').addEventListener('click', replay);
}

init();
