// Cleaver chores events (design 11.2, R14.1): listeners, keyboard, pointer drag, focus and async sequencing.
// A handler calls a state.js transition, then a render.js function, then moves focus. No fairness maths here.

import { biteText } from './bites.js';
import { REASONS, announce } from './chorelist.js';
import * as st from './state.js';
import { state, ui, plateCount, platePlacement } from './state.js';
import {
  playCutSequence, resetCutSequence, playCutSound, sleep, reducedMotion, attractCoach,
} from './motion.js';
import {
  START_STEP, STEP_SECTION_IDS, HINT_MS, NUDGE_IDLE_MS, NUDGE_REPEAT_MS, NUDGE_MAX, DRAG_THRESHOLD, RATE_FIRST,
} from './data.js';
import { computeStepCoachText, getCoachText, COACH_AUTOFILL_DONE, COACH_AUTOFILL_FEW } from './coach.js';
import { autoFillPlates } from '../../kit/fair.js';
import { canAutoFill, autoFillRatings, autoFillMessage } from './autofill.js';
import { nextPickFocus } from './pickfocus.js';
import {
  $, renderStepLabel, showSections, settleMascot, animateStepIn, stepHeading, roommateName, renderHome as drawHome,
  renderChoreEditor as drawChoreEditor, announceChores, chipName, showChoreError as drawChoreError,
  setText, react, celebrate, showCoachText, coachParts, hintTarget, buildPlates, resetCutView, drawCut,
  setCutStatus, popChoreRows, selectedRect, plateChipRect, flipPlaced, markTargets as drawTargets, cutEls,
  flyToChip, drawPick, ownProgress, drawOwn, markAgreed, showErrorView,
} from './render.js';



// Clear everything and return to the first step.
export function resetState() {
  st.resetState();
  showStep(START_STEP);
}

/**
 * Show one step by name, hide the others, update the label, move the mascot.
 * Focus moves to the new step's h1 unless `moveFocus` is false (first load).
 * `focusTarget` is an optional function returning the element to focus instead of the h1
 * (called after the step is drawn). If it returns nothing, the h1 gets focus.
 */
export function showStep(step, { moveFocus = true, focusTarget = null } = {}) {
  st.setStep(step);
  showSections(step);
  renderStepLabel(step, state.cutter);
  if (step === 'home') { ui.homeChoice = state.n ?? 2; drawHome(ui.homeChoice); renderChoreEditor(); }
  if (step === 'cut') startCut();
  if (step === 'pick') renderPick();
  if (step === 'own') renderOwn();
  settleMascot(step);
  if (step === 'own') celebrate();
  animateStepIn($(STEP_SECTION_IDS[step]));
  if (moveFocus) (focusTarget?.() ?? stepHeading(step))?.focus({ preventScroll: true });
  scheduleHint();
}

// ---------- Who's home ----------


// ---------- Chore list editor (Who's home) ----------
// Validation and list changes live in chorelist.js. Rebuild the list, then run the caller's focus.
function renderChoreEditor(focus = null) {
  drawChoreEditor(state.chores, ui.choreEditing);
  if (focus) focus();
}
function showChoreError(input, errorEl, reason) {
  drawChoreError(input, errorEl, reason);
  announceChores(REASONS[reason]);
}
// Add: Enter in the input or the Add button.
// Remove: the x button. At the minimum it stays focusable and only says why.
// Rename in place: Enter or leaving the field applies it, Escape cancels and restores the old name.
function commitChoreRename(input) {
  const index = Number(input.dataset.index);
  const result = st.renameChoreAt(index, input.value);
  if (result.skipped) return;
  const errorEl = $(`chore-error-${index}`);
  const old = result.old;
  if (!result.ok) {
    showChoreError(input, errorEl, result.reason ?? 'empty');
    return;
  }
  renderChoreEditor(() => chipName(index)?.focus());
  if (result.name !== old) announceChores(announce.renamed(old, result.name));
}
function cancelChoreRename(index) {
  if (!st.cancelChoreEdit(index).ok) return;
  renderChoreEditor(() => chipName(index)?.focus());
}
// Leaving the field applies the name. A failed name keeps the field open with its reason.

