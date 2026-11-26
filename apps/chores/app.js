// Cleaver chores app: state, chore data and step switching.
// Fairness logic lives in /kit/fair.js. This file never computes splits.

import { describeCut, chooseFor, evaluateAllocation } from '../../kit/fair.js';
import { playCutSequence, resetCutSequence, sleep } from './motion.js';
import { computeCoachText, getCoachText, coachFigure } from './coach.js';

export const CHORES = [
  { name: 'Dishes', note: 'Sink, drying rack, and kitchen counters.' },
  { name: 'Trash', note: 'Tie bags, sort recycling, and haul to curb.' },
  { name: 'Bathroom', note: 'Mirror, vanity, shower tile, and toilet.' },
  { name: 'Vacuum', note: 'Living room rugs, hallway, and entry mat.' },
  { name: 'Laundry', note: 'Shared towels, bath mats, and dish cloths.' },
  { name: 'Cooking', note: 'Weeknight shared dinners and prep.' },
  { name: 'Groceries', note: 'Weekly staples list and market run.' },
  { name: 'Mopping', note: 'Kitchen, bath, and hardwood floors.' },
];
export const items = CHORES.map((c) => c.name);

function initialState() {
  return {
    step: 1,                              // 1..4
    rater: 'A',                           // who is rating in step 1
    ratingsA: Array(CHORES.length).fill(null),
    ratingsB: Array(CHORES.length).fill(null),
    placement: Array(CHORES.length).fill(null), // null | 1 | 2
    selected: null,                       // ticket index selected by tap
    chosenPlate: null,                    // 1 | 2 after B's tap
    cut: null,                            // describeCut result for all 8 tickets
    allocation: null,                     // { A, B } from chooseFor
    busy: false,                          // true during the CUT moment
  };
}

// In memory only. Reload returns to Step 1 with no ratings.
export const state = initialState();

const STEP_SECTION_IDS = { 1: 'step-rate', 2: 'step-cut', 3: 'step-choose', 4: 'step-result' };
const STEP_SLOT_KEYS = { 1: 'rate', 2: 'cut', 3: 'choose', 4: 'result' };

const MASCOT_LABEL_READY = 'Cleaver knife mascot ready to slice';

const $ = (id) => document.getElementById(id);

export function stepLabel(step = state.step, rater = state.rater) {
  switch (step) {
    case 1: return `Step 1 of 4 \u00B7 Roommate ${rater} rates`;
    case 2: return 'Step 2 of 4 \u00B7 Roommate A cuts';
    case 3: return 'Step 3 of 4 \u00B7 Roommate B chooses';
    default: return 'Step 4 of 4 \u00B7 Result';
  }
}

export function renderStepLabel() {
  $('step-pill').textContent = stepLabel();
}

// One mascot instance, moved into the active step's slot.
export function setMascotLabel(text) {
  $('mascot').setAttribute('aria-label', text);
}

function moveMascotToStep(step) {
  const slot = document.querySelector(`[data-mascot-slot="${STEP_SLOT_KEYS[step]}"]`);
  const mascot = $('mascot');
  if (slot && mascot.parentElement !== slot) slot.appendChild(mascot);
}

/**
 * Show one step, hide the others, update the label, move the mascot.
 * Focus moves to the new step's h1 unless `moveFocus` is false (first load).
 */
export function showStep(step, { moveFocus = true } = {}) {
  state.step = step;
  for (const [n, id] of Object.entries(STEP_SECTION_IDS)) {
    $(id).hidden = Number(n) !== step;
  }
  $('step-error').hidden = true;
  renderStepLabel();
  if (step === 1) renderRate();
  if (step === 2) startCut();
  moveMascotToStep(step);
  delete $('mascot').dataset.point;
  $('mascot').dataset.mood = 'ready';
  setMascotLabel(MASCOT_LABEL_READY);
  try {
    if (step === 3) renderChoose();
    if (step === 4) renderResult();
  } catch (err) {
    showKitError(err);
    return;
  }
  if (moveFocus) $(STEP_SECTION_IDS[step]).querySelector('h1').focus();
}

