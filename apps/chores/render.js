// Chores app rendering (design 11.2, R14.1, R14.5). Builds and updates DOM from the state it is given.
// It never assigns to state or ui, never adds listeners and never calls focus().
// Where a draw also needs a focus, the caller does it (events.js, or app.js until the split lands).
// Per-node data (shown plate total, count animation frame) lives on the element, not in module state.

import { plateTotals } from '../../kit/fair.js';
import { biteText, biteRowLines } from './bites.js';
import { REASONS, MIN_CHORES, MAX_CHORES } from './chorelist.js';
import { plateCount, platePlacement, cutBlocker } from './state.js';
import { cutterGhost } from './ghost.js';
import {
  resetCutSequence, reducedMotion, flipFrom, popIn, flyClone, attractCoach,
} from './motion.js';
import {
  STEP_SECTION_IDS, STEP_SLOT_KEYS, MASCOT_LABEL_READY, ROOMMATE_LETTERS,
  SCORES, SKULL_LEGEND, SCORE_MEANINGS, RATE_FIRST, SKULL_PATH, SVG_NS, CUT_REASONS, AUTOFILL_REASONS,
} from './data.js';
import { canAutoFill } from './autofill.js';
import { computeHomeCoachText } from './coach.js';

export const $ = (id) => document.getElementById(id);

// ---------- Step shell ----------
// Header label: who cuts this round. The numbered "Step N" lives in each step's banner.
export function stepLabel(step, cutter) {
  if (step === 'home') return 'Setup';
  return `Roommate ${ROOMMATE_LETTERS[cutter] ?? 'A'} is the cutter`;
}
export function renderStepLabel(step, cutter) {
  $('step-pill').textContent = stepLabel(step, cutter);
}

// One mascot instance, moved into the active step's slot.
export function setMascotLabel(text) {
  $('mascot').setAttribute('aria-label', text);
}

export function moveMascotToStep(step) {
  const slot = document.querySelector(`[data-mascot-slot="${STEP_SLOT_KEYS[step]}"]`);
  const mascot = $('mascot');
  if (slot && mascot.parentElement !== slot) slot.appendChild(mascot);
}

// Show one step's section, hide the others, and hide the error panel.
export function showSections(step) {
  for (const [name, id] of Object.entries(STEP_SECTION_IDS)) {
    const section = $(id);
    if (section) section.hidden = name !== step;
  }
  $('step-error').hidden = true;
}

// Mascot at rest in the new step's slot.
export function settleMascot(step) {
  moveMascotToStep(step);
  $('mascot').dataset.mood = 'ready';
  setMascotLabel(MASCOT_LABEL_READY);
}

// Step change motion: banner, body and coach dock slide in (CSS keyed on .is-in).
export function animateStepIn(section) {
  if (!section) return;
  section.classList.remove('is-in');
  if (reducedMotion()) return;
  void section.offsetWidth;
  section.classList.add('is-in');
}

// The h1 of a step, for the caller to focus.
export function stepHeading(step) {
  return $(STEP_SECTION_IDS[step])?.querySelector('h1') ?? null;
}

// ---------- Who's home ----------
export function roommateName(i) {
  return `Roommate ${ROOMMATE_LETTERS[i]}`;
}