// ---------- Coach line (one per step, always prepared text first) ----------
// Prepared text through computeStepCoachText, then the optional AI seam (getCoachText).
function updateStepCoach(ctx, region) {
  showCoachText(computeStepCoachText(ctx), region);
  const seq = ++ui.coachSeq;
  getCoachText(ctx).then((text) => {
    if (seq === ui.coachSeq && text) showCoachText(text, region);
  }).catch(() => { });
}
// ---------- Idle hint ----------
// After a few seconds with no input, the next thing to act on gets a gentle pulse.
function clearHint() {
  clearTimeout(ui.hintTimer);
  clearTimeout(ui.nudgeTimer);
  for (const el of document.querySelectorAll('.is-hint')) el.classList.remove('is-hint');
}
function scheduleHint() {
  clearHint();
  ui.hintTimer = setTimeout(showHint, HINT_MS);
  ui.nudgeCount = 0;
  ui.nudgeTimer = setTimeout(nudgeCoach, NUDGE_IDLE_MS);
}
// Idle coach nudge: after 3s without input the mascot waves and the bubble glows once.
// At most every 10s, at most 3 times, until the next input restarts the count.
function nudgeCoach() {
  if (state.busy || document.hidden) { ui.nudgeTimer = setTimeout(nudgeCoach, NUDGE_IDLE_MS); return; }
  const section = $(STEP_SECTION_IDS[state.step]);
  const region = section?.querySelector('.coach-text');
  if (region) attractCoach(coachParts(region), 'wave');
  if (++ui.nudgeCount < NUDGE_MAX) ui.nudgeTimer = setTimeout(nudgeCoach, NUDGE_REPEAT_MS);
}
function showHint() {
  if (state.busy) { scheduleHint(); return; }
  hintTarget(state)?.classList.add('is-hint');
}