// Clear all ratings and placements and return to Step 1 for Roommate A.
export function resetState() {
  Object.assign(state, initialState());
  showStep(1);
}

// ---------- Step 1: Rate ----------
const SCORES = [1, 2, 3, 4, 5];

const currentRatings = () => (state.rater === 'A' ? state.ratingsA : state.ratingsB);

function ratedCount() {
  return currentRatings().filter((r) => r !== null).length;
}

function readoutText(rating) {
  return rating === null ? 'Unrated' : `${rating} / 5`;
}

function renderRateCopy() {
  const who = state.rater;
  $('title-rate').textContent = `Roommate ${who}, rate each chore`;
  $('rate-guidance').textContent = who === 'A'
    ? "Score how much you dislike each chore, from 1 (don't mind) to 5 (dread it). Roommate B rates next, without seeing your scores."
    : "Score how much you dislike each chore, from 1 (don't mind) to 5 (dread it). Roommate A's scores are hidden.";
  $('rate-next').textContent = who === 'A' ? 'Next: Roommate B' : 'Next: Cut';
}

function renderRateSummary() {
  const n = ratedCount();
  $('rate-summary').textContent = `${n} of ${CHORES.length} tickets rated \u00B7 1 = Don't mind, 5 = Dread it`;
  $('rate-next').disabled = n < CHORES.length;
}

// Rebuild the grid for the current rater: every ticket Unrated, stagger replays.
function renderRate() {
  const grid = $('rate-grid');
  grid.replaceChildren();
  CHORES.forEach((chore, i) => {
    const li = document.createElement('li');
    li.className = 'ticket';
    li.style.setProperty('--i', i);
    li.dataset.index = i;

    const head = document.createElement('div');
    head.className = 'ticket-head';
    const idx = document.createElement('span');
    idx.className = 'ticket-index';
    idx.textContent = `#${String(i + 1).padStart(2, '0')}`;
    const readout = document.createElement('span');
    readout.className = 'ticket-readout';
    readout.textContent = 'Unrated';
    head.append(idx, readout);

    const name = document.createElement('h3');
    name.className = 'ticket-name';
    name.textContent = chore.name;
    const note = document.createElement('p');
    note.className = 'ticket-note';
    note.textContent = chore.note;

    const group = document.createElement('div');
    group.className = 'score-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', `${chore.name} dislike rating`);
    for (const score of SCORES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'score';
      b.dataset.score = score;
      b.setAttribute('aria-pressed', 'false');
      b.textContent = String(score);
      group.append(b);
    }

    li.append(head, name, note, group);
    grid.append(li);
  });
  renderRateCopy();
  renderRateSummary();
}

function setRating(i, score, button) {
  currentRatings()[i] = score;
  const ticket = $('rate-grid').children[i];
  for (const b of ticket.querySelectorAll('.score')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.score) === score));
  }
  const readout = ticket.querySelector('.ticket-readout');
  readout.textContent = readoutText(score);
  readout.classList.add('is-rated');
  // Press motion: CSS handles reduced motion; restart the keyframe on each click.
  button.classList.remove('is-pressed');
  void button.offsetWidth;
  button.classList.add('is-pressed');
  renderRateSummary();
}

$('rate-grid').addEventListener('click', (e) => {
  const button = e.target.closest('.score');
  if (!button || state.step !== 1) return;
  const i = Number(button.closest('.ticket').dataset.index);
  setRating(i, Number(button.dataset.score), button);
});

$('rate-grid').addEventListener('animationend', (e) => {
  if (e.target.classList.contains('score')) e.target.classList.remove('is-pressed');
});

$('rate-next').addEventListener('click', () => {
  if (state.step !== 1 || ratedCount() < CHORES.length) return;
  if (state.rater === 'A') {
    // Handoff: B starts with a cleared grid and sees none of A's scores.
    state.rater = 'B';
    renderStepLabel();
    renderRate();
    $('title-rate').focus();
  } else {
    showStep(2);
  }
});

