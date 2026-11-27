// Bite labels, names and bite list rebuilding for the Cut step (design sections 2, 3 and 6).
// No DOM and no fairness math here, so it can be imported by tests.

import { checkName } from './chorelist.js';
// Prepared labels for the sample chores: [bite 1, bite 2]. The label is the bite's own text.
// The one-line name adds the parent chore (see biteText).
export const BITE_LABELS = {
  Dishes: ['Sink', 'Counters'],
  Trash: ['Bags', 'Recycling and curb'],
  Bathroom: ['Sink', 'Toilet'],
  Vacuum: ['Rugs', 'Hallway and entry'],
  Laundry: ['Towels', 'Mats and cloths'],
  Cooking: ['Prep', 'Dinner'],
  Groceries: ['List', 'Market run'],
  Mopping: ['Kitchen', 'Bath and floors'],
};
const hasPrepared = (chore) => Object.prototype.hasOwnProperty.call(BITE_LABELS, chore);
/**
 * The two default bites of a chore as [{ label, prepared }, { label, prepared }].
 * Sample chores use the prepared labels. Any other chore gets "<Chore> 1" and "<Chore> 2".
 */
export function biteLabels(chore) {
  return hasPrepared(chore)
    ? BITE_LABELS[chore].map((label) => ({ label, prepared: true }))
    : [`${chore} 1`, `${chore} 2`].map((label) => ({ label, prepared: false }));
}
/**
 * The one-line name of a bite, for plates, chips, lists and accessible names.
 * This is the only place that joins the fields. Nothing reads a name back apart.
 */
export function biteText(bite) {
  return bite.prepared ? `${bite.chore}: ${bite.label}` : bite.label;
}
// The default one-line names of a chore's two bites.
export function biteNames(chore) {
  return biteLabels(chore).map((l) => biteText({ chore, ...l }));
}
/**
 * The two lines of a Cut row, read straight from the fields. A chopped bite shows its parent
 * chore above its own label, so the two bites of a chore read as a pair. An unchopped chore
 * shows its name only. The label is returned whole.
 */
export function biteRowLines(bite, chopped) {
  return chopped ? { parent: `${bite.chore} \u00B7`, main: bite.label } : { parent: null, main: bite.label };
}
/**
 * Rebuild the bite list from the chores and their chopped flags.
 * An unchopped chore is one bite with id = chore name. A chopped chore is two bites
 * with ids "<Chore>.1" and "<Chore>.2". A bite whose id exists in `previous` keeps its
 * rating, plate, label and prepared flag. New bites (including those from a chop or an undo)
 * start unrated and in the tray with default labels, so a chopped chore's own rating and
 * plate are dropped.
 */
export function buildBites(chores, chopped, previous = []) {
  const before = new Map(previous.map((b) => [b.id, b]));
  const make = (id, chore, label, prepared) => {
    const old = before.get(id);
    return old
      ? { id, chore, label: old.label, prepared: old.prepared, rating: old.rating, plate: old.plate }
      : { id, chore, label, prepared, rating: null, plate: null };
  };
  const bites = [];
  chores.forEach((c, i) => {
    const chore = typeof c === 'string' ? c : c.name;
    if (chopped[i]) {
      const [a, b] = biteLabels(chore);
      bites.push(make(`${chore}.1`, chore, a.label, a.prepared), make(`${chore}.2`, chore, b.label, b.prepared));
    } else {
      bites.push({ ...make(chore, chore, chore, false), label: chore, prepared: false });
    }
  });
  return bites;
}
/**
 * Rename one bite. `raw` becomes its label: 1 to 24 characters after trimming, and the resulting
 * one-line name must differ, ignoring case, from every other bite's one-line name and from every
 * bite id. An unchanged label is a no-op, so a long default does not fail the length rule.
 * @returns {{ok: boolean, bites: object[], reason?: string, label?: string}}
 */
export function renameBite(bites, id, raw) {
  const index = bites.findIndex((b) => b.id === id);
  if (index < 0) return { ok: false, bites };
  const bite = bites[index];
  const trimmed = String(raw ?? '').trim();
  if (trimmed === bite.label) return { ok: true, bites, label: trimmed };
  const others = bites.filter((_, i) => i !== index);
  const own = checkName(trimmed, []);
  if (!own.ok) return { ok: false, bites, reason: own.reason };
  const candidate = { ...bite, label: own.name };
  const line = biteText(candidate).toLowerCase();
  const taken = [...others.map(biteText), ...others.map((b) => b.id)];
  if (taken.some((t) => t.toLowerCase() === line)) return { ok: false, bites, reason: 'duplicate' };
  return { ok: true, bites: bites.map((b, i) => (i === index ? candidate : b)), label: own.name };
}
