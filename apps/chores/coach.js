// Coach text for the Cut step. Pure and local. It words the cutter's own ratings and the plate
// totals the kit computed (plateTotals). It never shows the pickers' view and makes no fairness decision.

export const COACH_EMPTY = 'Rate a chore, then place it on a plate to see your plate totals.';

// The cutter's two highest-rated bites, ties by list order. Wording only, not an allocation decision.
function topTwo(names, ratings) {
  return names
    .map((name, i) => ({ name, rating: ratings[i], i }))
    .filter((c) => Number.isFinite(c.rating) && c.rating > 0)
    .sort((a, b) => b.rating - a.rating || a.i - b.i)
    .slice(0, 2);
}

/**
 * @param {{names: string[], ratings: (number|null)[], totals: number[], placedCount: number}} ctx
 *   `ratings` are the cutter's own ratings. `totals` come from the kit's plateTotals.
 * @returns {string}
 */
export function computeCoachText({ names = [], ratings = [], totals = [], placedCount = 0 } = {}) {
  if (!placedCount) return COACH_EMPTY;
  const top = topTwo(names, ratings);
  const lead = top.length === 2
    ? `You rate ${top[0].name} (${top[0].rating}) and ${top[1].name} (${top[1].rating}) highest. `
    : top.length === 1
      ? `You rate ${top[0].name} (${top[0].rating}) highest. `
      : '';
  const plates = totals.map((t, i) => `Plate ${i + 1} totals ${t}`).join(', ');
  return `${lead}${plates} for you. The cutter takes the last plate, so cut plates you would be glad to keep.`;
}

// Prepared text for Who's home. Local, no fairness decisions, no network.
export const COACH_HOME = 'Choose how many roommates are home. Roommate A cuts first, then everyone else takes a plate.';

export function computeHomeCoachText() {
  return COACH_HOME;
}

// Prepared text for Pick: whose turn it is and how many plates are left. Wording only.
export function computePickCoachText({ picker = '', left = 0 } = {}) {
  const who = picker ? `${picker}, it is your turn.` : 'It is your turn.';
  const plates = `${left} ${left === 1 ? 'plate is' : 'plates are'} left.`;
  return `${who} ${plates} Take the plate you would like to own.`;
}

// Prepared text for Own. "I agree" is optional and "Next week" passes the cutter role on.
export const COACH_OWN = 'Pressing "I agree" is optional. When you are ready, "Next week" passes the cutter role to the next roommate.';

export function computeOwnCoachText() {
  return COACH_OWN;
}

// Prepared text for any step. `ctx.kind` picks Pick or Own; otherwise it is the Cut text.
export function computeStepCoachText(ctx = {}) {
  if (ctx && ctx.kind === 'pick') return computePickCoachText(ctx);
  if (ctx && ctx.kind === 'own') return computeOwnCoachText();
  return computeCoachText(ctx);
}

/**
 * The AI seam. Always resolves with usable text and never throws.
 * `reword(computedText, ctx)` is an optional async AI attempt. It is used only when it returns
 * non-empty text without an em dash before `timeoutMs`. Otherwise the computed fallback is returned.
 */
export async function getCoachText(ctx, { reword = null, timeoutMs = 2000 } = {}) {
  const fallback = computeStepCoachText(ctx);
  if (typeof reword !== 'function') return fallback;
  let timer;
  try {
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); });
    const out = await Promise.race([Promise.resolve().then(() => reword(fallback, ctx)), timeout]);
    const text = typeof out === 'string' ? out.trim() : '';
    return text && !/[\u2014\u2013]/.test(text) ? text : fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
// Prepared texts for Auto-fill plates. Wording only; the placement and totals come from the kit.
export const COACH_AUTOFILL_DONE = 'Plates filled. You can still move any bite to adjust.';
export const COACH_AUTOFILL_FEW = 'Every plate needs a bite. Chop a chore, then fill again.';
