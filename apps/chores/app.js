// Cleaver chores app: state, chore data and step switching.
// Fairness logic lives in /kit/fair.js. This file never computes splits.

import { plateTotals, pickOrder } from '../../kit/fair.js';
import { buildBites, biteText, biteRowLines, renameBite } from './bites.js';
import {
  REASONS, MIN_CHORES, MAX_CHORES, addChore, removeChore, renameChore, announce,
} from './chorelist.js';
import { freshState, nextWeekFields } from './round.js';
import { cutterGhost } from './ghost.js';
import {
  playCutSequence, resetCutSequence, playCutSound, sleep, reducedMotion, flipFrom, popIn, flyClone, attractCoach,
} from './motion.js';
import { computeCoachText, computeHomeCoachText, computeStepCoachText, getCoachText } from './coach.js';

// Rebuild state.bites from state.chores and state.chopped, keeping unchanged bites' ratings, plates and labels.
export function rebuildBites() {
  state.bites = buildBites(state.chores, state.chopped, state.bites);
}

function initialState() {
  return freshState(START_STEP);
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

const ROOMMATE_LETTERS = ['A', 'B', 'C', 'D'];

// Header label: who cuts this round. The numbered "Step N" lives in each step's banner.
export function stepLabel(step = state.step, cutter = state.cutter) {
  if (step === 'home') return 'Setup';
  return `Roommate ${ROOMMATE_LETTERS[cutter] ?? 'A'} is the cutter`;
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
  if (step === 'home') { homeChoice = state.n ?? 2; renderHome(); renderChoreEditor(); }
  if (step === 'cut') startCut();
  if (step === 'pick') renderPick();
  if (step === 'own') renderOwn();
  moveMascotToStep(step);
  $('mascot').dataset.mood = 'ready';
  setMascotLabel(MASCOT_LABEL_READY);
  if (step === 'own') celebrate();
  animateStepIn($(STEP_SECTION_IDS[step]));
  if (moveFocus) $(STEP_SECTION_IDS[step])?.querySelector('h1')?.focus({ preventScroll: true });
  scheduleHint();
}
// Step change motion: banner, body and coach dock slide in (CSS keyed on .is-in).
function animateStepIn(section) {
  if (!section) return;
  section.classList.remove('is-in');
  if (reducedMotion()) return;
  void section.offsetWidth;
  section.classList.add('is-in');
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

// ---------- Chore list editor (Who's home) ----------
// Validation and list changes live in chorelist.js. This part only draws the list and announces changes.
function announceChores(text) {
  const live = $('chore-status');
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 30);
}
// Rebuild the list from state.chores and set the limit notes and disabled states.
// Each chore is a chip: its name (a button that opens an inline rename field) and an x to remove it.
let choreEditing = null; // index of the chip being renamed, or null
function renderChoreEditor(focus = null) {
  const list = $('chore-list');
  list.replaceChildren();
  const atMin = state.chores.length <= MIN_CHORES;
  const atMax = state.chores.length >= MAX_CHORES;
  state.chores.forEach((name, i) => {
    const li = document.createElement('li');
    li.className = 'chore-row';
    let field;
    if (i === choreEditing) {
      li.classList.add('is-editing');
      field = document.createElement('input');
      field.type = 'text';
      field.className = 'chore-input chore-name';
      field.value = name;
      field.autocomplete = 'off';
    } else {
      field = document.createElement('button');
      field.type = 'button';
      field.className = 'chore-chip-name';
      field.textContent = name;
      field.setAttribute('aria-describedby', 'chore-editor-hint');
    }
    field.dataset.index = String(i);
    field.setAttribute('aria-label', `Chore name: ${name}`);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'chore-remove';
    remove.dataset.index = String(i);
    remove.textContent = '\u00D7';
    remove.setAttribute('aria-label', `Remove ${name}`);
    if (atMin) {
      remove.setAttribute('aria-disabled', 'true');
      remove.setAttribute('aria-describedby', 'chore-remove-note');
    }
    const error = document.createElement('p');
    error.className = 'chore-note chore-error';
    error.id = `chore-error-${i}`;
    li.append(field, remove, error);
    list.append(li);
  });
  $('chore-remove-note').textContent = atMin ? REASONS.min : '';
  $('chore-add-note').textContent = atMax ? REASONS.full : '';
  const add = $('chore-add-btn');
  if (atMax) add.setAttribute('aria-disabled', 'true');
  else add.removeAttribute('aria-disabled');
  if (focus) focus();
}
const chipName = (i) => $('chore-list').querySelector(`.chore-chip-name[data-index="${i}"]`);
function showChoreError(input, errorEl, reason) {
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', errorEl.id);
  errorEl.textContent = REASONS[reason];
  announceChores(REASONS[reason]);
}
function clearChoreError(input, errorEl) {
  input.removeAttribute('aria-invalid');
  input.removeAttribute('aria-describedby');
  errorEl.textContent = '';
}
// Add: Enter in the input or the Add button.
$('chore-add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (state.step !== 'home') return;
  const input = $('chore-add-input');
  const errorEl = $('chore-add-error');
  const result = addChore(state.chores, input.value);
  if (!result.ok) {
    // At 12 chores the reason is already visible in #chore-add-note, so only announce it.
    if (result.reason !== 'full') {
      errorEl.textContent = REASONS[result.reason];
      input.setAttribute('aria-invalid', 'true');
    }
    announceChores(REASONS[result.reason]);
    return;
  }
  state.chores = result.chores;
  state.chopped = [...state.chopped, false];
  input.value = '';
  input.removeAttribute('aria-invalid');
  errorEl.textContent = '';
  renderChoreEditor(() => input.focus());
  announceChores(announce.added(result.name, state.chores.length));
});
$('chore-add-input').addEventListener('input', () => {
  $('chore-add-input').removeAttribute('aria-invalid');
  $('chore-add-error').textContent = '';
});
// Remove: the x button. At the minimum it stays focusable and only says why.
$('chore-list').addEventListener('click', (e) => {
  if (state.step !== 'home') return;
  const name = e.target.closest('.chore-chip-name');
  if (name) {
    const i = Number(name.dataset.index);
    choreEditing = i;
    renderChoreEditor(() => {
      const input = $('chore-list').querySelector('.chore-name');
      input?.focus();
      input?.select();
    });
    return;
  }
  const btn = e.target.closest('.chore-remove');
  if (!btn) return;
  const index = Number(btn.dataset.index);
  const result = removeChore(state.chores, index);
  if (!result.ok) {
    if (result.reason) announceChores(REASONS[result.reason]);
    return;
  }
  state.chores = result.chores;
  state.chopped = state.chopped.filter((_, i) => i !== index);
  choreEditing = null;
  const target = Math.min(index, state.chores.length - 1);
  renderChoreEditor(() => chipName(target)?.focus());
  announceChores(announce.removed(result.removed, state.chores.length));
});
// Rename in place: Enter or leaving the field applies it, Escape cancels and restores the old name.
function commitChoreRename(input) {
  const index = Number(input.dataset.index);
  if (choreEditing !== index || state.step !== 'home') return;
  const errorEl = $(`chore-error-${index}`);
  const old = state.chores[index];
  const result = renameChore(state.chores, index, input.value);
  if (!result.ok) {
    showChoreError(input, errorEl, result.reason ?? 'empty');
    return;
  }
  state.chores = result.chores;
  choreEditing = null;
  renderChoreEditor(() => chipName(index)?.focus());
  if (result.name !== old) announceChores(announce.renamed(old, result.name));
}
function cancelChoreRename(index) {
  if (choreEditing !== index) return;
  choreEditing = null;
  renderChoreEditor(() => chipName(index)?.focus());
}
$('chore-list').addEventListener('keydown', (e) => {
  const input = e.target.closest('.chore-name');
  if (!input) return;
  if (e.key === 'Enter') { e.preventDefault(); commitChoreRename(input); }
  else if (e.key === 'Escape') { e.preventDefault(); cancelChoreRename(Number(input.dataset.index)); }
});
// Leaving the field applies the name. A failed name keeps the field open with its reason.
$('chore-list').addEventListener('focusout', (e) => {
  const input = e.target.closest?.('.chore-name');
  if (!input || !input.isConnected) return;
  commitChoreRename(input);
});

