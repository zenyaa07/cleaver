// Chores app state and transitions (design 11.2, R14.1). No DOM, no timers, no browser access.
// Every transition changes `state` (or `ui`) and returns a plain result. Fairness maths stays in /kit.
import { pickOrder, plateTotals } from '../../kit/fair.js';
import { buildBites, biteText, renameBite } from './bites.js';
import { addChore, removeChore, renameChore } from './chorelist.js';
import { freshState, nextWeekFields } from './round.js';
import { START_STEP, STEP_SECTION_IDS, HOME_CHOICES } from './data.js';

export function initialState() {
  return freshState(START_STEP);
}

// In memory only. Reload returns to the first step.
export const state = initialState();

// UI-only values that are not part of a round: selections, ordering tokens, timer handles and drag
// sessions owned by events.js. Plain fields only; nothing here starts a timer.
export const ui = {
  homeChoice: 2,        // roommate count held until Confirm
  choreEditing: null,   // index of the chore chip being renamed
  renameId: null,       // id of the bite being renamed
  poppedId: null,       // the row whose skulls just changed
  justTaken: null,      // { plate, roommate } for the settle and tick animations
  coachSeq: 0,          // async ordering token for the coach line
  hintTimer: null,      // handle owned by events.js
  nudgeTimer: null,     // handle owned by events.js
  nudgeCount: 0,
  drag: null,           // pointer drag session
  suppressClick: false,
};

// Rebuild state.bites from state.chores and state.chopped, keeping unchanged bites' ratings, plates and labels.
export function rebuildBites() {
  state.bites = buildBites(state.chores, state.chopped, state.bites);
}

// Plate 0..n-1 (shown as "Plate 1".."Plate N"). Before Who's home is confirmed n is null, so it falls back to 2.
export const plateCount = () => (Number.isInteger(state.n) && state.n >= 1 ? state.n : 2);
// A bite's plate index, or null when it is not placed (or points past the current plate count).
export const platePlacement = (bite) => (
  Number.isInteger(bite.plate) && bite.plate >= 0 && bite.plate < plateCount() ? bite.plate : null
);

// Cut button rule: enabled only when every bite is rated and placed and no plate is empty.
export function cutBlocker(bites, inTray, placed) {
  if (bites.length === 0 || bites.some((b) => b.rating == null)) return 'unrated';
  if (inTray > 0) return 'unplaced';
  if (placed.some((c) => c === 0)) return 'emptyPlate';
  return null;
}

// Clear everything and return to the first step (the caller shows the step).
export function resetState() {
  Object.assign(state, initialState());
}

export function setStep(step) {
  if (!STEP_SECTION_IDS[step]) throw new Error(`Unknown step: ${step}`);
  state.step = step;
}

// ---------- Who's home ----------
export function setHomeChoice(n) {
  if (!HOME_CHOICES.includes(n)) return { ok: false };
  ui.homeChoice = n;
  return { ok: true, n };
}

export function confirmRoommates() {
  state.n = ui.homeChoice;
  state.cutter = 0;
  return { ok: true, n: state.n };
}

// ---------- Chore list ----------
export function addChoreName(value) {
  const result = addChore(state.chores, value);
  if (!result.ok) return result;
  state.chores = result.chores;
  state.chopped = [...state.chopped, false];
  return result;
}

export function startChoreEdit(index) {
  ui.choreEditing = index;
}

export function cancelChoreEdit(index) {
  if (ui.choreEditing !== index) return { ok: false, skipped: true };
  ui.choreEditing = null;
  return { ok: true };
}

export function removeChoreAt(index) {
  const result = removeChore(state.chores, index);
  if (!result.ok) return result;
  state.chores = result.chores;
  state.chopped = state.chopped.filter((_, i) => i !== index);
  ui.choreEditing = null;
  return result;
}

// Returns { ok, reason, name, old }, or { skipped: true } when no edit is open on that chip.
export function renameChoreAt(index, value) {
  if (ui.choreEditing !== index || state.step !== 'home') return { ok: false, skipped: true };
  const old = state.chores[index];
  const result = renameChore(state.chores, index, value);
  if (!result.ok) return { ...result, old };
  state.chores = result.chores;
  ui.choreEditing = null;
  return { ...result, old };
}

// ---------- Cut: rate, chop, place ----------
export function startCut() {
  if (state.bites.length === 0) rebuildBites();
  ui.renameId = null;
  state.busy = false;
  ui.poppedId = null;
}

export function setRating(id, score) {
  const bite = state.bites.find((b) => b.id === id);
  if (!bite) return { ok: false };
  bite.rating = score;
  ui.poppedId = id;
  return { ok: true, bite };
}

