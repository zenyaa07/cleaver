// Cleaver chores app: state, chore data and step switching.
// Fairness logic lives in /kit/fair.js. This file never computes splits.

import { plateTotals, pickOrder, nextCutter } from '../../kit/fair.js';
import { buildBites } from './bites.js';
import { cutterGhost } from './ghost.js';
import { playCutSequence, resetCutSequence } from './motion.js';
import { computeCoachText, computeHomeCoachText, computeStepCoachText, getCoachText } from './coach.js';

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

// Rebuild state.bites from CHORES and state.chopped, keeping unchanged chores' ratings and plates.
export function rebuildBites() {
  state.bites = buildBites(CHORES, state.chopped, state.bites);
}

function initialState() {
  return {
    // Cut, Pick, Own shape (design section 3).
    step: START_STEP,                     // 'home' | 'cut' | 'pick' | 'own'
    n: null,                              // roommates 2..4; null until chosen
    cutter: 0,                            // roommate index
    chopped: Array(CHORES.length).fill(false),
    bites: [],                            // { id, chore, name, rating, plate }
    selectedId: null,                     // tap-selected bite id
    order: [],                            // pickOrder result, set when the cut is confirmed
    turn: 0,                              // index into order
    owner: [],                            // owner[plate] = roommate index
    agreed: [],                           // one flag per roommate
    busy: false,                          // true during the cut animation
  };
}

const START_STEP = 'home';

// In memory only. Reload returns to the first step.
export const state = initialState();

// Step name -> section id.
const STEP_SECTION_IDS = {
  home: 'step-home',
  cut: 'step-cut',
  pick: 'step-pick',
  own: 'step-own',
};
const STEP_SLOT_KEYS = { home: 'home', cut: 'cut', pick: 'pick', own: 'own' };

const MASCOT_LABEL_READY = 'Cleaver knife mascot ready to slice';

const $ = (id) => document.getElementById(id);

// Step number for the pill.
const STEP_NUMBER = { home: 1, cut: 2, pick: 3, own: 4 };
const ROOMMATE_LETTERS = ['A', 'B', 'C', 'D'];

