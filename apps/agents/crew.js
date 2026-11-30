// Editable crew data for the Agents app. Pure functions only: no DOM,
// no browser API, no module-level mutable state. Every edit returns a new
// value and never changes its argument.

import {
  TASKS,
  AGENTS,
  COSTS_PER_AGENT,
  TASK_MIN,
  TASK_MAX,
  AGENT_MIN,
  AGENT_MAX,
  DEFAULT_AGENT_NAMES,
  DEFAULT_HOUR,
  DEFAULT_STRENGTHS,
  STRENGTH_GENERAL,
  HOUR_MIN,
  HOUR_MAX,
  HOUR_STEP,
  MSG_NAME_EMPTY,
  MSG_NAME_DUPLICATE,
  MSG_HOUR_INVALID,
  REASON_TASK_LIMIT,
  REASON_TASK_MINIMUM,
  REASON_AGENT_LIMIT,
  REASON_AGENT_MINIMUM,
} from './data.js';

/**
 * @typedef {{ kind: 'manual' } | { kind: 'imported', area: string | null }} RowOrigin
 * @typedef {{ tasks: string[], agents: string[], hours: (number|string)[][],
 *   strengths: string[], origins: RowOrigin[] }} CrewData
 * hours[a][t] is agent a's hours for task t, the same shape as COSTS_PER_AGENT.
 * A string entry is an in-progress invalid value, kept as typed.
 * strengths[a] is agent a's Strength; origins[t] says whether task t is manual or imported.
 * A crew without strengths or origins (an older shape) reads as all General and all manual.
 */
const strengthFor = (name) => DEFAULT_STRENGTHS[name] ?? STRENGTH_GENERAL;
const manual = () => ({ kind: 'manual' });
function copyHours(hours) {
  return hours.map((row) => row.slice());
}
export function copyCrew(crew) {
  return {
    tasks: crew.tasks.slice(),
    agents: crew.agents.slice(),
    hours: copyHours(crew.hours),
    strengths: crew.strengths ? crew.strengths.slice() : crew.agents.map(() => STRENGTH_GENERAL),
    origins: crew.origins ? crew.origins.map(copyOrigin) : crew.tasks.map(manual),
    repo: crew.repo ? { ...crew.repo } : null,
  };
}
// Whole origin object, including number and a fresh labels array.
function copyOrigin(origin) {
  return Array.isArray(origin.labels) ? { ...origin, labels: origin.labels.slice() } : { ...origin };
}
/** Fresh deep copy of the Sample. */
export function createCrewData() {
  return {
    tasks: TASKS.slice(),
    agents: AGENTS.map((agent) => agent.name),
    hours: copyHours(COSTS_PER_AGENT),
    strengths: AGENTS.map((agent) => strengthFor(agent.name)),
    origins: TASKS.map(manual),
  };
}
/** Same value as createCrewData(); named for the Reset button. */
export function resetToSample() {
  return createCrewData();
}
export function setTaskName(crew, taskIndex, name) {
  const next = copyCrew(crew);
  next.tasks[taskIndex] = name;
  return next;
}
export function setAgentName(crew, agentIndex, name) {
  const next = copyCrew(crew);
  next.agents[agentIndex] = name;
  return next;
}
export function setHour(crew, agentIndex, taskIndex, value) {
  const next = copyCrew(crew);
  next.hours[agentIndex][taskIndex] = value;
  return next;
}
/** Sets one agent's Strength. Hours, names and origins are left as they are. */
export function setStrength(crew, agentIndex, strength) {
  const next = copyCrew(crew);
  next.strengths[agentIndex] = strength;
  return next;
}
function normalise(name) {
  return String(name).trim().toLowerCase();
}
// First "Task N" (N from 1 up) that no existing task name uses.
function uniqueTaskName(tasks) {
  const used = new Set(tasks.map(normalise));
  let n = 1;
  while (used.has(normalise(`Task ${n}`))) n += 1;
  return `Task ${n}`;
}
// First default agent name not in use, else "Agent N".
function uniqueAgentName(agents) {
  const used = new Set(agents.map(normalise));
  const free = DEFAULT_AGENT_NAMES.find((name) => !used.has(normalise(name)));
  if (free !== undefined) return free;
  let n = agents.length + 1;
  while (used.has(normalise(`Agent ${n}`))) n += 1;
  return `Agent ${n}`;
}
/** Append a manual task with a unique default name and DEFAULT_HOUR for every agent. No-op at TASK_MAX. */
export function addTask(crew) {
  const next = copyCrew(crew);
  if (next.tasks.length >= TASK_MAX) return next;
  next.tasks.push(uniqueTaskName(next.tasks));
  next.hours.forEach((row) => row.push(DEFAULT_HOUR));
  next.origins.push(manual());
  return next;
}
/** Remove the task at taskIndex, its hours column and its origin. No-op at TASK_MIN or for a bad index. */
export function removeTask(crew, taskIndex) {
  const next = copyCrew(crew);
  const valid = Number.isInteger(taskIndex) && taskIndex >= 0 && taskIndex < next.tasks.length;
  if (next.tasks.length <= TASK_MIN || !valid) return next;
  const keep = (_, i) => i !== taskIndex;
  return { ...next, tasks: next.tasks.filter(keep), origins: next.origins.filter(keep), hours: next.hours.map((row) => row.filter(keep)) };
}
/** Grow with unique default names, default Strengths and DEFAULT_HOUR rows, or shrink from the end. Count is clamped to AGENT_MIN..AGENT_MAX. */
export function setAgentCount(crew, count) {
  const next = copyCrew(crew);
  if (!Number.isInteger(count)) return next;
  const target = Math.min(AGENT_MAX, Math.max(AGENT_MIN, count));
  next.agents.length = Math.min(next.agents.length, target);
  next.hours.length = next.strengths.length = next.agents.length;
  while (next.agents.length < target) {
    const name = uniqueAgentName(next.agents);
    next.agents.push(name);
    next.strengths.push(strengthFor(name));
    next.hours.push(next.tasks.map(() => DEFAULT_HOUR));
  }
  return next;
}
/** False while crew equals the Sample in names, counts, hours and Strengths. */
export function isEdited(crew) {
  const sample = createCrewData();
  if (crew.tasks.length !== sample.tasks.length) return true;
  if (crew.agents.length !== sample.agents.length) return true;
  if (crew.tasks.some((name, i) => name !== sample.tasks[i])) return true;
  if (crew.agents.some((name, i) => name !== sample.agents[i])) return true;
  if (crew.strengths && crew.strengths.some((strength, i) => strength !== sample.strengths[i])) return true;
  return sample.hours.some((row, a) => {
    const mine = crew.hours[a];
    return !Array.isArray(mine) || mine.length !== row.length || row.some((h, t) => mine[t] !== h);
  });
}
const ISSUE_NAME_MAX = 40;

