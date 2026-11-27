// Pure helpers for Auto-fill plates (R11). No DOM, no state. The placement itself is the kit's
// autoFillPlates; nothing here adds, sorts or balances.
// True when there is at least one bite and every bite is rated.
export function canAutoFill(bites) {
  return Array.isArray(bites) && bites.length > 0 && bites.every((b) => b.rating !== null && b.rating !== undefined);
}
// "Plates filled. Plate totals 7, 7, 6, 6." The totals come from the kit's plateTotals.
export function autoFillMessage(totals) {
  return `Plates filled. Plate totals ${totals.join(', ')}.`;
}
// The ratings in list order, the input for the kit call.
export function autoFillRatings(bites) {
  return bites.map((b) => b.rating);
}