// "Step X of 4 · Roommate L is the cutter", L from the cutter index.
export function stepLabel(step = state.step, cutter = state.cutter) {
  const num = STEP_NUMBER[step] ?? 1;
  return `Step ${num} of 4 \u00B7 Roommate ${ROOMMATE_LETTERS[cutter] ?? 'A'} is the cutter`;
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
 * Show one step by name, hide the others, update the label, move the mascot.
 * Focus moves to the new step's h1 unless `moveFocus` is false (first load).
 */
export function showStep(step, { moveFocus = true } = {}) {
  if (!STEP_SECTION_IDS[step]) throw new Error(`Unknown step: ${step}`);
  state.step = step;
  for (const [name, id] of Object.entries(STEP_SECTION_IDS)) {
    const section = $(id);
    if (section) section.hidden = name !== step;
  }
  $('step-error').hidden = true;
  renderStepLabel();
  if (step === 'home') { homeChoice = state.n ?? 2; renderHome(); }
  if (step === 'cut') startCut();
  if (step === 'pick') renderPick();
  if (step === 'own') renderOwn();
  moveMascotToStep(step);
  $('mascot').dataset.mood = 'ready';
  setMascotLabel(MASCOT_LABEL_READY);
  if (moveFocus) $(STEP_SECTION_IDS[step])?.querySelector('h1')?.focus();
}

// Clear everything and return to the first step.
export function resetState() {
  Object.assign(state, initialState());
  showStep(START_STEP);
}

// ---------- Who's home ----------
// Choice is held here until Confirm. Nothing is computed: n is the chosen count.
const HOME_CHOICES = [2, 3, 4];
let homeChoice = 2;

export function roommateName(i) {
  return `Roommate ${ROOMMATE_LETTERS[i]}`;
}

function renderHome() {
  for (const b of document.querySelectorAll('#home-body .home-choice')) {
    const on = Number(b.dataset.n) === homeChoice;
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('.home-choice-state').textContent = on ? 'Selected' : '';
  }
  $('home-roster').textContent = ROOMMATE_LETTERS.slice(0, homeChoice)
    .map((_, i) => roommateName(i)).join(', ');
  // Prepared text through the same crossfade; it is a no-op when the text is unchanged.
  showCoachText(computeHomeCoachText(homeChoice), $('home-coach-text'));
}

$('home-body').addEventListener('click', (e) => {
  const b = e.target.closest('.home-choice');
  if (!b || state.step !== 'home') return;
  const n = Number(b.dataset.n);
  if (!HOME_CHOICES.includes(n)) return;
  homeChoice = n;
  renderHome();
});

$('home-confirm').addEventListener('click', () => {
  if (state.step !== 'home') return;
  state.n = homeChoice;
  state.cutter = 0;
  showStep('cut');
});

// ---------- Rating helpers ----------
const SCORES = [1, 2, 3, 4, 5];

function readoutText(rating) {
  return rating === null ? 'Unrated' : `${rating} / 5`;
}

// ---------- Cut (rate, chop and place bites) ----------
// Plate totals come from the kit's plateTotals.
const DRAG_THRESHOLD = 5;
let drag = null;
let suppressClick = false;

// Bite list: one row per bite with name, rating text and a Chop button.
function renderBiteList() {
  const list = $('bite-list');
  list.replaceChildren();
  for (const bite of state.bites) {
    const li = document.createElement('li');
    li.className = 'bite-row';
    li.dataset.biteId = bite.id;
    const name = document.createElement('span');
    name.className = 'bite-name';
    name.textContent = bite.name;
    const rating = document.createElement('span');
    rating.className = 'bite-rating';
    rating.textContent = readoutText(bite.rating);
    if (bite.rating !== null) rating.classList.add('is-rated');
    const choreIndex = CHORES.findIndex((c) => c.name === bite.chore);
    const isChopped = state.chopped[choreIndex];
    // One chop per chore: a bite from a chop offers Undo instead of Chop.
    const action = document.createElement('button');
    action.type = 'button';
    action.dataset.chore = String(choreIndex);
    if (isChopped) {
      action.className = 'btn btn-secondary undo-btn';
      action.textContent = 'Undo chop';
      action.setAttribute('aria-label', `Undo chop of ${bite.chore}`);
    } else {
      action.className = 'btn btn-secondary chop-btn';
      action.textContent = 'Chop';
      action.setAttribute('aria-label', `Chop ${bite.name}`);
    }
    li.append(name, rating, action, makeSkullRow(bite));
    list.append(li);
  }
}

// Chop or Undo: flip the chore's flag, rebuild bites (new bites are unrated and in the tray),
// then put focus on the control that replaced the one just used.
function setChopped(choreIndex, value) {
  if (state.step !== 'cut' || state.busy) return;
  if (!CHORES[choreIndex] || state.chopped[choreIndex] === value) return;
  state.chopped[choreIndex] = value;
  rebuildBites();
  if (state.selectedId !== null && !state.bites.some((b) => b.id === state.selectedId)) {
    state.selectedId = null;
  }
  const chore = CHORES[choreIndex].name;
  renderBiteList();
  renderCut();
  $('cut-status').textContent = value
    ? `${chore} chopped into 2 bites. Rate each bite.`
    : `${chore} restored as one bite. Rate it.`;
  const sel = value ? '.undo-btn' : '.chop-btn';
  $('bite-list').querySelector(`${sel}[data-chore="${choreIndex}"]`)?.focus();
}

$('bite-list').addEventListener('click', (e) => {
  const btn = e.target.closest('.chop-btn, .undo-btn');
  if (!btn) return;
  setChopped(Number(btn.dataset.chore), btn.classList.contains('chop-btn'));
});

// Skull row: 5 buttons, filled up to the rating, aria-pressed on the chosen one.
const SKULL_PATH = 'M12 2C7 2 3.5 5.6 3.5 10.2c0 2.8 1.3 4.7 3 5.9V20c0 .6.4 1 1 1H9v-2h2v2h2v-2h2v2h1.5c.6 0 1-.4 1-1v-3.9c1.7-1.2 3-3.100 3-5.900C20.500 5.600 17 2 12 2Z'
  + 'M8.500 9.500a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Zm7 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Z';
const SVG_NS = 'http://www.w3.org/2000/svg';

function makeSkullRow(bite) {
  const group = document.createElement('div');
  group.className = 'skull-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', `${bite.name} rating`);
  for (const score of SCORES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'skull-btn';
    b.dataset.score = score;
    b.setAttribute('aria-label', `Rate ${bite.name} ${score} of 5`);
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', SKULL_PATH);
    path.setAttribute('fill-rule', 'evenodd');
    svg.append(path);
    b.append(svg);
    group.append(b);
  }
  syncSkulls(group, bite.rating);
  return group;
}

