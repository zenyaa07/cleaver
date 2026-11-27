// State and transitions. No browser APIs. Fairness maths stays in the kit.
import { plateTotals, pickOrder, cutterEnvies, nextCutter } from '../../kit/fair.js';
import { CUTTER, DEFAULT_RATING } from './data.js';

export const state = {
  items: [],
  n: 3,
  ratings: [],
  plateOf: [],
  picks: [], // picks[s] = plate chosen by the s-th picker in pickOrder
};

export function setup(text, people) {
  state.items = text.split('\n').map((s) => s.trim()).filter(Boolean);
  state.n = Number(people);
  state.ratings = state.items.map(() => DEFAULT_RATING);
  state.plateOf = state.items.map((_, i) => i % state.n);
  state.picks = Array.from({ length: state.n - 1 }, (_, s) => s);
}

export function setRating(i, value) {
  state.ratings[i] = Number(value);
}

export function setPlate(i, plate) {
  state.plateOf[i] = Number(plate);
}

export function setPick(s, plate) {
  state.picks[s] = Number(plate);
}

export function order() {
  return pickOrder(state.n, CUTTER);
}

// Everything the result panel shows. cutterPlate, envies and next are null when two pickers share a plate.
export function derive() {
  const totals = plateTotals(state.ratings, state.plateOf, state.n);
  const taken = new Set(state.picks);
  if (taken.size !== state.picks.length) {
    return { totals, duplicate: true, cutterPlate: null, envies: null, next: null };
  }
  const cutterPlate = [...totals.keys()].find((p) => !taken.has(p));
  return {
    totals,
    duplicate: false,
    cutterPlate,
    envies: cutterEnvies(totals, cutterPlate),
    next: nextCutter(CUTTER, state.n),
  };
}