// ---------- Step 2: Cut (layout and placement) ----------
// Display arithmetic only: plate totals are plain sums of A's own ratings.
// No fairness decision is made here. The CUT moment and kit calls come in later tasks.
const DRAG_THRESHOLD = 5;
let drag = null;
let suppressClick = false;

function startCut() {
  state.placement.fill(null);
  state.selected = null;
  $('cut-status').textContent = '';
  state.busy = false;
  $('step-cut').classList.remove('is-locked');
  resetCutSequence(cutEls());
  // New cut: totals start at 0 with no count-up from the last session.
  for (const plate of [1, 2]) {
    stopCount($(`plate${plate}-total`));
    shownTotal[plate] = 0;
  }
  renderCut();
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ---------- Motion helpers (transform and opacity only) ----------
// Read at each animation start so a change in the OS setting applies without a reload.
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Duration and easing come from the CSS tokens.
function motionToken(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}
const tokenMs = (name, fallback) => parseFloat(motionToken(name, `${fallback}ms`)) || fallback;

// Count a plate total from its shown value to a new one. Reduced motion writes the end value at once.
const shownTotal = { 1: 0, 2: 0 };
const countFrames = new WeakMap();

function stopCount(el) {
  const id = countFrames.get(el);
  if (id !== undefined) cancelAnimationFrame(id);
  countFrames.delete(el);
}

function countTo(el, from, to, ms) {
  stopCount(el);
  if (from === to || ms <= 0 || prefersReducedMotion()) {
    el.textContent = `${to} pts`;
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = `${Math.round(from + (to - from) * eased)} pts`;
    if (t < 1) countFrames.set(el, requestAnimationFrame(step));
    else countFrames.delete(el);
  };
  countFrames.set(el, requestAnimationFrame(step));
}

// FLIP settle: the ticket was rebuilt at its new slot. Invert to where it was (still lifted), play to rest.
function settleTicket(i, first) {
  if (!first || prefersReducedMotion()) return;
  const el = $('step-cut').querySelector(`.cut-ticket[data-index="${i}"]`);
  if (!el || typeof el.animate !== 'function') return;
  const last = el.getBoundingClientRect();
  const dx = first.left - last.left;
  const dy = first.top - last.top;
  const lifted = first.lifted ? ' scale(1.04)' : '';
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && !lifted) return;
  el.classList.add('is-settling');
  const anim = el.animate(
    [{ transform: `translate(${dx}px, ${dy}px)${lifted}` }, { transform: 'none' }],
    { duration: tokenMs('--duration-base', 240), easing: motionToken('--ease-out', 'ease-out') },
  );
  const done = () => el.classList.remove('is-settling');
  anim.onfinish = done;
  anim.oncancel = done;
}

function plateSum(plate) {
  let sum = 0;
  state.placement.forEach((p, i) => { if (p === plate) sum += state.ratingsA[i]; });
  return sum;
}

function makeCutTicket(i) {
  const chore = CHORES[i];
  const p = state.placement[i];
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'cut-ticket';
  b.dataset.index = i;
  b.setAttribute('aria-pressed', String(state.selected === i));
  b.setAttribute(
    'aria-label',
    `${chore.name}, dislike ${state.ratingsA[i]} of 5, ${p === null ? 'in the tray' : `on Plate ${p}`}`,
  );
  const name = document.createElement('span');
  name.className = 'cut-ticket-name';
  name.textContent = chore.name;
  const note = document.createElement('span');
  note.className = 'cut-ticket-note';
  note.textContent = chore.note;
  const rating = document.createElement('span');
  rating.className = 'cut-ticket-rating';
  rating.textContent = `${state.ratingsA[i]} / 5`;
  b.append(name, note, rating);
  return b;
}

// ---------- Coach strip ----------
// Computed text shows first. getCoachText may swap in another text, never throws.
let coachShown = null;
let coachSeq = 0;

