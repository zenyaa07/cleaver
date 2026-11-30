// Pure functions from numbers to strings. No DOM, no state, no fairness maths
// beyond the one "is fair lower than naive" check that picks the wording.

export function formatHours(value) {
  return `${Number(value).toFixed(1)} h`;
}

// cost: result of the Kit totalCost for naive and fair. compare: result of compareSlowest.
export function costRowLines(cost, compare) {
  const naive = cost.naive.total;
  const fair = cost.fair.total;
  let total = `Total agent-hours: naive ${formatHours(naive)}, fair ${formatHours(fair)}`;
  if (fair < naive) {
    total += ` (${formatHours(naive - fair)} less)`;
  }
  const slowest = `Slowest agent finishes: naive ${formatHours(compare.baselineFinish)}, fair ${formatHours(compare.fairFinish)}`;
  return { total, slowest };
}

export function costRowAnnouncement(headline, lines) {
  return `${headline} ${lines.total}. ${lines.slowest}.`;
}