function syncSkulls(group, rating) {
  for (const b of group.querySelectorAll('.skull-btn')) {
    const score = Number(b.dataset.score);
    b.classList.toggle('is-filled', rating !== null && score <= rating);
    b.setAttribute('aria-pressed', String(score === rating));
  }
}

// Rating state only: set the bite's rating, then update that row's text and skulls in place.
$('bite-list').addEventListener('click', (e) => {
  const btn = e.target.closest('.skull-btn');
  if (!btn || state.step !== 'cut') return;
  const row = btn.closest('.bite-row');
  const bite = state.bites.find((b) => b.id === row.dataset.biteId);
  if (!bite) return;
  bite.rating = Number(btn.dataset.score);
  const readout = row.querySelector('.bite-rating');
  readout.textContent = readoutText(bite.rating);
  readout.classList.add('is-rated');
  syncSkulls(row.querySelector('.skull-group'), bite.rating);
  renderCut();
});

function startCut() {
  if (state.bites.length === 0) rebuildBites();
  renderBiteList();
  $('cut-status').textContent = '';
  state.busy = false;
  $('step-cut').classList.remove('is-locked');
  resetCutSequence(cutEls());
  // New cut: build the plates from n. Totals start at 0 with no count-up from the last session.
  buildPlates();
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

// ---------- Coach strip ----------
// Computed text shows first. getCoachText may swap in another text, never throws.
let coachSeq = 0;

// Crossfade: write into the hidden layer, then swap the live class (opacity only).
// `region` is the aria-live element holding the two layers (Cut strip by default).
function showCoachText(text, region = $('coach-text')) {
  if (text === region.dataset.shown) return;
  region.dataset.shown = text;
  const live = region.querySelector('.is-live');
  const next = region.querySelector('.coach-layer:not(.is-live)');
  next.textContent = text;
  next.classList.add('is-live');
  next.removeAttribute('aria-hidden');
  live.classList.remove('is-live');
  live.setAttribute('aria-hidden', 'true');
}

// `totals` are the kit's plateTotals for the cutter's own ratings, computed by renderCut.
function updateCoach(totals) {
  const placedCount = state.bites.filter((b) => platePlacement(b) !== null).length;
  const ctx = {
    names: state.bites.map((b) => b.name),
    ratings: state.bites.map((b) => b.rating ?? null),
    totals,
    placedCount,
  };
  showCoachText(computeCoachText(ctx));
  const seq = ++coachSeq;
  getCoachText(ctx).then((text) => {
    if (seq === coachSeq && text) showCoachText(text);
  }).catch(() => { });
}

// Coach strip for Pick and Own: prepared text first, then the same optional seam.
function updateStepCoach(ctx, region) {
  showCoachText(computeStepCoachText(ctx), region);
  const seq = ++coachSeq;
  getCoachText(ctx).then((text) => {
    if (seq === coachSeq && text) showCoachText(text, region);
  }).catch(() => { });
}

// Rebuild tray and plates from state. Optionally put focus back on a ticket.
// Plate 0..n-1 (shown as "Plate 1".."Plate N"). Before Who's home is confirmed n is null, so it falls back to 2.
const plateCount = () => (Number.isInteger(state.n) && state.n >= 1 ? state.n : 2);

// A bite's plate index, or null when it is in the tray (or points past the current plate count).
const platePlacement = (bite) => (
  Number.isInteger(bite.plate) && bite.plate >= 0 && bite.plate < plateCount() ? bite.plate : null
);

// Build the N plate shells (header, drop zone, place button, total). Contents come from renderCut.
function buildPlates() {
  const count = plateCount();
  const container = $('cut-plates');
  for (const el of container.querySelectorAll('.plate-total strong')) stopCount(el);
  for (const key of Object.keys(shownTotal)) delete shownTotal[key];
  container.replaceChildren();
  container.style.setProperty('--plate-count', String(count));
  for (let p = 0; p < count; p++) {
    const label = `Plate ${p + 1}`;
    const wrap = document.createElement('section');
    wrap.className = 'plate-wrap';
    wrap.setAttribute('aria-labelledby', `cut-plate${p}-title`);

    const plate = document.createElement('div');
    plate.className = 'plate';
    plate.dataset.plate = String(p);

    const head = document.createElement('header');
    head.className = 'plate-head';
    const title = document.createElement('h2');
    title.id = `cut-plate${p}-title`;
    title.textContent = label;
    const countEl = document.createElement('span');
    countEl.className = 'plate-count';
    countEl.id = `plate${p}-count`;
    countEl.textContent = '0 bites';
    head.append(title, countEl);

    const drop = document.createElement('div');
    drop.className = 'plate-drop';
    drop.id = `plate-${p}`;
    drop.dataset.drop = String(p);

    const foot = document.createElement('footer');
    foot.className = 'plate-foot';
    const place = document.createElement('button');
    place.type = 'button';
    place.className = 'btn btn-secondary place-btn';
    place.dataset.drop = String(p);
    place.setAttribute('aria-label', `Place selected bite on ${label}`);
    place.disabled = true;
    place.textContent = 'Place here';
    foot.append(place);

    plate.append(head, drop, foot);

    const totalLine = document.createElement('p');
    totalLine.className = 'plate-total';
    const totalLabel = document.createElement('span');
    totalLabel.textContent = `${label} running total`;
    const total = document.createElement('strong');
    total.id = `plate${p}-total`;
    total.textContent = '0 pts';
    totalLine.append(totalLabel, ' ', total);

    wrap.append(plate, totalLine);
    container.append(wrap);
  }
}

function makeBiteChip(bite) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'bite-chip';
  chip.dataset.biteId = bite.id;
  const selected = state.selectedId === bite.id;
  const unrated = bite.rating === null;
  const where = platePlacement(bite);
  chip.setAttribute('aria-pressed', String(selected));
  chip.classList.toggle('is-selected', selected);
  const name = document.createElement('span');
  name.className = 'bite-chip-name';
  name.textContent = bite.name;
  const rating = document.createElement('span');
  rating.className = 'bite-chip-rating';
  rating.textContent = readoutText(bite.rating);
  chip.append(name, rating);
  if (unrated) {
    // Stays focusable and readable; activating it only announces the hint.
    const hint = document.createElement('span');
    hint.className = 'bite-chip-hint';
    hint.id = `hint-${chipDomId(bite.id)}`;
    hint.textContent = RATE_FIRST;
    chip.append(hint);
    chip.setAttribute('aria-disabled', 'true');
    chip.setAttribute('aria-describedby', hint.id);
  }
  if (selected) {
    const tag = document.createElement('span');
    tag.className = 'bite-chip-tag';
    tag.textContent = 'Selected';
    chip.append(tag);
  }
  chip.setAttribute(
    'aria-label',
    `${bite.name}, ${bite.rating === null ? 'unrated' : `${bite.rating} of 5`}, ${where === null ? 'in the tray' : `on Plate ${where + 1}`}${selected ? ', selected' : ''}`,
  );
  return chip;
}