// Crossfade: write into the hidden layer, then swap the live class (opacity only).
function showCoachText(text) {
  if (text === coachShown) return;
  coachShown = text;
  const live = document.querySelector('#coach-text .is-live');
  const next = live.id === 'coach-layer-a' ? $('coach-layer-b') : $('coach-layer-a');
  next.textContent = text;
  next.classList.add('is-live');
  next.removeAttribute('aria-hidden');
  live.classList.remove('is-live');
  live.setAttribute('aria-hidden', 'true');
}

function updateCoach() {
  const idx = [];
  state.placement.forEach((p, i) => { if (p !== null) idx.push(i); });
  let ctx;
  try {
    // Only placed tickets go to the kit, so tray tickets stay out of the totals.
    const d = idx.length
      ? describeCut(
        idx.map((i) => items[i]),
        idx.map((i) => state.ratingsA[i]),
        idx.map((i) => state.ratingsB[i]),
        idx.map((i) => state.placement[i] === 1),
      )
      : { totalsB: [0, 0], bPlate: 1 };
    ctx = { items, ratingsB: state.ratingsB, totalsB: d.totalsB, bPlate: d.bPlate, placedCount: idx.length };
  } catch (err) {
    showKitError(err);
    return;
  }
  $('coach-figure').textContent = coachFigure(ctx.totalsB);
  showCoachText(computeCoachText(ctx));
  const seq = ++coachSeq;
  getCoachText(ctx).then((text) => {
    if (seq === coachSeq && text) showCoachText(text);
  }).catch(() => { });
}

// Rebuild tray and plates from state. Optionally put focus back on a ticket.
function renderCut(focusIndex = null) {
  const zones = { tray: $('tray'), 1: $('plate-1'), 2: $('plate-2') };
  for (const z of Object.values(zones)) z.replaceChildren();
  state.placement.forEach((p, i) => {
    (p === null ? zones.tray : zones[p]).append(makeCutTicket(i));
  });

  const left = state.placement.filter((p) => p === null).length;
  $('tray-count').textContent = `${plural(left, 'ticket', 'tickets')} left`;
  for (const plate of [1, 2]) {
    const n = state.placement.filter((p) => p === plate).length;
    $(`plate${plate}-count`).textContent = plural(n, 'ticket', 'tickets');
    const total = plateSum(plate);
    countTo($(`plate${plate}-total`), shownTotal[plate], total, tokenMs('--duration-base', 240));
    shownTotal[plate] = total;
  }

  // Target buttons are live only while a ticket is selected and the move changes something.
  const sel = state.selected;
  for (const btn of document.querySelectorAll('#step-cut .place-btn')) {
    const target = btn.dataset.drop === 'tray' ? null : Number(btn.dataset.drop);
    btn.disabled = sel === null || state.placement[sel] === target;
  }

  updateCoach();

  const cut = $('cut-btn');
  cut.disabled = left > 0 || state.busy;
  $('cut-hint').textContent = left > 0 ? 'Place all tickets first' : '';

  if (focusIndex !== null) {
    $('tray').closest('#step-cut').querySelector(`.cut-ticket[data-index="${focusIndex}"]`)?.focus();
  }
}

// `fromRect` is where the ticket visually is when released (the lifted drag ghost).
// Without it, the ticket's current slot is the start of the settle.
function placeTicket(i, target, refocus, fromRect = null) {
  const to = target === 'tray' ? null : Number(target);
  const first = fromRect
    ?? $('step-cut').querySelector(`.cut-ticket[data-index="${i}"]`)?.getBoundingClientRect();
  state.selected = null;
  if (state.placement[i] !== to) {
    state.placement[i] = to;
    $('cut-status').textContent = `${CHORES[i].name} moved to ${to === null ? 'the tray' : `Plate ${to}`}.`;
  }
  renderCut(refocus ? i : null);
  settleTicket(i, first);
}

