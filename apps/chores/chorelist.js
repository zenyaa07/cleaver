// Chore list editing for Who's home (design section 6.1).
// Pure and DOM free. It validates and stores names only. No fairness logic lives here, and a
// name is plain text: nothing here splits or searches a name for a colon or any other separator.
export const SAMPLE_CHORES = ['Dishes', 'Trash', 'Bathroom', 'Vacuum', 'Laundry', 'Cooking', 'Groceries', 'Mopping'];
export const MIN_CHORES = 3;
export const MAX_CHORES = 12;
export const MAX_NAME = 24;
export const REASONS = {
  empty: 'Enter a name',
  long: 'Use 24 characters or fewer',
  duplicate: 'That name is already in the list',
  full: 'Limit reached: 12 chores',
  min: 'Keep at least 3 chores',
};
const key = (text) => text.toLowerCase();
/**
 * Trim `raw`, then check it. `taken` holds other names and ids to compare against, ignoring case.
 * @returns {{ok: true, name: string} | {ok: false, reason: 'empty' | 'long' | 'duplicate'}}
 */
export function checkName(raw, taken = []) {
  const name = String(raw ?? '').trim();
  if (name.length === 0) return { ok: false, reason: 'empty' };
  if (Array.from(name).length > MAX_NAME) return { ok: false, reason: 'long' };
  const lower = key(name);
  if (taken.some((t) => key(t) === lower)) return { ok: false, reason: 'duplicate' };
  return { ok: true, name };
}
// Names and bite ids that another chore already uses ("Dishes", "Dishes.1", "Dishes.2").
const reserved = (others) => others.flatMap((o) => [o, `${o}.1`, `${o}.2`]);
// Check a chore name against the other chores. A new name also must not make an id that
// another chore's name already equals ("Dishes" next to a chore called "Dishes.1").
function checkChoreName(raw, others) {
  const checked = checkName(raw, reserved(others));
  if (!checked.ok) return checked;
  const mine = [`${checked.name}.1`, `${checked.name}.2`].map(key);
  if (others.some((o) => mine.includes(key(o)))) return { ok: false, reason: 'duplicate' };
  return checked;
}
export function addChore(chores, raw) {
  if (chores.length >= MAX_CHORES) return { ok: false, chores, reason: 'full' };
  const checked = checkChoreName(raw, chores);
  if (!checked.ok) return { ok: false, chores, reason: checked.reason };
  return { ok: true, chores: [...chores, checked.name], name: checked.name };
}
export function removeChore(chores, index) {
  if (!Number.isInteger(index) || index < 0 || index >= chores.length) return { ok: false, chores };
  if (chores.length <= MIN_CHORES) return { ok: false, chores, reason: 'min' };
  return { ok: true, chores: chores.filter((_, i) => i !== index), removed: chores[index] };
}
// Polite announcements for list and bite changes (R10.12). Plain text, no em dash.
const count = (n) => `${n} ${n === 1 ? 'chore' : 'chores'}`;
export const announce = {
  added: (name, n) => `Added ${name}. ${count(n)}.`,
  removed: (name, n) => `Removed ${name}. ${count(n)}.`,
  renamed: (from, to) => `Renamed ${from} to ${to}.`,
};
export function renameChore(chores, index, raw) {
  if (!Number.isInteger(index) || index < 0 || index >= chores.length) return { ok: false, chores };
  const trimmed = String(raw ?? '').trim();
  if (trimmed === chores[index]) return { ok: true, chores, name: trimmed };
  const checked = checkChoreName(raw, chores.filter((_, i) => i !== index));
  if (!checked.ok) return { ok: false, chores, reason: checked.reason };
  return { ok: true, chores: chores.map((c, i) => (i === index ? checked.name : c)), name: checked.name };
}