const RATE_FIRST = 'Rate this bite first';
const chipDomId = (id) => id.replace(/[^A-Za-z0-9_-]/g, '_');
const findChip = (id) => Array.from($('step-cut').querySelectorAll('.bite-chip'))
  .find((el) => el.dataset.biteId === id) ?? null;

// Enable each place button only while a bite is selected and is not already at that target.
function syncPlaceButtons() {
  const sel = state.bites.find((b) => b.id === state.selectedId);
  const at = sel ? platePlacement(sel) : null;
  for (const btn of $('step-cut').querySelectorAll('.place-btn')) {
    const target = btn.dataset.drop === 'tray' ? null : Number(btn.dataset.drop);
    btn.disabled = !sel || state.busy || at === target;
  }
}

// Rebuild, then put focus back on a bite (by id) when asked.
function refreshCut(focusId = null) {
  renderCut();
  if (focusId !== null) findChip(focusId)?.focus();
}

// Rebuild tray and plates from state.bites. Totals come from the kit's plateTotals.
function renderCut() {
  const count = plateCount();
  if ($('cut-plates').children.length !== count) buildPlates();

  const tray = $('tray');
  tray.replaceChildren();
  const drops = Array.from({ length: count }, (_, p) => $(`plate-${p}`));
  for (const d of drops) d.replaceChildren();

  const placed = Array(count).fill(0);
  let inTray = 0;
  for (const bite of state.bites) {
    const p = platePlacement(bite);
    if (p === null) { tray.append(makeBiteChip(bite)); inTray++; } else { drops[p].append(makeBiteChip(bite)); placed[p]++; }
  }

  $('tray-count').textContent = `${plural(inTray, 'bite', 'bites')} left`;

  let totals;
  try {
    totals = plateTotals(
      state.bites.map((b) => b.rating ?? 0),
      state.bites.map(platePlacement),
      count,
    );
  } catch (err) {
    showKitError(err);
    return;
  }
  for (let p = 0; p < count; p++) {
    $(`plate${p}-count`).textContent = plural(placed[p], 'bite', 'bites');
    countTo($(`plate${p}-total`), shownTotal[p] ?? 0, totals[p], tokenMs('--duration-base', 240));
    shownTotal[p] = totals[p];
  }

  syncPlaceButtons();
  updateCoach(totals);
  syncCutButton(inTray, placed);
}