// Tap, mouse click and keyboard (Enter or Space on a button): select, then activate a target.
$('step-cut').addEventListener('click', (e) => {
  if (state.step !== 2 || state.busy || suppressClick) return;
  const ticket = e.target.closest('.cut-ticket');
  if (ticket) {
    const i = Number(ticket.dataset.index);
    state.selected = state.selected === i ? null : i;
    renderCut(i);
    return;
  }
  const target = e.target.closest('[data-drop]');
  if (target && state.selected !== null) placeTicket(state.selected, target.dataset.drop, true);
});

$('step-cut').addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || state.busy) return;
  if (drag?.active) {
    endDrag(false);
  } else if (state.selected !== null) {
    const i = state.selected;
    state.selected = null;
    renderCut(i);
  }
});

// Pointer drag for mouse and pen. Touch uses tap-select.
$('step-cut').addEventListener('pointerdown', (e) => {
  if (state.step !== 2 || state.busy || e.pointerType === 'touch' || e.button !== 0) return;
  const ticket = e.target.closest('.cut-ticket');
  if (!ticket) return;
  const rect = ticket.getBoundingClientRect();
  drag = {
    index: Number(ticket.dataset.index),
    el: ticket,
    startX: e.clientX,
    startY: e.clientY,
    offX: e.clientX - rect.left,
    offY: e.clientY - rect.top,
    width: rect.width,
    active: false,
    ghost: null,
    over: null,
  };
  document.addEventListener('pointermove', onDragMove);
  document.addEventListener('pointerup', onDragUp);
  document.addEventListener('pointercancel', onDragCancel);
});

function dropTargetAt(x, y) {
  return document.elementFromPoint(x, y)?.closest('#step-cut [data-drop]') ?? null;
}

function onDragMove(e) {
  if (!drag) return;
  if (!drag.active) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_THRESHOLD) return;
    drag.active = true;
    const ghost = drag.el.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.removeAttribute('aria-label');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.tabIndex = -1;
    ghost.style.width = `${drag.width}px`;
    document.body.append(ghost);
    ghost.style.left = `${e.clientX - drag.offX}px`;
    ghost.style.top = `${e.clientY - drag.offY}px`;
    drag.ghost = ghost;
    drag.el.classList.add('is-drag-origin');
    // Lift: the class is added after first paint position so the scale and shadow transition in.
    void ghost.offsetWidth;
    ghost.classList.add('is-lifted');
  }
  e.preventDefault();
  drag.ghost.style.left = `${e.clientX - drag.offX}px`;
  drag.ghost.style.top = `${e.clientY - drag.offY}px`;
  const over = dropTargetAt(e.clientX, e.clientY);
  if (over !== drag.over) {
    drag.over?.classList.remove('is-over');
    over?.classList.add('is-over');
    drag.over = over;
  }
}

function onDragUp(e) {
  if (!drag) return;
  if (!drag.active) { endDrag(false); return; }
  const target = dropTargetAt(e.clientX, e.clientY);
  endDrag(true, target);
}

function onDragCancel() {
  endDrag(false);
}

// Release outside any drop area, Escape or cancel: the ticket stays where it came from.
function endDrag(commit, target = null) {
  if (!drag) return;
  const d = drag;
  drag = null;
  document.removeEventListener('pointermove', onDragMove);
  document.removeEventListener('pointerup', onDragUp);
  document.removeEventListener('pointercancel', onDragCancel);
  if (!d.active) return;
  // Unscaled box where the ticket was released: the start of the settle.
  const released = {
    left: parseFloat(d.ghost.style.left),
    top: parseFloat(d.ghost.style.top),
    lifted: true,
  };
  d.ghost.remove();
  d.over?.classList.remove('is-over');
  d.el.classList.remove('is-drag-origin');
  // A drag must not also count as a click that selects a ticket.
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);
  if (commit && target) placeTicket(d.index, target.dataset.drop, false, released);
}

// ---------- The CUT moment ----------
const cutEls = () => ({
  mascot: $('mascot'),
  plates: $('cut-plates'),
  page: document.querySelector('.page'),
  caption: $('cut-caption'),
});

