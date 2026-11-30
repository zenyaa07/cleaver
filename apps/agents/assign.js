// assign.js
// Turns a Kit_Result into GitHub label Actions. Pure: no DOM, no fetch, no computed assignment.
// The Kit alone decides who gets which task; this module only reads that decision.
import { AGENT_LABEL_PREFIX } from './data.js';

/** "Mo Li" -> "agent:mo-li". */
export function agentLabel(name) {
  return AGENT_LABEL_PREFIX + String(name).trim().toLowerCase().replace(/\s+/g, '-');
}

/** True when two or more agents map to the same Agent_Label. */
export function hasLabelCollision(agents) {
  const labels = agents.map(agentLabel);
  return new Set(labels).size !== labels.length;
}

// roundRobin bundles hold the task values themselves (one array per agent, same order as
// crew.agents), not row indices. A task name that repeats therefore cannot be told apart by
// value alone, so each name gets a queue of its owners (agent order, then bundle order) and
// rows with that name take owners in row order. Every agent keeps the right count of rows.
function ownerQueues(bundles) {
  const queues = new Map();
  bundles.forEach((bundle, agentIndex) => {
    for (const task of bundle) {
      if (!queues.has(task)) queues.set(task, []);
      queues.get(task).push(agentIndex);
    }
  });
  return queues;
}

/**
 * @param {{ tasks: string[], agents: string[], origins?: object[] }} crew
 * @param {Array<Array>} bundles the Kit_Result: one bundle of task values per agent
 * @returns {{ number: number, label: string, removeLabels: string[] }[]} one Action per Imported_Issue
 */
export function buildActions(crew, bundles) {
  const queues = ownerQueues(bundles);
  const actions = [];
  crew.tasks.forEach((task, row) => {
    const agentIndex = queues.get(task)?.shift(); // consumed for every row, so duplicates stay aligned
    const origin = crew.origins?.[row];
    if (origin?.kind !== 'imported' || !Number.isInteger(origin.number)) return; // Manual_Row or no number
    if (agentIndex === undefined || agentIndex >= crew.agents.length) return; // task missing from the Kit_Result
    const label = agentLabel(crew.agents[agentIndex]);
    const removeLabels = (Array.isArray(origin.labels) ? origin.labels : []).filter(
      (name) => typeof name === 'string' && name.startsWith(AGENT_LABEL_PREFIX) && name !== label,
    );
    actions.push({ number: origin.number, label, removeLabels });
  });
  return actions;
}
