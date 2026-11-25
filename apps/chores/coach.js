// Coach text for the Cut step. Pure and local. No fairness decisions are made here:
// totals and B's likely plate come from the kit (describeCut), this file only words them.

export const COACH_EMPTY = 'Place a ticket to see how Roommate B weighs each plate.';

// B's two highest-rated chores, ties by list order. Wording only, not an allocation decision.
function topTwo(items, ratingsB) {
  return items
    .map((name, i) => ({ name, rating: ratingsB[i], i }))
    .filter((c) => Number.isFinite(c.rating))
    .sort((a, b) => b.rating - a.rating || a.i - b.i)
    .slice(0, 2);
}

/**
 * @param {{items: string[], ratingsB: number[], totalsB: [number, number], bPlate: 1|2, placedCount: number}} ctx
 * @returns {string}
 */
export function computeCoachText({ items = [], ratingsB = [], totalsB = [0, 0], bPlate = 1, placedCount = 0 } = {}) {
  if (!placedCount) return COACH_EMPTY;
  const [x, y] = totalsB;
  const top = topTwo(items, ratingsB);
  const lead = top.length === 2
    ? `Roommate B dislikes ${top[0].name} (${top[0].rating}) and ${top[1].name} (${top[1].rating}) most. `
    : top.length === 1
      ? `Roommate B dislikes ${top[0].name} (${top[0].rating}) most. `
      : '';
  const totals = `Plate 1 totals ${x} and Plate 2 totals ${y} for them`;
  return x === y
    ? `${lead}${totals}. The plates weigh the same for them, so Cleaver gives them Plate ${bPlate} by its tie rule.`
    : `${lead}${totals}, so they would likely take Plate ${bPlate}.`;
}

// Short figure for the strip, "B's view: X vs Y".
export function coachFigure(totalsB = [0, 0]) {
  return `B's view: ${totalsB[0]} vs ${totalsB[1]}`;
}

/**
 * The AI seam. Always resolves with usable text and never throws.
 * `reword(computedText, ctx)` is an optional async AI attempt. It is used only when it returns
 * non-empty text without an em dash before `timeoutMs`. Otherwise the computed fallback is returned.
 */
export async function getCoachText(ctx, { reword = null, timeoutMs = 2000 } = {}) {
  const fallback = computeCoachText(ctx);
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