// Kit call for the hand-over: B's totals per plate for Step 3. Errors are handled in the kit-error task.
function describeFullCut() {
  const splitByA = state.placement.map((p) => p === 1);
  return describeCut(items, state.ratingsA, state.ratingsB, splitByA);
}

async function runCut() {
  if (state.step !== 2 || state.busy || state.placement.includes(null)) return;
  state.busy = true;
  $('cut-btn').disabled = true;
  $('step-cut').classList.add('is-locked');
  if (drag) endDrag(false);
  try {
    state.cut = describeFullCut();
    const reduced = prefersReducedMotion();
    await playCutSequence(cutEls(), { reduced });
    resetCutSequence(cutEls());
    // Crossfade into Choose: the new step fades in over a token duration (opacity only).
    const next = $('step-choose');
    next.classList.add('is-entering');
    showStep(3);
    void next.offsetWidth;
    next.classList.remove('is-entering');
    $('step-cut').classList.remove('is-locked');
    state.busy = false;
  } catch (err) {
    resetCutSequence(cutEls());
    $('step-cut').classList.remove('is-locked');
    showKitError(err);
  }
}

$('cut-btn').addEventListener('click', runCut);

// ---------- Kit error fallback ----------
// One prepared message. Any kit call that throws ends up here.
function showKitError(err) {
  console.error('Cleaver kit error:', err);
  state.busy = false;
  coachSeq++;
  $('step-cut').classList.remove('is-locked');
  for (const id of Object.values(STEP_SECTION_IDS)) $(id).hidden = true;
  $('step-error').hidden = false;
  $('step-error').querySelector('h1').focus();
}

$('error-restart').addEventListener('click', resetState);

// ---------- Step 3: Choose ----------
const bRatingOn = (plate) => state.placement
  .map((p, i) => (p === plate ? i : -1))
  .filter((i) => i >= 0);

function renderChoose() {
  state.chosenPlate = null;
  state.allocation = null;
  for (const plate of [1, 2]) {
    const idx = bRatingOn(plate);
    // B's totals come from the kit (describeCut on all 8), not from a sum here.
    const total = state.cut.totalsB[plate - 1];
    $(`choose-plate${plate}-summary`).textContent =
      `${plural(idx.length, 'chore', 'chores')} \u00B7 Your dislike: ${total} pts`;
    const list = $(`choose-list-${plate}`);
    list.replaceChildren();
    for (const i of idx) {
      const li = document.createElement('li');
      li.className = 'plate-item';
      const name = document.createElement('span');
      name.className = 'plate-item-name';
      name.textContent = CHORES[i].name;
      const note = document.createElement('span');
      note.className = 'plate-item-note';
      note.textContent = CHORES[i].note;
      const rating = document.createElement('span');
      rating.className = 'plate-item-rating';
      rating.textContent = `${state.ratingsB[i]} / 5`;
      li.append(name, note, rating);
      list.append(li);
    }
    const plateEl = $(`choose-plate-${plate}`);
    plateEl.classList.remove('is-dimmed', 'is-chosen');
    const btn = $(`take-${plate}`);
    btn.disabled = false;
    btn.textContent = `Take Plate ${plate}`;
  }
}

async function takePlate(n) {
  if (state.step !== 3 || state.chosenPlate !== null) return;
  try {
    state.allocation = chooseFor(items, state.placement.map((p) => p === 1), n);
  } catch (err) {
    showKitError(err);
    return;
  }
  state.chosenPlate = n;
  const other = n === 1 ? 2 : 1;
  $(`choose-plate-${n}`).classList.add('is-chosen');
  $(`choose-plate-${other}`).classList.add('is-dimmed');
  $(`take-${n}`).textContent = `Plate ${n} taken`;
  for (const plate of [1, 2]) $(`take-${plate}`).disabled = true;
  $('mascot').dataset.point = String(n);
  setMascotLabel(`Cleaver knife mascot pointing at Plate ${n}`);
  $('cut-status').textContent = `Roommate B takes Plate ${n}.`;
  await sleep(900); // stays under reduced motion so the choice is seen
  if (state.step === 3 && state.chosenPlate === n) showStep(4);
}