// ---------- Shared helpers ----------
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const prefersReducedMotion = reducedMotion;
// Duration tokens come from the CSS.
function tokenMs(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return parseFloat(v) || fallback;
}
// Replace text and play a short swap animation when it changed (opacity and a small translate).
function setText(el, text) {
  if (!el || el.textContent === text) return;
  el.textContent = text;
  if (prefersReducedMotion()) return;
  el.classList.remove('is-swap');
  void el.offsetWidth;
  el.classList.add('is-swap');
}
// Stage banner: instruction (the h1) and progress line.
function setBanner(step, instruction, progress) {
  setText($(`title-${step}`), instruction);
  setText($(`progress-${step}`), progress);
}
// Mascot reactions: a CSS animation class that is removed when it ends.
function react(cls, ms) {
  const m = $('mascot');
  if (!m || prefersReducedMotion()) return;
  m.classList.remove(cls);
  void m.getBoundingClientRect();
  m.classList.add(cls);
  setTimeout(() => m.classList.remove(cls), ms);
}
function celebrate() {
  $('mascot').dataset.mood = 'proud';
  setMascotLabel('Cleaver knife mascot looking proud');
  react('mascot--proud', 600);
}
// Count a plate total from its shown value to a new one. Reduced motion writes the end value at once.
const shownTotal = {};
const countFrames = new WeakMap();
function stopCount(el) {
  const id = countFrames.get(el);
  if (id !== undefined) cancelAnimationFrame(id);
  countFrames.delete(el);
}
function countTo(el, from, to, ms) {
  stopCount(el);
  if (from === to || ms <= 0 || prefersReducedMotion()) {
    el.textContent = String(to);
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = String(Math.round(from + (to - from) * eased));
    if (t < 1) countFrames.set(el, requestAnimationFrame(step));
    else countFrames.delete(el);
  };
  countFrames.set(el, requestAnimationFrame(step));
}
// ---------- Coach line (one per step, always prepared text first) ----------
let coachSeq = 0;
// Crossfade: write into the hidden layer, then swap the live class (opacity only).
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
  attractCoach(coachParts(region), 'hop');
}
// The bubble and (where the step has a dock) the mascot that go with a coach text region.
function coachParts(region) {
  const dock = region.closest('.dock');
  return { coach: region.closest('.coach'), mascot: dock?.querySelector('.mascot') ?? null };
}
// Prepared text through computeStepCoachText, then the optional AI seam (getCoachText).
function updateStepCoach(ctx, region) {
  showCoachText(computeStepCoachText(ctx), region);
  const seq = ++coachSeq;
  getCoachText(ctx).then((text) => {
    if (seq === coachSeq && text) showCoachText(text, region);
  }).catch(() => { });
}
// ---------- Idle hint ----------
// After a few seconds with no input, the next thing to act on gets a gentle pulse.
const HINT_MS = 5000;
let hintTimer = null;
function clearHint() {
  clearTimeout(hintTimer);
  clearTimeout(nudgeTimer);
  for (const el of document.querySelectorAll('.is-hint')) el.classList.remove('is-hint');
}
function scheduleHint() {
  clearHint();
  hintTimer = setTimeout(showHint, HINT_MS);
  nudgeCount = 0;
  nudgeTimer = setTimeout(nudgeCoach, NUDGE_IDLE_MS);
}
// Idle coach nudge: after 3s without input the mascot waves and the bubble glows once.
// At most every 10s, at most 3 times, until the next input restarts the count.
const NUDGE_IDLE_MS = 3000;
const NUDGE_REPEAT_MS = 10000;
const NUDGE_MAX = 3;
let nudgeTimer = null;
let nudgeCount = 0;
function nudgeCoach() {
  if (state.busy || document.hidden) { nudgeTimer = setTimeout(nudgeCoach, NUDGE_IDLE_MS); return; }
  const section = $(STEP_SECTION_IDS[state.step]);
  const region = section?.querySelector('.coach-text');
  if (region) attractCoach(coachParts(region), 'wave');
  if (++nudgeCount < NUDGE_MAX) nudgeTimer = setTimeout(nudgeCoach, NUDGE_REPEAT_MS);
}
function showHint() {
  if (state.busy) { scheduleHint(); return; }
  hintTarget()?.classList.add('is-hint');
}
for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
  document.addEventListener(ev, scheduleHint, { capture: true, passive: true });
}
const byBite = (root, selector, id) => Array.from(root.querySelectorAll(selector))
  .find((el) => el.dataset.biteId === id) ?? null;
