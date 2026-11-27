// Round state for the Chores app: the starting state and what "Next week" clears (design 6.4).
// DOM free so tests can import it. The cutter rotation comes from the kit (nextCutter).
import { nextCutter } from '../../kit/fair.js';
import { SAMPLE_CHORES } from './chorelist.js';
import { buildBites } from './bites.js';
/** A fresh state: the 8 sample chores, nothing chopped, nothing rated. */
export function freshState(step = 'home') {
  return {
    step,                                 // 'home' | 'cut' | 'pick' | 'own'
    n: null,                              // roommates 2..4; null until chosen
    cutter: 0,                            // roommate index
    chores: [...SAMPLE_CHORES],           // the chore list, 3 to 12 names
    chopped: SAMPLE_CHORES.map(() => false),
    bites: [],                            // { id, chore, label, prepared, rating, plate }
    selectedId: null,                     // tap-selected bite id
    order: [],                            // pickOrder result, set when the cut is confirmed
    turn: 0,                              // index into order
    owner: [],                            // owner[plate] = roommate index
    agreed: [],                           // one flag per roommate
    busy: false,                          // true during the cut animation
  };
}
/**
 * The fields that change on "Next week". The edited chore list is kept in its order.
 * Chopped flags, bites (so ratings and bite renames), selection, picks and agreements are cleared.
 * Throws if the kit rejects the cutter or n.
 */
export function nextWeekFields(state) {
  const cutter = nextCutter(state.cutter, state.n);
  const chopped = state.chores.map(() => false);
  return {
    cutter,
    chopped,
    bites: buildBites(state.chores, chopped, []),
    selectedId: null,
    order: [],
    turn: 0,
    owner: [],
    agreed: [],
    busy: false,
  };
}
