// Ghost coach step logic. Pure: a small state snapshot in, a step number and its line out.
// Snapshot: { step (the step shown so far), imported, touched, dealReady, reviewed, dealt }.
import { COACH_LINES } from './data.js';
const LAST = COACH_LINES.length;
const isOn = (value) => value === true;
function previousStep(value) {
  return Number.isInteger(value) && value >= 1 && value <= LAST ? value : 1;
}
// The step the snapshot points at, ignoring history.
function rawStep(s) {
  if (isOn(s.dealt)) return 4;
  if (isOn(s.dealReady) && isOn(s.touched) && isOn(s.reviewed)) return 3;
  if (isOn(s.imported) || isOn(s.touched)) return 2;
  return 1;
}
// Never goes backwards: the result is at least the step already shown. Never throws.
export function coachStep(snapshot) {
  const s = snapshot !== null && typeof snapshot === 'object' ? snapshot : {};
  let step = 1;
  try {
    step = Math.max(previousStep(s.step), rawStep(s));
  } catch {
    step = 1;
  }
  return { step, text: COACH_LINES[step - 1] };
}
