// Ghost coach step logic. Pure: a small state snapshot in, a step number, its label and its line out.
// Snapshot: { step (the step shown so far), source ('github' | 'kiro' | null), imported, touched, dealReady,
// reviewed, dealt, githubImport (only changes the step 4 line) }. `source` is null until the visitor picks one; the sample counts as nothing chosen.
import { COACH_LINES, COACH_STEP1_BY_SOURCE, COACH_STEP4_GITHUB, COACH_STEP_LABEL, COACH_TARGET_SOURCE, COACH_TARGET_BY_STEP } from './data.js';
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
function sourceKey(s) {
  return s.source === 'github' || s.source === 'kiro' ? s.source : 'none';
}
const labelFor = (step) => COACH_STEP_LABEL.replace('{n}', String(step)).replace('{total}', String(LAST));
// Never goes backwards: the result is at least the step already shown. Never throws.
export function coachStep(snapshot) {
  let step = 1;
  let key = 'none';
  try {
    const s = snapshot !== null && typeof snapshot === 'object' ? snapshot : {};
    step = Math.max(previousStep(s.step), rawStep(s));
    key = sourceKey(s);
  } catch {
    step = 1;
    key = 'none';
  }
  let github = false;
  try { github = isOn(snapshot?.githubImport); } catch { github = false; }
  const text = step === 1 && key !== 'none'
    ? COACH_STEP1_BY_SOURCE[key]
    : (step === 4 && github ? COACH_STEP4_GITHUB : COACH_LINES[step - 1]);
  return { step, text, label: labelFor(step) };
}
// CSS selector of the control that goes with the current step, for the "Show me" button.
export function coachTarget(snapshot) {
  const { step } = coachStep(snapshot);
  if (step !== 1) return COACH_TARGET_BY_STEP[step - 1];
  const s = snapshot !== null && typeof snapshot === 'object' ? snapshot : {};
  let key = 'none';
  try { key = sourceKey(s); } catch { key = 'none'; }
  return COACH_TARGET_SOURCE[key];
}