function hintTarget() {
  if (state.step === 'home') return $('home-confirm');
  if (state.step === 'pick') return $('pick-body').querySelector('.take-btn');
  if (state.step === 'own') return $('next-week');
  if (state.step !== 'cut') return null;
  const root = $('step-cut');
  const unrated = state.bites.find((b) => b.rating === null);
  if (unrated) return byBite(root, '.cut-row', unrated.id)?.querySelector('.skull-group') ?? null;
  const sel = state.bites.find((b) => b.id === state.selectedId);
  if (sel) {
    const p = Array.from({ length: plateCount() }, (_, i) => i).find((i) => i !== platePlacement(sel));
    return root.querySelector(`.plate[data-plate="${p}"]`);
  }
  const unplaced = state.bites.find((b) => platePlacement(b) === null);
  if (unplaced) return byBite(root, '.row-main', unplaced.id);
  if (!$('cut-btn').disabled) return $('cut-btn');
  const empty = Array.from({ length: plateCount() }, (_, i) => i)
    .find((i) => !state.bites.some((b) => platePlacement(b) === i));
  return empty === undefined ? null : root.querySelector(`.plate[data-plate="${empty}"]`);
}
// Plate 0..n-1 (shown as "Plate 1".."Plate N"). Before Who's home is confirmed n is null, so it falls back to 2.
const plateCount = () => (Number.isInteger(state.n) && state.n >= 1 ? state.n : 2);
// A bite's plate index, or null when it is not placed (or points past the current plate count).
const platePlacement = (bite) => (
  Number.isInteger(bite.plate) && bite.plate >= 0 && bite.plate < plateCount() ? bite.plate : null
);
// ---------- Cut: rate, chop and place ----------
// Every chore is one row in the top tray: name, 1 to 5 skulls, optional Chop, and an x that takes it off its plate.
// Plate totals come from the kit's plateTotals. Only the cutter sees skulls.
const SCORES = [1, 2, 3, 4, 5];
const DRAG_THRESHOLD = 5;
const RATE_FIRST = 'Rate this chore first';
let drag = null;
let suppressClick = false;
let poppedId = null; // the row whose skulls just changed: they pop in sequence
const SKULL_PATH = 'M12 2C7 2 3.5 5.6 3.5 10.2c0 2.8 1.3 4.7 3 5.9V20c0 .6.4 1 1 1H9v-2h2v2h2v-2h2v2h1.5c.6 0 1-.4 1-1v-3.9c1.7-1.2 3-3.100 3-5.900C20.500 5.600 17 2 12 2Z'
  + 'M8.500 9.500a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Zm7 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Z';
