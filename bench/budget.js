// Day token budget. Groq resets its daily limit at 00:00 UTC.
export const DAY_LIMIT = 180000;

const utcDay = (t) => new Date(t).toISOString().slice(0, 10);

/** Tokens spent on the UTC day of `now`: stored negotiation runs plus aborted and replaced ones. */
export function tokensToday(results, now) {
  const day = utcDay(now);
  const same = (r) => r && typeof r.at === 'string' && utcDay(r.at) === day;
  const fromRuns = Object.values(results.runs ?? {}).filter(same).reduce((s, r) => s + (r.tokens ?? 0), 0);
  const fromAborted = (results.aborted ?? []).filter(same).reduce((s, r) => s + (r.tokens ?? 0), 0);
  const fromReplaced = (results.replaced ?? []).filter(same).reduce((s, r) => s + (r.tokens ?? 0), 0);
  return fromRuns + fromAborted + fromReplaced;
}

/** True when a negotiation that could use `worstCase` tokens still fits under the limit. */
export function canStart(used, worstCase, limit = DAY_LIMIT) {
  return used + worstCase <= limit;
}