export function renderHome(homeChoice) {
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

// ---------- Chore list editor ----------
export function announceChores(text) {
  const live = $('chore-status');
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 30);
}
// Rebuild the list from `chores` and set the limit notes and disabled states.
// Each chore is a chip: its name (a button that opens an inline rename field) and an x to remove it.
export function renderChoreEditor(chores, editing) {
  const list = $('chore-list');
  list.replaceChildren();
  const atMin = chores.length <= MIN_CHORES;
  const atMax = chores.length >= MAX_CHORES;
  chores.forEach((name, i) => {
    const li = document.createElement('li');
    li.className = 'chore-row';
    let field;
    if (i === editing) {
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
}
export const chipName = (i) => $('chore-list').querySelector(`.chore-chip-name[data-index="${i}"]`);
// Mark the field invalid and show the reason. Announcing it is the caller's job (announceChores).
export function showChoreError(input, errorEl, reason) {
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', errorEl.id);
  errorEl.textContent = REASONS[reason];
}
export function clearChoreError(input, errorEl) {
  input.removeAttribute('aria-invalid');
  input.removeAttribute('aria-describedby');
  errorEl.textContent = '';
}

// ---------- Shared helpers ----------
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// Duration tokens come from the CSS.
export function tokenMs(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return parseFloat(v) || fallback;
}
// Replace text and play a short swap animation when it changed (opacity and a small translate).
export function setText(el, text) {
  if (!el || el.textContent === text) return;
  el.textContent = text;
  if (reducedMotion()) return;
  el.classList.remove('is-swap');
  void el.offsetWidth;
  el.classList.add('is-swap');
}
// Stage banner: instruction (the h1) and progress line.
export function setBanner(step, instruction, progress) {
  setText($(`title-${step}`), instruction);
  setText($(`progress-${step}`), progress);
}
// Mascot reactions: a CSS animation class that is removed when it ends.
export function react(cls, ms) {
  const m = $('mascot');
  if (!m || reducedMotion()) return;
  m.classList.remove(cls);
  void m.getBoundingClientRect();
  m.classList.add(cls);
  setTimeout(() => m.classList.remove(cls), ms);
}
export function celebrate() {
  $('mascot').dataset.mood = 'proud';
  setMascotLabel('Cleaver knife mascot looking proud');
  react('mascot--proud', 600);
}

// Count a plate total from its shown value to a new one. Reduced motion writes the end value at once.
// The running frame id is kept on the element (data-frame).
export function stopCount(el) {
  const id = el.dataset.frame;
  if (id !== undefined) cancelAnimationFrame(Number(id));
  delete el.dataset.frame;
}
export function countTo(el, from, to, ms) {
  stopCount(el);
  if (from === to || ms <= 0 || reducedMotion()) {
    el.textContent = String(to);
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = String(Math.round(from + (to - from) * eased));
    if (t < 1) el.dataset.frame = String(requestAnimationFrame(step));
    else delete el.dataset.frame;
  };
  el.dataset.frame = String(requestAnimationFrame(step));
}

// ---------- Coach line ----------
// Crossfade: write into the hidden layer, then swap the live class (opacity only).
export function showCoachText(text, region = $('coach-text')) {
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
export function coachParts(region) {
  const dock = region.closest('.dock');
  return { coach: region.closest('.coach'), mascot: dock?.querySelector('.mascot') ?? null };
}

// ---------- Idle hint ----------
export const byBite = (root, selector, id) => Array.from(root.querySelectorAll(selector))
  .find((el) => el.dataset.biteId === id) ?? null;
// The element that should get the gentle pulse, or null.
export function hintTarget(s) {
  if (s.step === 'home') return $('home-confirm');
  if (s.step === 'pick') return $('pick-body').querySelector('.take-btn');
  if (s.step === 'own') return $('next-week');
  if (s.step !== 'cut') return null;
  const root = $('step-cut');
  const unrated = s.bites.find((b) => b.rating === null);
  if (unrated) return byBite(root, '.cut-row', unrated.id)?.querySelector('.skull-group') ?? null;
  const sel = s.bites.find((b) => b.id === s.selectedId);
  if (sel) {
    const p = Array.from({ length: plateCount() }, (_, i) => i).find((i) => i !== platePlacement(sel));
    return root.querySelector(`.plate[data-plate="${p}"]`);
  }
  const unplaced = s.bites.find((b) => platePlacement(b) === null);
  if (unplaced) return byBite(root, '.row-main', unplaced.id);
  if (!$('cut-btn').disabled) return $('cut-btn');
  const empty = Array.from({ length: plateCount() }, (_, i) => i)
    .find((i) => !s.bites.some((b) => platePlacement(b) === i));
  return empty === undefined ? null : root.querySelector(`.plate[data-plate="${empty}"]`);
}

// ---------- Cut: element builders ----------
export function skullIcon(cls = '') {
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
export const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
export const button = (cls, text, key) => {
  const b = el('button', cls, text);
  b.type = 'button';
  if (key) b.dataset.key = key;
  return b;
};
function makeSkullRow(bite, poppedId) {
  const group = el('div', 'skull-group');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', `${biteText(bite)} rating`);
  if (poppedId === bite.id) group.classList.add('is-popping');
  for (const score of SCORES) {
    const b = button('skull-btn', undefined, `skull:${bite.id}:${score}`);
    b.dataset.score = String(score);
    b.style.setProperty('--i', String(score - 1));
    const label = `Rate ${biteText(bite)} ${score} of 5, ${SCORE_MEANINGS[score]}`;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.setAttribute('aria-pressed', String(score === bite.rating));
    b.classList.toggle('is-filled', bite.rating !== null && score <= bite.rating);
    b.append(skullIcon());
    group.append(b);
  }
  return group;
}
// Bite rename field. Only the bites of a chopped chore can be renamed (rules live in bites.js).
function renameField(s, bite) {
  const wrap = el('span', 'rename-wrap');
  const input = el('input', 'chore-input rename-input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.value = bite.label;
  input.dataset.key = `rename-input:${bite.id}`;
  input.dataset.biteId = bite.id;
  input.setAttribute('aria-label', `New name for ${biteText(bite)}`);
  const error = el('span', 'chore-note rename-error');
  error.id = `rename-error-${s.bites.indexOf(bite)}`;
  wrap.append(input, error);
  return wrap;
}
// view: { renameId, poppedId }
function makeRow(s, view, bite, index, nextUnratedId) {
  const choreIndex = s.chores.indexOf(bite.chore);
  const unrated = bite.rating === null;
  const where = platePlacement(bite);
  const selected = s.selectedId === bite.id;
  const row = el('li', 'cut-row');
  row.dataset.biteId = bite.id;
  row.dataset.chore = String(choreIndex);
  row.classList.toggle('is-todo', unrated);
  row.classList.toggle('is-next', bite.id === nextUnratedId);
  row.classList.toggle('is-placed', where !== null);
  row.classList.toggle('is-selected', selected);
  // Two lines from the fields: the parent chore (only for a chopped chore) above the bite's own label.
  const chopped = s.chopped[choreIndex] === true;
  const lines = biteRowLines(bite, chopped);
  const renaming = view.renameId === bite.id;
  const num = el('span', 'row-num', unrated ? String(index + 1) : '\u2713');
  num.setAttribute('aria-hidden', 'true');
  const text = el('span', 'row-text');
  if (lines.parent) {
    const parent = el('span', 'row-chore', lines.parent);
    parent.setAttribute('aria-hidden', 'true');
    text.append(parent);
  }
  text.append(
    renaming ? renameField(s, bite) : el('span', 'row-name', lines.main),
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
  tools.append(makeSkullRow(bite, view.poppedId), actions, x);
  row.append(main, tools);
  return row;
}
function makeChip(s, bite) {
  const selected = s.selectedId === bite.id;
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
// Build the N plate shells once per cut. Contents come from drawCut.
// Each total element carries its shown value in data-shown (absent means 0).
export function buildPlates() {
  const count = plateCount();
  const container = $('cut-plates');
  for (const n of container.querySelectorAll('.plate-total strong')) stopCount(n);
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

// Cut step back to rest: clear status, unlock, reset the cut animation.
export function resetCutView() {
  $('cut-status').textContent = '';
  $('step-cut').classList.remove('is-locked');
  resetCutSequence(cutEls());
}

// Rebuild rows and plates from `s`. view: { renameId, poppedId }.
// Returns { totals } or { error } when the kit rejects the input. The caller runs the coach line,
// clears poppedId and restores focus.
export function drawCut(s, view) {
  const count = plateCount();
  if ($('cut-plates').children.length !== count) buildPlates();
  $('skull-legend').textContent = SKULL_LEGEND;
  const list = $('cut-list');
  list.replaceChildren();
  list.style.setProperty('--rows', String(Math.ceil(s.bites.length / 2)));
  const nextUnrated = s.bites.find((b) => b.rating === null)?.id ?? null;
  s.bites.forEach((bite, i) => list.append(makeRow(s, view, bite, i, nextUnrated)));
  const chipBoxes = Array.from({ length: count }, (_, p) => $(`plate-${p}`));
  for (const box of chipBoxes) box.replaceChildren();
  const placed = Array(count).fill(0);
  let inTray = 0;
  for (const bite of s.bites) {
    const p = platePlacement(bite);
    if (p === null) inTray++;
    else { chipBoxes[p].append(makeChip(s, bite)); placed[p]++; }
  }
  let totals;
  try {
    totals = plateTotals(s.bites.map((b) => b.rating ?? 0), s.bites.map(platePlacement), count);
  } catch (err) {
    return { error: err };
  }
  const sel = s.bites.find((b) => b.id === s.selectedId) ?? null;
  const selAt = sel ? platePlacement(sel) : null;
  for (let p = 0; p < count; p++) {
    const plate = $('cut-plates').querySelector(`.plate[data-plate="${p}"]`);
    const countEl = $(`plate${p}-total`);
    const shown = Number(countEl.dataset.shown ?? 0);
    const changed = shown !== totals[p];
    countTo(countEl, shown, totals[p], tokenMs('--duration-base', 240));
    countEl.dataset.shown = String(totals[p]);
    if (changed && !reducedMotion()) {
      const box = countEl.parentElement;
      box.classList.remove('is-bump');
      void box.offsetWidth;
      box.classList.add('is-bump');
    }
    const target = sel !== null && selAt !== p && !s.busy;
    plate.classList.toggle('is-target', target);
    plate.classList.toggle('is-source', sel !== null && selAt === p);
    plate.classList.toggle('is-empty', placed[p] === 0);
    const btn = plate.querySelector('.place-btn');
    btn.disabled = !target;
  }
  $('cut-plates').classList.toggle('plates--await', sel !== null);
  // Banner: one instruction and one progress line.
  const total = s.bites.length;
  const rated = s.bites.filter((b) => b.rating !== null).length;
  const placedN = total - inTray;
  const blocker = cutBlocker(s.bites, inTray, placed);
  let instruction;
  if (rated < total) instruction = 'Rate every chore with 1 to 5 skulls';
  else if (sel) instruction = `Tap a plate for ${biteText(sel)}`;
  else if (inTray > 0) instruction = 'Tap a chore, then tap a plate';
  else if (blocker === 'emptyPlate') instruction = 'Every plate needs a chore. Move one over';
  else instruction = 'Balanced? Press CUT';
  setBanner('cut', instruction, `${rated} of ${total} rated \u00B7 ${placedN} of ${total} placed`);
  $('cut-btn').disabled = s.busy || blocker !== null;
  $('cut-caption').textContent = CUT_REASONS[blocker ?? 'ready'];
  $('cut-btn').classList.toggle('is-ready', blocker === null);
  renderAutoFill(canAutoFill(s.bites) && !s.busy);
  return { totals };
}

// Auto-fill plates button: aria-disabled (still focusable) with its reason text, from canAutoFill.
export function renderAutoFill(canFill) {
  const btn = $('autofill-btn');
  if (canFill) btn.removeAttribute('aria-disabled');
  else btn.setAttribute('aria-disabled', 'true');
  btn.setAttribute('aria-describedby', 'autofill-caption');
  $('autofill-caption').textContent = canFill ? AUTOFILL_REASONS.ready : AUTOFILL_REASONS.blocked;
}

export function setCutStatus(text) {
  $('cut-status').textContent = text;
}

// Pop the rows of a chore that was just chopped or restored.
export function popChoreRows(choreIndex, chopped) {
  const rows = Array.from($('cut-list').querySelectorAll('.cut-row')).filter((r) => r.dataset.chore === String(choreIndex));
  if (chopped && rows.length === 2) {
    popIn(rows[0], { from: 'translateY(26px) scale(0.96)', duration: 320 });
    popIn(rows[1], { from: 'translateY(-26px) scale(0.96)', duration: 320 });
  } else {
    rows.forEach((r) => popIn(r, { from: 'scale(0.96)', duration: 240 }));
  }
}

// Where the selected chore sits now (its chip, or the focused one), for the placement FLIP. Reads DOM only.
export function selectedRect() {
  const picked = Array.from($('step-cut').querySelectorAll('.is-selected[data-bite-id]'));
  const active = document.activeElement?.closest?.('[data-bite-id]');
  return (picked.includes(active) ? active : picked[0])?.getBoundingClientRect() ?? null;
}
export function plateChipRect(biteId) {
  return byBite($('cut-plates'), '.plate-chip', biteId)?.getBoundingClientRect() ?? null;
}
// Slide the placed chore from where it was to where it is now. `to` is null for the tray.
export function flipPlaced(biteId, to, fromRect) {
  const dest = to === null
    ? byBite($('cut-list'), '.row-main', biteId)
    : byBite($('cut-plates'), '.plate-chip', biteId);
  flipFrom(dest, fromRect);
}

// During a drag, only toggle classes: the DOM under the pointer must not be rebuilt.
export function markTargets(s, on) {
  const sel = s.bites.find((b) => b.id === s.selectedId);
  const at = sel ? platePlacement(sel) : null;
  $('cut-plates').classList.toggle('plates--await', on);
  for (const plate of $('cut-plates').querySelectorAll('.plate')) {
    plate.classList.toggle('is-target', on && Number(plate.dataset.plate) !== at);
  }
}

export const cutEls = () => ({
  mascot: $('mascot'),
  plates: $('cut-plates'),
  page: document.querySelector('.page'),
  caption: $('cut-caption'),
});

// ---------- Pick ----------
export function turnLine(roommate) {
  return `${roommateName(roommate)}, take a plate`;
}
export function platesLeftText(left) {
  return `${plural(left, 'plate', 'plates')} left`;
}
export function flyToChip(plate, roommate, lift) {
  const body = $('pick-body');
  const plateEl = body.querySelector(`.plate[data-plate="${plate}"]`);
  const chip = body.querySelector(`.queue-chip[data-roommate="${roommate}"]`);
  if (!plateEl || !chip) return Promise.resolve();
  return flyClone(plateEl, chip.getBoundingClientRect(), { lift, duration: lift ? 300 : 280 });
}
// Queue chip text: "B · Picking", "C ✓", "A · Gets the last plate".
function queueChipText(s, i) {
  const r = s.order[i];
  const letter = ROOMMATE_LETTERS[r];
  const isCutter = i === s.order.length - 1;
  const done = s.owner[s.owner.indexOf(r)] === r && s.owner.includes(r);
  if (done) return `${letter} \u2713`;
  if (isCutter) return `${letter} \u00B7 Gets the last plate`;
  return i === s.turn ? `${letter} \u00B7 Picking` : `${letter} \u00B7 Waiting`;
}
// Shows chores and counts only. No rating, skull or total is read or shown here.
// The caller has already synced s.owner. Returns { picker, left } for the coach line.
export function drawPick(s, justTaken) {
  const count = plateCount();
  const body = $('pick-body');
  body.replaceChildren();
  const claimed = s.owner.filter((o) => o !== null).length;
  const left = count - claimed;
  const picker = s.order[s.turn] ?? s.cutter;
  setBanner('pick', turnLine(picker), `${claimed} of ${count} plates claimed`);
  // Queue of chips in pick order.
  const queue = el('ol', 'queue');
  queue.setAttribute('aria-label', 'Pick order');
  s.order.forEach((r, i) => {
    const done = s.owner.includes(r);
    const chip = el('li', 'queue-chip', queueChipText(s, i));
    chip.dataset.roommate = String(r);
    chip.classList.toggle('is-done', done);
    chip.classList.toggle('is-now', !done && i === s.turn && s.turn < s.order.length - 1);
    chip.classList.toggle('is-last', !done && i === s.order.length - 1);
    if (done && justTaken && justTaken.roommate === r) chip.classList.add('is-tick');
    if (chip.classList.contains('is-now')) chip.setAttribute('aria-current', 'step');
    queue.append(chip);
  });
  const plates = el('div', 'plates plates--pick');
  plates.style.setProperty('--plate-count', String(count));
  for (let p = 0; p < count; p++) {
    const label = `Plate ${p + 1}`;
    const bites = s.bites.filter((b) => b.plate === p);
    const wrap = el('section', 'plate-wrap');
    wrap.setAttribute('aria-labelledby', `pick-plate${p}-title`);
    const owner = s.owner[p];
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
  return { picker, left };
}

// ---------- Own ----------
// Skull totals come from the kit's plateTotals and show on the cutter's card only.
export function skullTotalText(plate, total) {
  return `Plate ${plate + 1}: ${total} ${total === 1 ? 'skull' : 'skulls'}`;
}
export function ownProgress(s) {
  const count = plateCount();
  return `${plural(count, 'plate', 'plates')} owned \u00B7 ${s.agreed.filter(Boolean).length} of ${count} agreed`;
}
export function makeCheck() {
  const check = $('check-template').content.firstElementChild.cloneNode(true);
  check.removeAttribute('id');
  return check;
}
// One card per roommate: their plate, "You picked this", the chores and an "I agree" button.
// The caller has already synced s.agreed. Returns {} or { error } when the kit rejects the input.
export function drawOwn(s) {
  const count = plateCount();
  const body = $('own-body');
  body.replaceChildren();
  let totals;
  try {
    totals = plateTotals(s.bites.map((b) => b.rating ?? 0), s.bites.map(platePlacement), count);
  } catch (err) {
    return { error: err };
  }
  setBanner('own', 'Check your plate. Agree if it feels fair, then go to next week', ownProgress(s));
  const cards = el('div', 'plates plates--own');
  cards.style.setProperty('--plate-count', String(count));
  for (let r = 0; r < count; r++) {
    const p = s.owner.indexOf(r);
    if (p < 0) continue;
    const bites = s.bites.filter((b) => platePlacement(b) === p);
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
    if (r === s.cutter) {
      const sums = el('ul', 'own-totals');
      sums.setAttribute('aria-label', 'Skull totals for the cutter');
      totals.forEach((t, i) => sums.append(el('li', undefined, skullTotalText(i, t))));
      card.append(sums);
      // Envy ghost on the cutter's own card only. The kit decides; this only displays.
      const g = cutterGhost({ totals, owner: s.owner, cutter: s.cutter });
      if (g.show) {
        const slot = el('div', 'envy-ghost-slot envy-ghost-slot--own');
        const ghost = $('envy-ghost-template').content.firstElementChild.cloneNode(true);
        ghost.setAttribute('aria-label', g.label);
        ghost.classList.add('envy-ghost--peek');
        slot.append(ghost);
        card.append(slot);
      }
    }
    const agree = button('btn agree-btn', s.agreed[r] ? 'Agreed' : 'I agree');
    agree.dataset.roommate = String(r);
    agree.disabled = s.agreed[r] === true;
    if (s.agreed[r]) agree.append(makeCheck());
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
  return {};
}
// One roommate pressed "I agree".
export function markAgreed(btn) {
  btn.disabled = true;
  btn.textContent = 'Agreed';
  btn.append(makeCheck());
  btn.classList.add('is-pressed');
}

// ---------- Kit error fallback ----------
// Show the one prepared message. Returns the heading for the caller to focus.
export function showErrorView() {
  $('step-cut').classList.remove('is-locked');
  for (const id of Object.values(STEP_SECTION_IDS)) $(id).hidden = true;
  $('step-error').hidden = false;
  return $('step-error').querySelector('h1');
}