// "#<number> <title>" cut to ISSUE_NAME_MAX UTF-16 units, never ending on half a surrogate pair.
export function issueTaskName(issue) {
  let name = `#${issue.number} ${String(issue.title).trim()}`.slice(0, ISSUE_NAME_MAX);
  if (/[\uD800-\uDBFF]$/.test(name)) name = name.slice(0, -1);
  return name.trimEnd();
}

function isValidHour(value) {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= HOUR_MIN &&
    value <= HOUR_MAX &&
    Number.isInteger(value / HOUR_STEP)
  );
}

function squash(name) {
  return String(name).replace(/\s+/g, '').toLowerCase();
}

function isEmptyName(name) {
  return typeof name !== 'string' || name.trim() === '';
}

/**
 * Check a crew. Messages are fixed strings from data.js, never raw error text.
 * @returns {{ valid: boolean,
 *   fieldMessages: { taskNames: (string|null)[], agentNames: (string|null)[], hours: (string|null)[][] },
 *   countMessages: { tasks: string|null, agents: string|null } }}
 */
export function validateCrewData(crew) {
  const squashed = crew.tasks.map((name) => (isEmptyName(name) ? null : squash(name)));
  const taskNames = crew.tasks.map((name, i) => {
    if (isEmptyName(name)) return MSG_NAME_EMPTY;
    const dup = squashed.some((other, j) => j !== i && other === squashed[i]);
    return dup ? MSG_NAME_DUPLICATE : null;
  });
  const agentNames = crew.agents.map((name) => (isEmptyName(name) ? MSG_NAME_EMPTY : null));
  const hours = crew.agents.map((_, a) =>
    crew.tasks.map((__, t) => {
      const row = crew.hours[a];
      return Array.isArray(row) && isValidHour(row[t]) ? null : MSG_HOUR_INVALID;
    }),
  );

  let tasks = null;
  if (crew.tasks.length > TASK_MAX) tasks = REASON_TASK_LIMIT;
  else if (crew.tasks.length < TASK_MIN) tasks = REASON_TASK_MINIMUM;
  let agents = null;
  if (crew.agents.length > AGENT_MAX) agents = REASON_AGENT_LIMIT;
  else if (crew.agents.length < AGENT_MIN) agents = REASON_AGENT_MINIMUM;

  const fieldMessages = { taskNames, agentNames, hours };
  const valid =
    tasks === null &&
    agents === null &&
    taskNames.every((m) => m === null) &&
    agentNames.every((m) => m === null) &&
    hours.every((row) => row.every((m) => m === null));
  return { valid, fieldMessages, countMessages: { tasks, agents } };
}