// ---------- Cut: rate, chop and place ----------
// Plate totals come from the kit's plateTotals. Only the cutter sees skulls.
function startRename(bite) {
  st.startRename(bite.id);
  renderCut(`rename-input:${bite.id}`);
  const input = $('cut-list').querySelector('.rename-input');
  input?.select();
}
function endRename(id, focusRename = true) {
  st.endRename();
  renderCut(focusRename ? `rename:${id}` : focusKey());
}
function commitRename(input) {
  const id = input.dataset.biteId;
  const result = st.renameBiteTo(id, input.value);
  if (result.skipped) return;
  if (!result.ok) {
    const error = input.parentElement.querySelector('.rename-error');
    const reason = REASONS[result.reason ?? 'empty'];
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', error.id);
    error.textContent = reason;
    setCutStatus(reason);
    return;
  }
  endRename(id);
  if (result.now !== result.old) setCutStatus(announce.renamed(result.old, result.now));
}
// Leaving the field applies the name, unless the row is being re-rendered under it.
const focusKey = () => document.activeElement?.closest?.('#step-cut [data-key]')?.dataset.key ?? null;
function restoreFocus(key) {
  if (!key) return;
  const target = Array.from($('step-cut').querySelectorAll('[data-key]')).find((n) => n.dataset.key === key);
  if (target && !target.disabled) target.focus({ preventScroll: true });
}
function startCut() {
  st.startCut();
  resetCutView();
  buildPlates();
  renderCut();
}
// Rebuild rows and plates from state. `focus` is a data-key to refocus (default: keep focus where it was).
function renderCut(focus = focusKey()) {
  const drawn = drawCut(state, { renameId: ui.renameId, poppedId: ui.poppedId });
  if (drawn.error) {
    showKitError(drawn.error);
    return;
  }
  updateStepCoach({
    names: state.bites.map((b) => biteText(b)),
    ratings: state.bites.map((b) => b.rating ?? null),
    totals: drawn.totals,
    placedCount: state.bites.filter((b) => platePlacement(b) !== null).length,
  }, $('coach-text'));
  ui.poppedId = null;
  restoreFocus(focus);
}
// Rate: set the rating, then let the skulls pop and fill in order.
function rateBite(bite, score) {
  st.setRating(bite.id, score);
  setCutStatus(`${biteText(bite)} rated ${score} of 5.`);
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
    if (!reducedMotion()) await sleep(220);
  }
  st.setChopped(choreIndex, value);
  state.busy = false;
  renderCut(`chop:${choreIndex}`);
  setCutStatus(value
    ? `${chore} chopped into 2 bites. Rate each bite.`
    : `${chore} restored as one chore. Rate it.`);
  popChoreRows(choreIndex, value);
}
// Select (or clear) a rated chore. A keyboard user lands on the first plate that can take it.
function selectBite(bite, byKeyboard) {
  if (!st.select(bite.id).ok) {
    setCutStatus(`${biteText(bite)}: ${RATE_FIRST}.`);
    return;
  }
  setCutStatus(state.selectedId
    ? `${biteText(bite)} selected. Choose a plate.`
    : `${biteText(bite)} selection cleared.`);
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
  const placed = st.place(bite.id, drop);
  if (!placed.ok) return false;
  const to = placed.to;
  if (!fromRect) fromRect = selectedRect();
  setCutStatus(`${biteText(bite)} moved to ${to === null ? 'the tray' : `Plate ${to + 1}`}.`);
  renderCut(focus ?? `main:${bite.id}`);
  flipPlaced(bite.id, to, fromRect);
  return true;
}
// Pointer drag for mouse and pen. Touch uses tap-select then tap-place.
function dropTargetAt(x, y) {
  return document.elementFromPoint(x, y)?.closest('#step-cut [data-drop], #step-cut [data-tray-drop]') ?? null;
}
const dropValue = (t) => (t.dataset.drop !== undefined ? t.dataset.drop : 'tray');
function onDragMove(e) {
  if (!ui.drag) return;
  if (!ui.drag.active) {
    if (Math.hypot(e.clientX - ui.drag.startX, e.clientY - ui.drag.startY) < DRAG_THRESHOLD) return;
    ui.drag.active = true;
    const ghost = ui.drag.el.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.removeAttribute('aria-label');
    ghost.removeAttribute('data-key');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.tabIndex = -1;
    ghost.style.width = `${ui.drag.width}px`;
    ghost.style.height = `${ui.drag.height}px`;
    document.body.append(ghost);
    ui.drag.ghost = ghost;
    ui.drag.el.classList.add('is-drag-origin');
    // Selecting the dragged chore makes the plates light up as targets.
    const bite = state.bites.find((b) => b.id === ui.drag.biteId);
    if (bite && state.selectedId !== bite.id) { st.setSelected(bite.id); drawTargets(state, true); }
    void ghost.offsetWidth;
    ghost.classList.add('is-lifted');
  }
  e.preventDefault();
  ui.drag.ghost.style.left = `${e.clientX - ui.drag.offX}px`;
  ui.drag.ghost.style.top = `${e.clientY - ui.drag.offY}px`;
  const over = dropTargetAt(e.clientX, e.clientY);
  if (over !== ui.drag.over) {
    ui.drag.over?.classList.remove('is-over');
    over?.classList.add('is-over');
    ui.drag.over = over;
  }
}
function onDragUp(e) {
  if (!ui.drag) return;
  if (!ui.drag.active) { endDrag(false); return; }
  endDrag(true, dropTargetAt(e.clientX, e.clientY));
}
function onDragCancel() {
  endDrag(false);
}
// Release outside any drop area, Escape or cancel: the chore stays where it came from.
function endDrag(commit, target = null) {
  if (!ui.drag) return;
  const d = ui.drag;
  ui.drag = null;
  document.removeEventListener('pointermove', onDragMove);
  document.removeEventListener('pointerup', onDragUp);
  document.removeEventListener('pointercancel', onDragCancel);
  if (!d.active) return;
  const fromRect = d.ghost.getBoundingClientRect();
  d.ghost.remove();
  d.over?.classList.remove('is-over');
  d.el.classList.remove('is-drag-origin');
  // A drag must not also count as a click that selects a chore.
  ui.suppressClick = true;
  setTimeout(() => { ui.suppressClick = false; }, 0);
  const bite = state.bites.find((b) => b.id === d.biteId);
  if (commit && target && bite) {
    if (!placeBite(bite, dropValue(target), { fromRect, focus: null })) {
      st.clearSelection();
      renderCut(null);
    }
  } else {
    st.clearSelection();
    renderCut(null);
  }
}
// Auto-fill plates: the kit places every bite, state stores it, then rows, plates and button redraw.
// Nothing animates, so reduced motion needs no separate path. Focus stays on the button.
function autoFill() {
  if (state.step !== 'cut' || state.busy || !canAutoFill(state.bites)) return;
  st.endRename();
  let totals;
  try {
    totals = st.applyAutoFill(autoFillPlates(autoFillRatings(state.bites), plateCount()));
  } catch (err) {
    showKitError(err);
    return;
  }
  renderCut('autofill');
  setCutStatus(autoFillMessage(totals));
  ui.coachSeq++; // keep the computed coach line (and any late AI text) from replacing this one
  showCoachText(state.bites.length < plateCount() ? COACH_AUTOFILL_FEW : COACH_AUTOFILL_DONE, $('coach-text'));
  $('autofill-btn').focus({ preventScroll: true });
}
// ---------- The CUT moment ----------
// Run the cut: lock input, get the pick order from the kit, play the animation
// (sound only under reduced motion), then slide into Pick.
async function runCut() {
  if (state.step !== 'cut' || state.busy) return;
  if (state.bites.length === 0 || state.bites.some((b) => b.rating == null || platePlacement(b) === null)) return;
  state.busy = true;
  $('cut-btn').disabled = true;
  $('step-cut').classList.add('is-locked');
  if (ui.drag) endDrag(false);
  try {
    st.cut();
    await playCutSequence(cutEls(), { reduced: reducedMotion() });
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
// ---------- Pick ----------
// Give plate p to order[turn], pass the turn. After the last picker the one plate left goes
// to the cutter (the kit puts the cutter last in order) with a short slide, then the app moves to Own.
// Returns true when a plate was taken.
export function takePlateFor(p) {
  const { ok, picker, finalPlate } = st.takePlate(p);
  if (!ok) return false;
  // The chosen plate lifts and slides to its owner's chip. The copy starts before the re-render.
  const flight = flyToChip(p, picker, true);
  renderPick();
  if (finalPlate === null) {
    flight.then(() => { state.busy = false; });
    focusNextPlate();
    return true;
  }
  deliverLast(finalPlate, flight);
  return true;
}
// After a pick and re-render: focus the next untaken plate's Take button, else the Pick h1.
function focusNextPlate() {
  const next = nextPickFocus(state.owner);
  const btn = next === null ? null : $('pick-body').querySelector(`.take-btn[data-plate="${next}"]`);
  (btn ?? stepHeading('pick'))?.focus({ preventScroll: true });
}
// The last plate goes to the cutter on its own.
async function deliverLast(plate, firstFlight) {
  await firstFlight;
  const reduced = reducedMotion();
  if (!reduced) await sleep(120);
  const { cutter } = st.giveLastPlate(plate);
  const flight = flyToChip(plate, cutter, false);
  renderPick();
  await flight;
  if (!reduced) await sleep(260);
  state.busy = false;
  // After the last pick, focus the first enabled "I agree" button (the h1 if there is none).
  showStep('own', { focusTarget: () => $('own-body').querySelector('.agree-btn:not([aria-disabled="true"]):not(:disabled)') });
}
function renderPick() {
  st.syncOwner();
  const { picker, left } = drawPick(state, ui.justTaken);
  updateStepCoach({ kind: 'pick', picker: roommateName(picker), left }, $('pick-coach-text'));
}
// ---------- Own ----------
export function renderOwn() {
  st.syncAgreed();
  const drawn = drawOwn(state);
  if (drawn.error) {
    showKitError(drawn.error);
    return;
  }
  updateStepCoach({ kind: 'own' }, $('own-coach-text'));
}
// Next week: the kit picks the next cutter. Everything else for the round is cleared,
// ratings and bite renames included. The edited chore list and n stay the same.
// ---------- Kit error fallback ----------
// One prepared message. Any kit call that throws ends up here.
function showKitError(err) {
  console.error('Cleaver kit error:', err);
  state.busy = false;
  ui.coachSeq++;
  clearHint();
  showErrorView().focus();
}

// Attach every listener once.
export function bindEvents() {
  $('home-body').addEventListener('click', (e) => {
    const b = e.target.closest('.home-choice');
    if (!b || state.step !== 'home') return;
    if (!st.setHomeChoice(Number(b.dataset.n)).ok) return;
    drawHome(ui.homeChoice);
  });
  $('home-confirm').addEventListener('click', () => {
    if (state.step !== 'home') return;
    st.confirmRoommates();
    showStep('cut');
  });
  $('chore-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.step !== 'home') return;
    const input = $('chore-add-input');
    const errorEl = $('chore-add-error');
    const result = st.addChoreName(input.value);
    if (!result.ok) {
      // At 12 chores the reason is already visible in #chore-add-note, so only announce it.
      if (result.reason !== 'full') {
        errorEl.textContent = REASONS[result.reason];
        input.setAttribute('aria-invalid', 'true');
      }
      announceChores(REASONS[result.reason]);
      return;
    }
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
  $('chore-list').addEventListener('click', (e) => {
    if (state.step !== 'home') return;
    const name = e.target.closest('.chore-chip-name');
    if (name) {
      const i = Number(name.dataset.index);
      st.startChoreEdit(i);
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
    const result = st.removeChoreAt(index);
    if (!result.ok) {
      if (result.reason) announceChores(REASONS[result.reason]);
      return;
    }
    const target = Math.min(index, state.chores.length - 1);
    renderChoreEditor(() => chipName(target)?.focus());
    announceChores(announce.removed(result.removed, state.chores.length));
  });
  $('chore-list').addEventListener('keydown', (e) => {
    const input = e.target.closest('.chore-name');
    if (!input) return;
    if (e.key === 'Enter') { e.preventDefault(); commitChoreRename(input); }
    else if (e.key === 'Escape') { e.preventDefault(); cancelChoreRename(Number(input.dataset.index)); }
  });
  $('chore-list').addEventListener('focusout', (e) => {
    const input = e.target.closest?.('.chore-name');
    if (!input || !input.isConnected) return;
    commitChoreRename(input);
  });
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
    document.addEventListener(ev, scheduleHint, { capture: true, passive: true });
  }
  $('cut-list').addEventListener('keydown', (e) => {
    const input = e.target.closest('.rename-input');
    if (!input) return;
    if (e.key === 'Enter') { e.preventDefault(); commitRename(input); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endRename(input.dataset.biteId); }
  });
  $('cut-list').addEventListener('focusout', (e) => {
    const input = e.target.closest?.('.rename-input');
    if (!input || !input.isConnected || ui.renameId !== input.dataset.biteId) return;
    commitRename(input);
  });
  $('step-cut').addEventListener('click', (e) => {
    if (state.step !== 'cut' || state.busy || ui.suppressClick) return;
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
      st.endRename();
      setChopped(Number(chop.dataset.chore), chop.classList.contains('chop-btn'));
      return;
    }
    const x = e.target.closest('.x-btn');
    if (x) {
      const bite = find(x.dataset.biteId);
      if (bite) placeBite(bite, 'tray', { fromRect: plateChipRect(bite.id), focus: `main:${bite.id}` });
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
    if (ui.drag?.active) {
      endDrag(false);
    } else if (state.selectedId !== null) {
      const keep = state.selectedId;
      st.clearSelection();
      setCutStatus('Selection cleared.');
      renderCut(`main:${keep}`);
    }
  });
  $('step-cut').addEventListener('pointerdown', (e) => {
    if (state.step !== 'cut' || state.busy || e.pointerType === 'touch' || e.button !== 0) return;
    if (e.target.closest('.rename-wrap')) return; // typing in a rename field, not dragging
    const src = e.target.closest('button.row-main, .plate-chip');
    if (!src || src.getAttribute('aria-disabled') === 'true') return; // unrated chores cannot be placed
    const bite = state.bites.find((b) => b.id === src.dataset.biteId);
    if (!bite || bite.rating === null) return;
    const rect = src.getBoundingClientRect();
    ui.drag = {
      biteId: bite.id, el: src, startX: e.clientX, startY: e.clientY,
      offX: e.clientX - rect.left, offY: e.clientY - rect.top, width: rect.width, height: rect.height,
      active: false, ghost: null, over: null,
    };
    document.addEventListener('pointermove', onDragMove);
    document.addEventListener('pointerup', onDragUp);
    document.addEventListener('pointercancel', onDragCancel);
  });
  $('cut-btn').addEventListener('click', runCut);
  $('autofill-btn').addEventListener('click', autoFill);
  $('pick-body').addEventListener('click', (e) => {
    if (state.step !== 'pick') return;
    const btn = e.target.closest('.take-btn');
    const plate = btn ? btn : e.target.closest('.plate:not(.is-taken)');
    if (!plate) return;
    takePlateFor(Number(plate.dataset.plate));
  });
  $('own-body').addEventListener('click', (e) => {
    if (!e.target.closest('#next-week') || state.step !== 'own') return;
    try {
      st.nextWeek();
    } catch (err) {
      showKitError(err);
      return;
    }
    showStep('cut');
  });
  $('own-body').addEventListener('click', (e) => {
    const btn = e.target.closest('.agree-btn');
    if (!btn || state.step !== 'own') return;
    const r = Number(btn.dataset.roommate);
    const result = st.agree(r);
    if (!result.ok) return;
    markAgreed(btn);
    setText($('progress-own'), ownProgress(state));
    if (result.all) celebrate();
  });
  $('error-restart').addEventListener('click', resetState);
}

// Draw the current step without moving focus (first load).
export function renderAll() {
  showStep(state.step, { moveFocus: false });
}