// Cut button rule (R2.12): enabled only when every bite is rated and placed and no plate is empty.
// The first failing reason is the button's accessible description (via aria-describedby).
const CUT_REASONS = {
  unrated: 'Rate every bite first',
  unplaced: 'Place every bite on a plate',
  emptyPlate: 'Every plate needs at least one bite',
  ready: 'Ready to cut',
};

function cutBlocker(bites, inTray, placed) {
  if (bites.length === 0 || bites.some((b) => b.rating == null)) return 'unrated';
  if (inTray > 0) return 'unplaced';
  if (placed.some((c) => c === 0)) return 'emptyPlate';
  return null;
}

function syncCutButton(inTray, placed) {
  const blocker = cutBlocker(state.bites, inTray, placed);
  $('cut-btn').disabled = state.busy || blocker !== null;
  $('cut-hint').textContent = CUT_REASONS[blocker ?? 'ready'];
}

// Tap, mouse click and keyboard (Enter or Space on a button): select, then activate a target.
$('step-cut').addEventListener('click', (e) => {
  if (state.step !== 'cut' || state.busy || suppressClick) return;
  const chip = e.target.closest('.bite-chip');
  if (chip) {
    const bite = state.bites.find((b) => b.id === chip.dataset.biteId);
    if (!bite) return;
    if (bite.rating === null) {
      $('cut-status').textContent = `${bite.name}: ${RATE_FIRST}.`;
      return;
    }
    state.selectedId = state.selectedId === bite.id ? null : bite.id;
    $('cut-status').textContent = state.selectedId
      ? `${bite.name} selected. Choose a plate or the tray.`
      : `${bite.name} selection cleared.`;
    refreshCut(bite.id);
    return;
  }
  const target = e.target.closest('[data-drop]');
  if (!target || state.selectedId === null) return;
  const bite = state.bites.find((b) => b.id === state.selectedId);
  if (!bite) return;
  placeBite(bite, target.dataset.drop, true);
});