$('take-1').addEventListener('click', () => takePlate(1));
$('take-2').addEventListener('click', () => takePlate(2));

// ---------- Step 4: Result ----------
function fillResultList(el, names) {
  el.replaceChildren();
  for (const name of names) {
    const chore = CHORES.find((c) => c.name === name);
    const li = document.createElement('li');
    li.className = 'result-item';
    const n = document.createElement('span');
    n.className = 'result-item-name';
    n.textContent = name;
    const note = document.createElement('span');
    note.className = 'result-item-note';
    note.textContent = chore ? chore.note : '';
    li.append(n, note);
    el.append(li);
  }
}

// Envy ghost: reflects the evaluateAllocation result only. Nothing is computed here.
function placeEnvyGhost(slotId, label, className) {
  const slot = $(slotId);
  slot.replaceChildren();
  const ghost = $('envy-ghost-template').content.firstElementChild.cloneNode(true);
  ghost.setAttribute('aria-label', label);
  ghost.classList.add(className);
  slot.append(ghost);
}
function renderEnvyGhost(ev) {
  for (const id of ['ghost-slot-free', 'ghost-slot-a', 'ghost-slot-b']) $(id).replaceChildren();
  if (ev.envyFree) {
    placeEnvyGhost('ghost-slot-free', 'Envy ghost: nobody would swap', 'envy-ghost--leave');
    return;
  }
  if (!ev.envyFreeA) placeEnvyGhost('ghost-slot-a', 'Envy ghost: A would swap', 'envy-ghost--peek');
  if (!ev.envyFreeB) placeEnvyGhost('ghost-slot-b', 'Envy ghost: B would swap', 'envy-ghost--peek');
}
function renderResult() {
  // Loads and envy come from the kit, judged on B's actual pick.
  const ev = evaluateAllocation(items, state.ratingsA, state.ratingsB, state.allocation);
  const { A, B } = state.allocation;
  const bPlate = state.chosenPlate;
  fillResultList($('result-a-list'), A);
  fillResultList($('result-b-list'), B);
  $('result-a-meta').textContent = `Plate ${3 - bPlate} \u00B7 ${plural(A.length, 'chore', 'chores')}`;
  $('result-b-meta').textContent = `Plate ${bPlate} \u00B7 ${plural(B.length, 'chore', 'chores')}`;
  $('result-a-load').textContent = `${ev.loadA} pts load`;
  $('result-b-load').textContent = `${ev.loadB} pts load`;

  renderEnvyGhost(ev);
  const mascot = $('mascot');
  mascot.classList.remove('mascot--hop');
  // The check and its "checked" text exist only when the split is envy-free.
  $('result-check')?.remove();
  if (ev.envyFree) {
    $('result-title-row').append($('check-template').content.cloneNode(true));
  }
  if (ev.envyFree) {
    $('result-headline').textContent = 'Nobody would swap';
    $('result-support').textContent = 'Each of you would keep your own chores instead of trading.';
    setMascotLabel('Cleaver knife mascot celebrating a fair split');
    mascot.dataset.mood = 'happy';
    if (!prefersReducedMotion()) {
      void mascot.getBoundingClientRect();
      mascot.classList.add('mascot--hop');
    }
  } else {
    const both = !ev.envyFreeA && !ev.envyFreeB;
    $('result-headline').textContent = both ? 'Both of you would swap' : 'One of you would swap';
    $('result-support').textContent = both
      ? "Each of you would rather have the other's chores. You can split again with a different cut."
      : `Roommate ${ev.envyFreeA ? 'B' : 'A'} would rather have the other's chores. You can split again with a different cut.`;
    mascot.dataset.mood = 'ready';
  }
}

$('mascot').addEventListener('animationend', (e) => {
  if (e.animationName === 'hop') $('mascot').classList.remove('mascot--hop');
});
$('split-again').addEventListener('click', resetState);

showStep(1, { moveFocus: false });
