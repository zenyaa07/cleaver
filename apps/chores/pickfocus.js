// Pure pick-focus helper (design 8). No DOM: events.js turns the result into a focus() call.

// Index of the first untaken plate, or null when every plate has an owner.
export function nextPickFocus(owner) {
  if (!Array.isArray(owner)) return null;
  const i = owner.findIndex((o) => o === null || o === undefined);
  return i === -1 ? null : i;
}