// Chop (value true) or Undo (value false). Returns { ok: false } when nothing changes.
export function setChopped(choreIndex, value) {
  if (!state.chores[choreIndex] || state.chopped[choreIndex] === value) return { ok: false };
  state.chopped[choreIndex] = value;
  rebuildBites();
  if (state.selectedId !== null && !state.bites.some((b) => b.id === state.selectedId)) state.selectedId = null;
  return { ok: true, chore: state.chores[choreIndex] };
}

// Select (or clear) a rated bite. An unrated bite is refused.
export function select(id) {
  const bite = state.bites.find((b) => b.id === id);
  if (!bite) return { ok: false };
  if (bite.rating === null) return { ok: false, reason: 'unrated', bite };
  state.selectedId = state.selectedId === bite.id ? null : bite.id;
  return { ok: true, bite, selectedId: state.selectedId };
}

export function clearSelection() {
  state.selectedId = null;
}

export function setSelected(id) {
  state.selectedId = id;
}

// The one placement path. `drop` is 'tray' or a plate index (number or string).
export function place(id, drop) {
  const bite = state.bites.find((b) => b.id === id);
  if (!bite) return { ok: false };
  const to = drop === 'tray' ? null : Number(drop);
  if (to !== null && !(Number.isInteger(to) && to >= 0 && to < plateCount())) return { ok: false };
  if (platePlacement(bite) === to) return { ok: false };
  bite.plate = to;
  state.selectedId = null;
  return { ok: true, bite, to };
}

// Assign plates from the kit's autoFillPlates result (one plate index per bite, list order), clear the
// selection and return the plate totals from the kit's plateTotals.
export function applyAutoFill(plateOf) {
  state.bites.forEach((bite, i) => { bite.plate = plateOf[i]; });
  state.selectedId = null;
  return plateTotals(state.bites.map((b) => b.rating), plateOf, plateCount());
}
// ---------- Bite rename ----------
export function startRename(id) {
  ui.renameId = id;
}

export function endRename() {
  ui.renameId = null;
}

// Returns { ok, reason, old, now }, or { skipped: true } when that bite is not being renamed.
export function renameBiteTo(id, value) {
  const bite = state.bites.find((b) => b.id === id);
  if (!bite || ui.renameId !== id) return { ok: false, skipped: true };
  const old = biteText(bite);
  const result = renameBite(state.bites, id, value);
  if (!result.ok) return { ok: false, reason: result.reason, old };
  state.bites = result.bites;
  return { ok: true, old, now: biteText(state.bites.find((b) => b.id === id)) };
}

// ---------- The cut ----------
// Sets the pick order from the kit. Throws if the kit rejects n or the cutter.
export function cut() {
  state.order = pickOrder(state.n, state.cutter);
  state.turn = 0;
  state.owner = [];
  ui.justTaken = null;
  return { ok: true, order: state.order };
}

// ---------- Pick ----------
// Give plate p to order[turn] and pass the turn. Returns { ok, picker, finalPlate }.
// finalPlate is the one plate left for the cutter, or null.
export function takePlate(p) {
  if (state.step !== 'pick' || state.busy) return { ok: false };
  const count = plateCount();
  if (!Number.isInteger(p) || p < 0 || p >= count) return { ok: false };
  syncOwner();
  if (state.owner[p] !== null) return { ok: false };
  const picker = state.order[state.turn];
  // The cutter never picks; the last plate is given by giveLastPlate.
  if (picker === undefined || state.turn >= state.order.length - 1) return { ok: false };
  state.busy = true;
  state.owner[p] = picker;
  state.turn += 1;
  ui.justTaken = { plate: p, roommate: picker };
  const rest = state.owner.reduce((acc, o, i) => (o === null ? [...acc, i] : acc), []);
  const finalPlate = rest.length === 1 && state.turn >= state.order.length - 1 ? rest[0] : null;
  return { ok: true, picker, finalPlate };
}

// The last plate goes to the cutter.
export function giveLastPlate(plate) {
  state.owner[plate] = state.cutter;
  ui.justTaken = { plate, roommate: state.cutter };
  return { ok: true, cutter: state.cutter };
}

// ---------- Own ----------
export function agree(r) {
  if (!Number.isInteger(r) || r < 0 || r >= state.agreed.length) return { ok: false };
  state.agreed[r] = true;
  return { ok: true, all: state.agreed.every(Boolean) };
}

// Clears the round fields. Throws if the kit rejects the cutter or n.
export function nextWeek() {
  Object.assign(state, nextWeekFields(state));
  ui.justTaken = null;
  return { ok: true, cutter: state.cutter };
}

// Make owner and agreed match the plate count (all empty). Called before they are read.
export function syncOwner() {
  const count = plateCount();
  if (state.owner.length !== count) state.owner = Array(count).fill(null);
}

export function syncAgreed() {
  const count = plateCount();
  if (state.agreed.length !== count) state.agreed = Array(count).fill(false);
}