// The one placement path for tap, keyboard and drag. `drop` is 'tray' or a plate index string.
// Returns false when nothing moved (bad target, already there).
function placeBite(bite, drop, refocus) {
  const to = drop === 'tray' ? null : Number(drop);
  if (to !== null && !(Number.isInteger(to) && to >= 0 && to < plateCount())) return false;
  if (platePlacement(bite) === to) return false;
  bite.plate = to;
  state.selectedId = null;
  $('cut-status').textContent = `${bite.name} moved to ${to === null ? 'the tray' : `Plate ${to + 1}`}.`;
  refreshCut(refocus ? bite.id : null);
  return true;
}

$('step-cut').addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || state.busy) return;
  if (drag?.active) {
    endDrag(false);
  } else if (state.selectedId !== null) {
    // Focus stays where it was: rebuilding the chips drops it, so restore it by bite id.
    const hadFocus = document.activeElement?.closest?.('.bite-chip')?.dataset.biteId ?? null;
    state.selectedId = null;
    $('cut-status').textContent = 'Selection cleared.';
    refreshCut(hadFocus);
  }
});

// Pointer drag for mouse and pen. Touch uses tap-select. Release outside any target returns the bite.
$('step-cut').addEventListener('pointerdown', (e) => {
  if (state.step !== 'cut' || state.busy || e.pointerType === 'touch' || e.button !== 0) return;
  const chip = e.target.closest('.bite-chip');
  if (!chip) return;
  const bite = state.bites.find((b) => b.id === chip.dataset.biteId);
  if (!bite || bite.rating === null) return; // unrated bites cannot be placed
  const rect = chip.getBoundingClientRect();
  drag = {
    biteId: bite.id,
    el: chip,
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
    ghost.removeAttribute('id');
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
  d.ghost.remove();
  d.over?.classList.remove('is-over');
  d.el.classList.remove('is-drag-origin');
  // A drag must not also count as a click that selects a ticket.
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);
  if (commit && target) {
    const bite = state.bites.find((b) => b.id === d.biteId);
    if (bite) placeBite(bite, target.dataset.drop, false);
  }
}

// ---------- The CUT moment ----------
const cutEls = () => ({
  mascot: $('mascot'),
  plates: $('cut-plates'),
  page: document.querySelector('.page'),
  caption: $('cut-caption'),
});

// ---------- Pick ----------
// Shows bites and counts only. No rating, skull or total is read or shown here.
// A plate is taken by tapping its Take button.
export function turnLine(roommate) {
  return `${roommateName(roommate)}, take a plate`;
}

export function platesLeftText(left) {
  return `${plural(left, 'plate', 'plates')} left`;
}

// Announcement of the last pick, shown inside the aria-live status. Reset on each new Pick step.
let lastPickNote = '';

// Give plate p to order[turn], pass the turn. After the last picker the one plate left goes
// to the cutter (the kit puts the cutter last in order) and the app moves to Own.
// Returns true when a plate was taken.
export function takePlateFor(p) {
  if (state.step !== 'pick') return false;
  const count = plateCount();
  if (!Number.isInteger(p) || p < 0 || p >= count) return false;
  if (state.owner.length !== count) state.owner = Array(count).fill(null);
  if (state.owner[p] !== null) return false;
  const picker = state.order[state.turn];
  // The cutter never picks; the last plate is given below.
  if (picker === undefined || state.turn >= state.order.length - 1) return false;

  state.owner[p] = picker;
  state.turn += 1;
  lastPickNote = `${roommateName(picker)} took Plate ${p + 1}.`;

  const rest = state.owner.reduce((acc, o, i) => (o === null ? [...acc, i] : acc), []);
  if (rest.length === 1 && state.turn >= state.order.length - 1) {
    const last = rest[0];
    state.owner[last] = state.cutter;
    lastPickNote = '';
    showStep('own');
    return true;
  }
  renderPick();
  $('pick-body').querySelector('.take-btn')?.focus();
  return true;
}

$('pick-body').addEventListener('click', (e) => {
  const btn = e.target.closest('.take-btn');
  if (!btn || state.step !== 'pick') return;
  takePlateFor(Number(btn.dataset.plate));
});

function renderPick() {
  const count = plateCount();
  if (state.owner.length !== count) state.owner = Array(count).fill(null);
  const body = $('pick-body');
  body.replaceChildren();

  const left = state.owner.filter((o) => o === null).length;
  const status = document.createElement('div');
  status.className = 'pick-status';
  status.id = 'pick-status';
  status.setAttribute('aria-live', 'polite');
  const turn = document.createElement('p');
  turn.className = 'pick-turn';
  turn.id = 'pick-turn';
  turn.textContent = turnLine(state.order[state.turn] ?? state.cutter);
  const remaining = document.createElement('p');
  remaining.className = 'pick-left';
  remaining.id = 'pick-left';
  remaining.textContent = platesLeftText(left);
  status.append(turn, remaining);
  if (lastPickNote) {
    const note = document.createElement('p');
    note.className = 'pick-note';
    note.id = 'pick-note';
    note.textContent = lastPickNote;
    status.append(note);
  }

  const plates = document.createElement('div');
  plates.className = 'plates plates--pick';
  plates.style.setProperty('--plate-count', String(count));
  for (let p = 0; p < count; p++) {
    const label = `Plate ${p + 1}`;
    const bites = state.bites.filter((b) => b.plate === p);
    const wrap = document.createElement('section');
    wrap.className = 'plate-wrap';
    wrap.setAttribute('aria-labelledby', `pick-plate${p}-title`);
    const plate = document.createElement('div');
    plate.className = 'plate plate--pick';
    plate.dataset.plate = String(p);

    const head = document.createElement('header');
    head.className = 'plate-head';
    const title = document.createElement('h2');
    title.id = `pick-plate${p}-title`;
    title.textContent = label;
    const countEl = document.createElement('span');
    countEl.className = 'plate-count';
    countEl.textContent = plural(bites.length, 'bite', 'bites');
    head.append(title, countEl);

    const list = document.createElement('ul');
    list.className = 'plate-list pick-bites';
    for (const bite of bites) {
      const li = document.createElement('li');
      li.textContent = bite.name;
      list.append(li);
    }

    const foot = document.createElement('footer');
    foot.className = 'plate-foot';
    const owner = state.owner[p];
    if (owner === null) {
      const take = document.createElement('button');
      take.type = 'button';
      take.className = 'btn take-btn';
      take.dataset.plate = String(p);
      take.textContent = `Take ${label}`;
      foot.append(take);
    } else {
      const taken = document.createElement('p');
      taken.className = 'pick-taken';
      taken.textContent = `Taken by ${roommateName(owner)}`;
      foot.append(taken);
    }

    plate.append(head, list, foot);
    wrap.append(plate);
    plates.append(wrap);
  }
  body.append(status, plates);
  updateStepCoach(
    { kind: 'pick', picker: roommateName(state.order[state.turn] ?? state.cutter), left },
    $('pick-coach-text'),
  );
}

// ---------- Own ----------
// One card per roommate: their plate, "You picked this", the bites and an "I agree" button.
// Skull totals come from the kit's plateTotals and show on the cutter's card only.
export function skullTotalText(plate, total) {
  return `Plate ${plate + 1}: ${total} ${total === 1 ? 'skull' : 'skulls'}`;
}

export function renderOwn() {
  const count = plateCount();
  if (state.agreed.length !== count) state.agreed = Array(count).fill(false);
  const body = $('own-body');
  body.replaceChildren();

  let totals;
  try {
    totals = plateTotals(
      state.bites.map((b) => b.rating ?? 0),
      state.bites.map(platePlacement),
      count,
    );
  } catch (err) {
    showKitError(err);
    return;
  }

  const cards = document.createElement('div');
  cards.className = 'plates plates--own';
  cards.style.setProperty('--plate-count', String(count));
  // One card per roommate, in roommate order.
  for (let r = 0; r < count; r++) {
    const p = state.owner.indexOf(r);
    if (p < 0) continue;
    const bites = state.bites.filter((b) => platePlacement(b) === p);
    const card = document.createElement('section');
    card.className = 'plate-wrap own-card';
    card.dataset.roommate = String(r);
    card.setAttribute('aria-labelledby', `own-card${r}-title`);

    const head = document.createElement('header');
    head.className = 'plate-head';
    const title = document.createElement('h2');
    title.id = `own-card${r}-title`;
    title.textContent = `${roommateName(r)}: Plate ${p + 1}`;
    head.append(title);

    const picked = document.createElement('p');
    picked.className = 'own-picked';
    picked.textContent = 'You picked this';

    const list = document.createElement('ul');
    list.className = 'plate-list own-bites';
    for (const bite of bites) {
      const li = document.createElement('li');
      li.textContent = bite.name;
      list.append(li);
    }

    card.append(head, picked, list);

    if (r === state.cutter) {
      const sums = document.createElement('ul');
      sums.className = 'own-totals';
      sums.setAttribute('aria-label', 'Skull totals for the cutter');
      totals.forEach((t, i) => {
        const li = document.createElement('li');
        li.textContent = skullTotalText(i, t);
        sums.append(li);
      });
      card.append(sums);

      // Envy ghost on the cutter's own card only. The kit decides; this only displays.
      const g = cutterGhost({ totals, owner: state.owner, cutter: state.cutter });
      if (g.show) {
        const slot = document.createElement('div');
        slot.className = 'envy-ghost-slot envy-ghost-slot--own';
        const ghost = $('envy-ghost-template').content.firstElementChild.cloneNode(true);
        ghost.setAttribute('aria-label', g.label);
        ghost.classList.add('envy-ghost--peek');
        slot.append(ghost);
        card.append(slot);
      }
    }

    const agree = document.createElement('button');
    agree.type = 'button';
    agree.className = 'btn agree-btn';
    agree.dataset.roommate = String(r);
    const done = state.agreed[r] === true;
    agree.disabled = done;
    agree.textContent = done ? 'Agreed' : 'I agree';
    card.append(agree);
    cards.append(card);
  }
  body.append(cards);

  // Always enabled, whether or not anyone has agreed.
  const actions = document.createElement('div');
  actions.className = 'result-actions own-actions';
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'btn';
  next.id = 'next-week';
  next.textContent = 'Next week';
  actions.append(next);
  body.append(actions);
  updateStepCoach({ kind: 'own' }, $('own-coach-text'));
}

// Next week: the kit picks the next cutter. Everything else for the round is cleared,
// ratings included (bites rebuild from CHORES with nothing chopped). n stays the same.
$('own-body').addEventListener('click', (e) => {
  if (!e.target.closest('#next-week') || state.step !== 'own') return;
  try {
    state.cutter = nextCutter(state.cutter, state.n);
  } catch (err) {
    showKitError(err);
    return;
  }
  state.chopped = Array(CHORES.length).fill(false);
  state.bites = [];
  rebuildBites();
  state.selectedId = null;
  state.order = [];
  state.turn = 0;
  state.owner = [];
  state.agreed = [];
  state.busy = false;
  showStep('cut');
});

$('own-body').addEventListener('click', (e) => {
  const btn = e.target.closest('.agree-btn');
  if (!btn || state.step !== 'own') return;
  const r = Number(btn.dataset.roommate);
  if (!Number.isInteger(r) || r < 0 || r >= state.agreed.length) return;
  state.agreed[r] = true;
  btn.disabled = true;
  btn.textContent = 'Agreed';
});

// Run the cut: lock input, get the pick order from the kit, play the animation
// (sound only under reduced motion), then crossfade into Pick.
async function runCut() {
  if (state.step !== 'cut' || state.busy) return;
  if (state.bites.length === 0 || state.bites.some((b) => b.rating == null || platePlacement(b) === null)) return;
  state.busy = true;
  $('cut-btn').disabled = true;
  $('step-cut').classList.add('is-locked');
  if (drag) endDrag(false);
  try {
    state.order = pickOrder(state.n, state.cutter);
    state.turn = 0;
    state.owner = [];
    lastPickNote = '';
    await playCutSequence(cutEls(), { reduced: prefersReducedMotion() });
    resetCutSequence(cutEls());
    // Crossfade into Pick: the new step fades in over a token duration (opacity only).
    const next = $('step-pick');
    next.classList.add('is-entering');
    showStep('pick');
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

showStep(START_STEP, { moveFocus: false });
