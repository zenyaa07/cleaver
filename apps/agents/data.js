// Preset for the Agents app. Data only: all splits come from /kit.
// Hours are simulated estimates. No real agents run.

export const TASKS = [
  'Fix login bug',
  'Write API tests',
  'Refactor auth',
  'Add dark mode',
  'Update docs',
  'Optimise query',
  'Set up CI',
  'Review PR',
  'Migrate DB',
];

// Array order is the round robin turn order.
export const AGENTS = [
  { name: 'Pixel', specialty: 'UI and front end', hours: [8, 6, 9, 2, 3, 9, 8, 3, 10] },
  { name: 'Sage', specialty: 'APIs and data', hours: [3, 2, 3, 8, 4, 2, 6, 2, 3] },
  { name: 'Bolt', specialty: 'Infra and ops', hours: [6, 5, 7, 7, 5, 6, 2, 4, 2] },
];

// One row per agent, in the shape the kit expects.
export const COSTS_PER_AGENT = AGENTS.map((agent) => agent.hours);