const SVG_NS = 'http://www.w3.org/2000/svg';
function skullIcon(cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (cls) svg.setAttribute('class', cls);
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', SKULL_PATH);
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const button = (cls, text, key) => {
  const b = el('button', cls, text);
  b.type = 'button';
  if (key) b.dataset.key = key;
  return b;
};
function makeSkullRow(bite) {
  const group = el('div', 'skull-group');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', `${biteText(bite)} rating`);
  if (poppedId === bite.id) group.classList.add('is-popping');
  for (const score of SCORES) {
    const b = button('skull-btn', undefined, `skull:${bite.id}:${score}`);
    b.dataset.score = String(score);
    b.style.setProperty('--i', String(score - 1));
    b.setAttribute('aria-label', `Rate ${biteText(bite)} ${score} of 5`);
    b.setAttribute('aria-pressed', String(score === bite.rating));
    b.classList.toggle('is-filled', bite.rating !== null && score <= bite.rating);
    b.append(skullIcon());
    group.append(b);
  }
  return group;
}
function makeRow(bite, index, nextUnratedId) {
  const choreIndex = state.chores.indexOf(bite.chore);
  const unrated = bite.rating === null;
  const where = platePlacement(bite);
  const selected = state.selectedId === bite.id;
  const row = el('li', 'cut-row');
  row.dataset.biteId = bite.id;
  row.dataset.chore = String(choreIndex);
  row.classList.toggle('is-todo', unrated);
  row.classList.toggle('is-next', bite.id === nextUnratedId);
  row.classList.toggle('is-placed', where !== null);
  row.classList.toggle('is-selected', selected);
  // Two lines from the fields: the parent chore (only for a chopped chore) above the bite's own label.
  const chopped = state.chopped[choreIndex] === true;
  const lines = biteRowLines(bite, chopped);
  const renaming = renameId === bite.id;
  const num = el('span', 'row-num', unrated ? String(index + 1) : '\u2713');
  num.setAttribute('aria-hidden', 'true');
  const text = el('span', 'row-text');
  if (lines.parent) {
    const parent = el('span', 'row-chore', lines.parent);
    parent.setAttribute('aria-hidden', 'true');
    text.append(parent);
  }
  text.append(
    renaming ? renameField(bite) : el('span', 'row-name', lines.main),
    el('span', 'row-where', unrated ? RATE_FIRST : where === null ? 'Tap to place' : `On Plate ${where + 1}`),
  );
  // Name block. Only a rated chore can be selected or dragged. While renaming it is a plain block,
  // because an input cannot sit inside a button.
  let main;
  if (renaming) {
    main = el('div', 'row-main is-renaming');
  } else {
    main = button('row-main', undefined, `main:${bite.id}`);
    if (unrated) main.setAttribute('aria-disabled', 'true');
    else main.setAttribute('aria-pressed', String(selected));
    main.setAttribute('aria-label', `${biteText(bite)}, ${unrated ? 'not rated yet. Rate it first' : `${bite.rating} of 5`}${unrated ? '' : where === null ? ', not placed' : `, on Plate ${where + 1}`}${selected ? ', selected' : ''}`);
  }
  main.dataset.biteId = bite.id;
  main.append(num, text);
  // Optional chop. A chopped chore offers Undo on both of its bites.
  const chop = button(`btn btn-secondary ${chopped ? 'undo-btn' : 'chop-btn'}`, chopped ? 'Undo' : 'Chop', `chop:${choreIndex}`);
  chop.dataset.chore = String(choreIndex);
  chop.setAttribute('aria-label', chopped ? `Undo chop of ${bite.chore}` : `Chop ${biteText(bite)} into 2 bites (optional)`);
  // x takes a placed chore off its plate.
  const x = button('x-btn', '\u00D7', `x:${bite.id}`);
  x.dataset.biteId = bite.id;
  x.setAttribute('aria-label', where === null ? `${biteText(bite)} is not on a plate` : `Take ${biteText(bite)} off Plate ${where + 1}`);
  x.disabled = where === null;
  const actions = el('div', 'row-actions');
  if (chopped) {
    const rename = button('btn btn-secondary rename-btn', 'Rename', `rename:${bite.id}`);
    rename.dataset.biteId = bite.id;
    rename.setAttribute('aria-label', `Rename ${biteText(bite)}`);
    actions.append(rename);
  }
  actions.append(chop);
  const tools = el('div', 'row-tools');
  tools.append(makeSkullRow(bite), actions, x);
  row.append(main, tools);
  return row;
}
// ---------- Bite rename (Cut step) ----------
// Only the bites of a chopped chore can be renamed. The rules live in bites.js (renameBite).
let renameId = null;
function renameField(bite) {
  const wrap = el('span', 'rename-wrap');
  const input = el('input', 'chore-input rename-input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.value = bite.label;
  input.dataset.key = `rename-input:${bite.id}`;
  input.dataset.biteId = bite.id;
  input.setAttribute('aria-label', `New name for ${biteText(bite)}`);
  const error = el('span', 'chore-note rename-error');
  error.id = `rename-error-${state.bites.indexOf(bite)}`;
  wrap.append(input, error);
  return wrap;
}
function startRename(bite) {
  renameId = bite.id;
  renderCut(`rename-input:${bite.id}`);
  const input = $('cut-list').querySelector('.rename-input');
  input?.select();
}
function endRename(id, focusRename = true) {
  renameId = null;
  renderCut(focusRename ? `rename:${id}` : focusKey());
}
function commitRename(input) {
  const id = input.dataset.biteId;
  const bite = state.bites.find((b) => b.id === id);
  if (!bite || renameId !== id) return;
  const old = biteText(bite);
  const result = renameBite(state.bites, id, input.value);
  if (!result.ok) {
    const error = input.parentElement.querySelector('.rename-error');
    const reason = REASONS[result.reason ?? 'empty'];
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', error.id);
    error.textContent = reason;
    $('cut-status').textContent = reason;
    return;
  }
  state.bites = result.bites;
  const now = biteText(state.bites.find((b) => b.id === id));
  endRename(id);
  if (now !== old) $('cut-status').textContent = announce.renamed(old, now);
}
$('cut-list').addEventListener('keydown', (e) => {
  const input = e.target.closest('.rename-input');
  if (!input) return;
  if (e.key === 'Enter') { e.preventDefault(); commitRename(input); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endRename(input.dataset.biteId); }
});
// Leaving the field applies the name, unless the row is being re-rendered under it.
$('cut-list').addEventListener('focusout', (e) => {
  const input = e.target.closest?.('.rename-input');
  if (!input || !input.isConnected || renameId !== input.dataset.biteId) return;
  commitRename(input);
});
function makeChip(bite) {
  const selected = state.selectedId === bite.id;
  const chip = button('plate-chip', undefined, `chip:${bite.id}`);
  chip.dataset.biteId = bite.id;
  chip.classList.toggle('is-selected', selected);
  chip.setAttribute('aria-pressed', String(selected));
  chip.setAttribute('aria-label', `${biteText(bite)}, ${bite.rating} of 5, on Plate ${platePlacement(bite) + 1}${selected ? ', selected' : ''}`);
  const score = el('span', 'chip-score');
  score.append(skullIcon('chip-skull'), el('span', undefined, String(bite.rating)));
  chip.append(el('span', 'chip-name', biteText(bite)), score);
  return chip;
}
// Build the N plate shells once per cut. Contents come from renderCut.
function buildPlates() {
  const count = plateCount();
  const container = $('cut-plates');
  for (const n of container.querySelectorAll('.plate-total strong')) stopCount(n);
  for (const key of Object.keys(shownTotal)) delete shownTotal[key];
  container.replaceChildren();
  container.style.setProperty('--plate-count', String(count));
  for (let p = 0; p < count; p++) {
    const label = `Plate ${p + 1}`;
    const wrap = el('section', 'plate-wrap');
    wrap.setAttribute('aria-labelledby', `cut-plate${p}-title`);
    const plate = el('div', 'plate');
    plate.dataset.plate = String(p);
    plate.dataset.drop = String(p);
    const head = el('header', 'plate-head');
    const title = el('h2', undefined, label);
    title.id = `cut-plate${p}-title`;
    const total = el('p', 'plate-total');
    total.setAttribute('aria-label', `${label} skull total`);
    const num = el('strong', undefined, '0');
    num.id = `plate${p}-total`;
    total.append(skullIcon('total-skull'), num);
    const place = button('btn btn-secondary place-btn', 'Place here', `place:${p}`);
    place.dataset.drop = String(p);
    place.setAttribute('aria-label', `Place selected chore on ${label}`);
    place.disabled = true;
    head.append(title, total, place);
    const chips = el('div', 'plate-chips');
    chips.id = `plate-${p}`;
    plate.append(head, chips);
    wrap.append(plate);
    container.append(wrap);
  }
}
const focusKey = () => document.activeElement?.closest?.('#step-cut [data-key]')?.dataset.key ?? null;
function restoreFocus(key) {
  if (!key) return;
  const target = Array.from($('step-cut').querySelectorAll('[data-key]')).find((n) => n.dataset.key === key);
  if (target && !target.disabled) target.focus({ preventScroll: true });
}
const CUT_REASONS = {
  unrated: 'Rate every chore first',
  unplaced: 'Place every chore on a plate',
  emptyPlate: 'Every plate needs at least one chore',
  ready: 'Ready to cut',
};
// Cut button rule: enabled only when every bite is rated and placed and no plate is empty.
function cutBlocker(bites, inTray, placed) {
  if (bites.length === 0 || bites.some((b) => b.rating == null)) return 'unrated';
  if (inTray > 0) return 'unplaced';
  if (placed.some((c) => c === 0)) return 'emptyPlate';
  return null;
}
function startCut() {
  if (state.bites.length === 0) rebuildBites();
  renameId = null;
  $('cut-status').textContent = '';
  state.busy = false;
  poppedId = null;
  $('step-cut').classList.remove('is-locked');
  resetCutSequence(cutEls());
  buildPlates();
  renderCut();
}
// Rebuild rows and plates from state. `focus` is a data-key to refocus (default: keep focus where it was).
function renderCut(focus = focusKey()) {
  const count = plateCount();
  if ($('cut-plates').children.length !== count) buildPlates();
  const list = $('cut-list');
  list.replaceChildren();
  list.style.setProperty('--rows', String(Math.ceil(state.bites.length / 2)));
  const nextUnrated = state.bites.find((b) => b.rating === null)?.id ?? null;
  state.bites.forEach((bite, i) => list.append(makeRow(bite, i, nextUnrated)));
  const chipBoxes = Array.from({ length: count }, (_, p) => $(`plate-${p}`));
  for (const box of chipBoxes) box.replaceChildren();
  const placed = Array(count).fill(0);
  let inTray = 0;
  for (const bite of state.bites) {
    const p = platePlacement(bite);
    if (p === null) inTray++;
    else { chipBoxes[p].append(makeChip(bite)); placed[p]++; }
  }
  let totals;
  try {
    totals = plateTotals(state.bites.map((b) => b.rating ?? 0), state.bites.map(platePlacement), count);
  } catch (err) {
    showKitError(err);
    return;
  }
  const sel = state.bites.find((b) => b.id === state.selectedId) ?? null;
  const selAt = sel ? platePlacement(sel) : null;
  for (let p = 0; p < count; p++) {
    const plate = $('cut-plates').querySelector(`.plate[data-plate="${p}"]`);
    const countEl = $(`plate${p}-total`);
    const changed = (shownTotal[p] ?? 0) !== totals[p];
    countTo(countEl, shownTotal[p] ?? 0, totals[p], tokenMs('--duration-base', 240));
    shownTotal[p] = totals[p];
    if (changed && !prefersReducedMotion()) {
      const box = countEl.parentElement;
      box.classList.remove('is-bump');
      void box.offsetWidth;
      box.classList.add('is-bump');
    }
    const target = sel !== null && selAt !== p && !state.busy;
    plate.classList.toggle('is-target', target);
    plate.classList.toggle('is-source', sel !== null && selAt === p);
    plate.classList.toggle('is-empty', placed[p] === 0);
    const btn = plate.querySelector('.place-btn');
    btn.disabled = !target;
  }
  $('cut-plates').classList.toggle('plates--await', sel !== null);
  // Banner: one instruction and one progress line.
  const total = state.bites.length;
  const rated = state.bites.filter((b) => b.rating !== null).length;
  const placedN = total - inTray;
  const blocker = cutBlocker(state.bites, inTray, placed);
  let instruction;
  if (rated < total) instruction = 'Rate every chore with 1 to 5 skulls';
  else if (sel) instruction = `Tap a plate for ${biteText(sel)}`;
  else if (inTray > 0) instruction = 'Tap a chore, then tap a plate';
  else if (blocker === 'emptyPlate') instruction = 'Every plate needs a chore. Move one over';
  else instruction = 'Balanced? Press CUT';
  setBanner('cut', instruction, `${rated} of ${total} rated \u00B7 ${placedN} of ${total} placed`);
  $('cut-btn').disabled = state.busy || blocker !== null;
  $('cut-caption').textContent = CUT_REASONS[blocker ?? 'ready'];
  $('cut-btn').classList.toggle('is-ready', blocker === null);
  updateStepCoach({
    names: state.bites.map((b) => biteText(b)),
    ratings: state.bites.map((b) => b.rating ?? null),
    totals,
    placedCount: state.bites.filter((b) => platePlacement(b) !== null).length,
  }, $('coach-text'));
  poppedId = null;
  restoreFocus(focus);
}
// Rate: set the rating, then let the skulls pop and fill in order.
function rateBite(bite, score) {
  bite.rating = score;
  poppedId = bite.id;
  $('cut-status').textContent = `${biteText(bite)} rated ${score} of 5.`;
  renderCut(`skull:${bite.id}:${score}`);
}
// Chop or Undo. Chop swings the mascot first, then the chore splits into 2 bites.
async function setChopped(choreIndex, value) {
  if (state.step !== 'cut' || state.busy) return;
  if (!state.chores[choreIndex] || state.chopped[choreIndex] === value) return;
  state.busy = true;
  const chore = state.chores[choreIndex];
  if (value) {
    playCutSound();
    react('mascot--swing', 420);
    if (!prefersReducedMotion()) await sleep(220);
  }
  state.chopped[choreIndex] = value;
  rebuildBites();
  if (state.selectedId !== null && !state.bites.some((b) => b.id === state.selectedId)) state.selectedId = null;
  state.busy = false;
  renderCut(`chop:${choreIndex}`);
  $('cut-status').textContent = value
    ? `${chore} chopped into 2 bites. Rate each bite.`
    : `${chore} restored as one chore. Rate it.`;
  const rows = Array.from($('cut-list').querySelectorAll('.cut-row')).filter((r) => r.dataset.chore === String(choreIndex));
  if (value && rows.length === 2) {
    popIn(rows[0], { from: 'translateY(26px) scale(0.96)', duration: 320 });
    popIn(rows[1], { from: 'translateY(-26px) scale(0.96)', duration: 320 });
  } else {
    rows.forEach((r) => popIn(r, { from: 'scale(0.96)', duration: 240 }));
  }
}
// Select (or clear) a rated chore. A keyboard user lands on the first plate that can take it.
function selectBite(bite, byKeyboard) {
  if (bite.rating === null) {
    $('cut-status').textContent = `${biteText(bite)}: ${RATE_FIRST}.`;
    return;
  }
  state.selectedId = state.selectedId === bite.id ? null : bite.id;
  $('cut-status').textContent = state.selectedId
    ? `${biteText(bite)} selected. Choose a plate.`
    : `${biteText(bite)} selection cleared.`;
  let focus = `main:${bite.id}`;
  if (state.selectedId && byKeyboard) {
    const at = platePlacement(bite);
    const first = Array.from({ length: plateCount() }, (_, i) => i).find((i) => i !== at);
    focus = `place:${first}`;
  }
  renderCut(focus);
}
// The one placement path for tap, keyboard and drag. `drop` is 'tray' or a plate index string.
function placeBite(bite, drop, { fromRect = null, focus = null } = {}) {
  const to = drop === 'tray' ? null : Number(drop);
  if (to !== null && !(Number.isInteger(to) && to >= 0 && to < plateCount())) return false;
  if (platePlacement(bite) === to) return false;
  if (!fromRect) {
    const picked = Array.from($('step-cut').querySelectorAll('.is-selected[data-bite-id]'));
    const active = document.activeElement?.closest?.('[data-bite-id]');
    fromRect = (picked.includes(active) ? active : picked[0])?.getBoundingClientRect() ?? null;
  }
  bite.plate = to;
  state.selectedId = null;
  $('cut-status').textContent = `${biteText(bite)} moved to ${to === null ? 'the tray' : `Plate ${to + 1}`}.`;
  renderCut(focus ?? `main:${bite.id}`);
  const dest = to === null
    ? byBite($('cut-list'), '.row-main', bite.id)
    : byBite($('cut-plates'), '.plate-chip', bite.id);
  flipFrom(dest, fromRect);
  return true;
}
$('step-cut').addEventListener('click', (e) => {
  if (state.step !== 'cut' || state.busy || suppressClick) return;
  const find = (id) => state.bites.find((b) => b.id === id);
  const skull = e.target.closest('.skull-btn');
  if (skull) {
    const bite = find(skull.closest('.cut-row').dataset.biteId);
    if (bite) rateBite(bite, Number(skull.dataset.score));
    return;
  }
  if (e.target.closest('.rename-wrap')) return;
  const rename = e.target.closest('.rename-btn');
  if (rename) {
    const bite = find(rename.dataset.biteId);
    if (bite) startRename(bite);
    return;
  }
  const chop = e.target.closest('.chop-btn, .undo-btn');
  if (chop) {
    renameId = null;
    setChopped(Number(chop.dataset.chore), chop.classList.contains('chop-btn'));
    return;
  }
  const x = e.target.closest('.x-btn');
  if (x) {
    const bite = find(x.dataset.biteId);
    if (bite) placeBite(bite, 'tray', { fromRect: byBite($('cut-plates'), '.plate-chip', bite.id)?.getBoundingClientRect() ?? null, focus: `main:${bite.id}` });
    return;
  }
  const pickable = e.target.closest('.row-main, .plate-chip');
  if (pickable) {
    const bite = find(pickable.dataset.biteId);
    if (bite) selectBite(bite, e.detail === 0);
    return;
  }
  const target = e.target.closest('[data-drop]');
  if (!target || state.selectedId === null) return;
  const bite = find(state.selectedId);
  if (bite) placeBite(bite, target.dataset.drop, { focus: `main:${bite.id}` });
});
$('step-cut').addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || state.busy) return;
  if (drag?.active) {
    endDrag(false);
  } else if (state.selectedId !== null) {
    const keep = state.selectedId;
    state.selectedId = null;
    $('cut-status').textContent = 'Selection cleared.';
    renderCut(`main:${keep}`);
  }
});
// Pointer drag for mouse and pen. Touch uses tap-select then tap-place.
$('step-cut').addEventListener('pointerdown', (e) => {
  if (state.step !== 'cut' || state.busy || e.pointerType === 'touch' || e.button !== 0) return;
  if (e.target.closest('.rename-wrap')) return; // typing in a rename field, not dragging
  const src = e.target.closest('button.row-main, .plate-chip');
  if (!src || src.getAttribute('aria-disabled') === 'true') return; // unrated chores cannot be placed
  const bite = state.bites.find((b) => b.id === src.dataset.biteId);
  if (!bite || bite.rating === null) return;
  const rect = src.getBoundingClientRect();
  drag = {
    biteId: bite.id, el: src, startX: e.clientX, startY: e.clientY,
    offX: e.clientX - rect.left, offY: e.clientY - rect.top, width: rect.width, height: rect.height,
    active: false, ghost: null, over: null,
  };
  document.addEventListener('pointermove', onDragMove);
  document.addEventListener('pointerup', onDragUp);
  document.addEventListener('pointercancel', onDragCancel);
});
function dropTargetAt(x, y) {
  return document.elementFromPoint(x, y)?.closest('#step-cut [data-drop], #step-cut [data-tray-drop]') ?? null;
}
const dropValue = (t) => (t.dataset.drop !== undefined ? t.dataset.drop : 'tray');
function onDragMove(e) {
  if (!drag) return;
  if (!drag.active) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_THRESHOLD) return;
    drag.active = true;
    const ghost = drag.el.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.removeAttribute('aria-label');
    ghost.removeAttribute('data-key');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.tabIndex = -1;
    ghost.style.width = `${drag.width}px`;
    ghost.style.height = `${drag.height}px`;
    document.body.append(ghost);
    drag.ghost = ghost;
    drag.el.classList.add('is-drag-origin');
    // Selecting the dragged chore makes the plates light up as targets.
    const bite = state.bites.find((b) => b.id === drag.biteId);
    if (bite && state.selectedId !== bite.id) { state.selectedId = bite.id; markTargets(true); }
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
// During a drag, only toggle classes: the DOM under the pointer must not be rebuilt.
function markTargets(on) {
  const sel = state.bites.find((b) => b.id === state.selectedId);
  const at = sel ? platePlacement(sel) : null;
  $('cut-plates').classList.toggle('plates--await', on);
  for (const plate of $('cut-plates').querySelectorAll('.plate')) {
    plate.classList.toggle('is-target', on && Number(plate.dataset.plate) !== at);
  }
}
function onDragUp(e) {
  if (!drag) return;
  if (!drag.active) { endDrag(false); return; }
  endDrag(true, dropTargetAt(e.clientX, e.clientY));
}
function onDragCancel() {
  endDrag(false);
}
// Release outside any drop area, Escape or cancel: the chore stays where it came from.
function endDrag(commit, target = null) {
  if (!drag) return;
  const d = drag;
  drag = null;
  document.removeEventListener('pointermove', onDragMove);
  document.removeEventListener('pointerup', onDragUp);
  document.removeEventListener('pointercancel', onDragCancel);
  if (!d.active) return;
  const fromRect = d.ghost.getBoundingClientRect();
  d.ghost.remove();
  d.over?.classList.remove('is-over');
  d.el.classList.remove('is-drag-origin');
  // A drag must not also count as a click that selects a chore.
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);
  const bite = state.bites.find((b) => b.id === d.biteId);
  if (commit && target && bite) {
    if (!placeBite(bite, dropValue(target), { fromRect, focus: null })) {
      state.selectedId = null;
      renderCut(null);
    }
  } else {
    state.selectedId = null;
    renderCut(null);
  }
}
// ---------- The CUT moment ----------
const cutEls = () => ({
  mascot: $('mascot'),
  plates: $('cut-plates'),
  page: document.querySelector('.page'),
  caption: $('cut-caption'),
});
// Run the cut: lock input, get the pick order from the kit, play the animation
// (sound only under reduced motion), then slide into Pick.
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
    justTaken = null;
    await playCutSequence(cutEls(), { reduced: prefersReducedMotion() });
    resetCutSequence(cutEls());
    state.busy = false;
    $('step-cut').classList.remove('is-locked');
    showStep('pick');
  } catch (err) {
    resetCutSequence(cutEls());
    $('step-cut').classList.remove('is-locked');
    showKitError(err);
  }
}
$('cut-btn').addEventListener('click', runCut);
// ---------- Pick ----------
// Shows chores and counts only. No rating, skull or total is read or shown here.
export function turnLine(roommate) {
  return `${roommateName(roommate)}, take a plate`;
}
export function platesLeftText(left) {
  return `${plural(left, 'plate', 'plates')} left`;
}
let justTaken = null; // { plate, roommate } for the settle and tick animations
// Give plate p to order[turn], pass the turn. After the last picker the one plate left goes
// to the cutter (the kit puts the cutter last in order) with a short slide, then the app moves to Own.
// Returns true when a plate was taken.
export function takePlateFor(p) {
  if (state.step !== 'pick' || state.busy) return false;
  const count = plateCount();
  if (!Number.isInteger(p) || p < 0 || p >= count) return false;
  if (state.owner.length !== count) state.owner = Array(count).fill(null);
  if (state.owner[p] !== null) return false;
  const picker = state.order[state.turn];
  // The cutter never picks; the last plate is given below.
  if (picker === undefined || state.turn >= state.order.length - 1) return false;
  state.busy = true;
  // The chosen plate lifts and slides to its owner's chip. The copy starts before the re-render.
  const flight = flyToChip(p, picker, true);
  state.owner[p] = picker;
  state.turn += 1;
  justTaken = { plate: p, roommate: picker };
  const rest = state.owner.reduce((acc, o, i) => (o === null ? [...acc, i] : acc), []);
  const finalPlate = rest.length === 1 && state.turn >= state.order.length - 1 ? rest[0] : null;
  renderPick();
  if (finalPlate === null) {
    flight.then(() => { state.busy = false; });
    $('pick-body').querySelector('.take-btn')?.focus({ preventScroll: true });
    return true;
  }
  deliverLast(finalPlate, flight);
  return true;
}
// The last plate goes to the cutter on its own.
async function deliverLast(plate, firstFlight) {
  await firstFlight;
  const reduced = prefersReducedMotion();
  if (!reduced) await sleep(120);
  const flight = flyToChip(plate, state.cutter, false);
  state.owner[plate] = state.cutter;
  justTaken = { plate, roommate: state.cutter };
  renderPick();
  await flight;
  if (!reduced) await sleep(260);
  state.busy = false;
  showStep('own');
}
function flyToChip(plate, roommate, lift) {
  const body = $('pick-body');
  const plateEl = body.querySelector(`.plate[data-plate="${plate}"]`);
  const chip = body.querySelector(`.queue-chip[data-roommate="${roommate}"]`);
  if (!plateEl || !chip) return Promise.resolve();
  return flyClone(plateEl, chip.getBoundingClientRect(), { lift, duration: lift ? 300 : 280 });
}
$('pick-body').addEventListener('click', (e) => {
  if (state.step !== 'pick') return;
  const btn = e.target.closest('.take-btn');
  const plate = btn ? btn : e.target.closest('.plate:not(.is-taken)');
  if (!plate) return;
  takePlateFor(Number(plate.dataset.plate));
});
// Queue chip text: "B · Picking", "C ✓", "A · Gets the last plate".
function queueChipText(i) {
  const r = state.order[i];
  const letter = ROOMMATE_LETTERS[r];
  const isCutter = i === state.order.length - 1;
  const done = state.owner[state.owner.indexOf(r)] === r && state.owner.includes(r);
  if (done) return `${letter} \u2713`;
  if (isCutter) return `${letter} \u00B7 Gets the last plate`;
  return i === state.turn ? `${letter} \u00B7 Picking` : `${letter} \u00B7 Waiting`;
}
function renderPick() {
  const count = plateCount();
  if (state.owner.length !== count) state.owner = Array(count).fill(null);
  const body = $('pick-body');
  body.replaceChildren();
  const claimed = state.owner.filter((o) => o !== null).length;
  const left = count - claimed;
  const picker = state.order[state.turn] ?? state.cutter;
  setBanner('pick', turnLine(picker), `${claimed} of ${count} plates claimed`);
  // Queue of chips in pick order.
  const queue = el('ol', 'queue');
  queue.setAttribute('aria-label', 'Pick order');
  state.order.forEach((r, i) => {
    const done = state.owner.includes(r);
    const chip = el('li', 'queue-chip', queueChipText(i));
    chip.dataset.roommate = String(r);
    chip.classList.toggle('is-done', done);
    chip.classList.toggle('is-now', !done && i === state.turn && state.turn < state.order.length - 1);
    chip.classList.toggle('is-last', !done && i === state.order.length - 1);
    if (done && justTaken && justTaken.roommate === r) chip.classList.add('is-tick');
    if (chip.classList.contains('is-now')) chip.setAttribute('aria-current', 'step');
    queue.append(chip);
  });
  const plates = el('div', 'plates plates--pick');
  plates.style.setProperty('--plate-count', String(count));
  for (let p = 0; p < count; p++) {
    const label = `Plate ${p + 1}`;
    const bites = state.bites.filter((b) => b.plate === p);
    const wrap = el('section', 'plate-wrap');
    wrap.setAttribute('aria-labelledby', `pick-plate${p}-title`);
    const owner = state.owner[p];
    const plate = el('div', 'plate plate--pick');
    plate.dataset.plate = String(p);
    plate.classList.toggle('is-taken', owner !== null);
    if (owner !== null && justTaken && justTaken.plate === p) plate.classList.add('is-landing');
    const head = el('header', 'plate-head');
    const title = el('h2', undefined, label);
    title.id = `pick-plate${p}-title`;
    head.append(title, el('span', 'plate-count', plural(bites.length, 'chore', 'chores')));
    const list = el('ul', 'plate-list pick-bites');
    for (const bite of bites) list.append(el('li', undefined, biteText(bite)));
    const foot = el('footer', 'plate-foot');
    if (owner === null) {
      const take = button('btn take-btn', `Take ${label}`);
      take.dataset.plate = String(p);
      foot.append(take);
    } else {
      foot.append(el('p', 'pick-taken', `Taken by ${roommateName(owner)}`));
    }
    plate.append(head, list, foot);
    wrap.append(plate);
    plates.append(wrap);
  }
  body.append(queue, plates);
  updateStepCoach({ kind: 'pick', picker: roommateName(picker), left }, $('pick-coach-text'));
}
// ---------- Own ----------
// One card per roommate: their plate, "You picked this", the chores and an "I agree" button.
// Skull totals come from the kit's plateTotals and show on the cutter's card only.
export function skullTotalText(plate, total) {
  return `Plate ${plate + 1}: ${total} ${total === 1 ? 'skull' : 'skulls'}`;
}
function ownProgress() {
  const count = plateCount();
  return `${plural(count, 'plate', 'plates')} owned \u00B7 ${state.agreed.filter(Boolean).length} of ${count} agreed`;
}
export function renderOwn() {
  const count = plateCount();
  if (state.agreed.length !== count) state.agreed = Array(count).fill(false);
  const body = $('own-body');
  body.replaceChildren();
  let totals;
  try {
    totals = plateTotals(state.bites.map((b) => b.rating ?? 0), state.bites.map(platePlacement), count);
  } catch (err) {
    showKitError(err);
    return;
  }
  setBanner('own', 'Check your plate. Agree if it feels fair, then go to next week', ownProgress());
  const cards = el('div', 'plates plates--own');
  cards.style.setProperty('--plate-count', String(count));
  for (let r = 0; r < count; r++) {
    const p = state.owner.indexOf(r);
    if (p < 0) continue;
    const bites = state.bites.filter((b) => platePlacement(b) === p);
    const card = el('section', 'plate-wrap own-card');
    card.dataset.roommate = String(r);
    card.style.setProperty('--i', String(r));
    card.setAttribute('aria-labelledby', `own-card${r}-title`);
    const head = el('header', 'plate-head');
    const title = el('h2', undefined, `${roommateName(r)}: Plate ${p + 1}`);
    title.id = `own-card${r}-title`;
    head.append(title);
    const list = el('ul', 'plate-list own-bites');
    for (const bite of bites) list.append(el('li', undefined, biteText(bite)));
    card.append(head, el('p', 'own-picked', 'You picked this'), list);
    if (r === state.cutter) {
      const sums = el('ul', 'own-totals');
      sums.setAttribute('aria-label', 'Skull totals for the cutter');
      totals.forEach((t, i) => sums.append(el('li', undefined, skullTotalText(i, t))));
      card.append(sums);
      // Envy ghost on the cutter's own card only. The kit decides; this only displays.
      const g = cutterGhost({ totals, owner: state.owner, cutter: state.cutter });
      if (g.show) {
        const slot = el('div', 'envy-ghost-slot envy-ghost-slot--own');
        const ghost = $('envy-ghost-template').content.firstElementChild.cloneNode(true);
        ghost.setAttribute('aria-label', g.label);
        ghost.classList.add('envy-ghost--peek');
        slot.append(ghost);
        card.append(slot);
      }
    }
    const agree = button('btn agree-btn', state.agreed[r] ? 'Agreed' : 'I agree');
    agree.dataset.roommate = String(r);
    agree.disabled = state.agreed[r] === true;
    if (state.agreed[r]) agree.append(makeCheck());
    card.append(agree);
    cards.append(card);
  }
  body.append(cards);
  // Always enabled, whether or not anyone has agreed.
  const actions = el('div', 'result-actions own-actions');
  const next = button('btn', 'Next week');
  next.id = 'next-week';
  actions.append(next);
  body.append(actions);
  updateStepCoach({ kind: 'own' }, $('own-coach-text'));
}
function makeCheck() {
  const check = $('check-template').content.firstElementChild.cloneNode(true);
  check.removeAttribute('id');
  return check;
}
// Next week: the kit picks the next cutter. Everything else for the round is cleared,
// ratings and bite renames included. The edited chore list and n stay the same.
$('own-body').addEventListener('click', (e) => {
  if (!e.target.closest('#next-week') || state.step !== 'own') return;
  try {
    Object.assign(state, nextWeekFields(state));
  } catch (err) {
    showKitError(err);
    return;
  }
  justTaken = null;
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
  btn.append(makeCheck());
  btn.classList.add('is-pressed');
  setText($('progress-own'), ownProgress());
  if (state.agreed.every(Boolean)) celebrate();
});
// ---------- Kit error fallback ----------
// One prepared message. Any kit call that throws ends up here.
function showKitError(err) {
  console.error('Cleaver kit error:', err);
  state.busy = false;
  coachSeq++;
  clearHint();
  $('step-cut').classList.remove('is-locked');
  for (const id of Object.values(STEP_SECTION_IDS)) $(id).hidden = true;
  $('step-error').hidden = false;
  $('step-error').querySelector('h1').focus();
}
$('error-restart').addEventListener('click', resetState);
showStep(START_STEP, { moveFocus: false });
