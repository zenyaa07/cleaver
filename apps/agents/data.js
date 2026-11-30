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

// Limits and defaults for the editable crew. Constants only.
export const TASK_MIN = 2;
export const TASK_MAX = 12;
export const AGENT_MIN = 2;
export const AGENT_MAX = 4;
export const HOUR_MIN = 0;
export const HOUR_MAX = 99;
export const HOUR_STEP = 0.5;
export const DEFAULT_AGENT_NAMES = ['Pixel', 'Sage', 'Bolt', 'Echo'];
export const DEFAULT_HOUR = 4;

// Text constants. Original (Sample) wording, as shown in the markup today.
export const GUIDANCE_SAMPLE =
  'Three simulated coding agents split nine sprint tasks. Compare dealing tasks in order with a fair round robin. No real agents run.';
export const LABEL_SAMPLE = 'Simulated';

// Edited wording, shown once the visitor changes the table.
export const GUIDANCE_EDITED = 'Your tasks, split fairly between your agents.';
export const LABEL_EDITED = 'Your estimates';

// Field messages.
export const MSG_NAME_EMPTY = 'Enter a name.';
export const MSG_NAME_DUPLICATE = 'Already used. Use a different task name.';
export const MSG_HOUR_INVALID = 'Enter a number from 0 to 99, in steps of 0.5.';

// Count reasons.
export const REASON_TASK_LIMIT = 'Limit: 12 tasks.';
export const REASON_TASK_MINIMUM = 'Keep at least 2 tasks.';
export const REASON_AGENT_LIMIT = 'Limit: 4 agents.';
export const REASON_AGENT_MINIMUM = 'Keep at least 2 agents.';

// Deal reason.
export const REASON_DEAL_DISABLED = 'Fix the highlighted fields to deal.';

// Hours table captions (assistive text). Sample wording and edited wording.
export const TABLE_CAPTION_SAMPLE =
  'Simulated estimates of hours each agent needs for each task. No real agents run.';
export const TABLE_CAPTION_EDITED = 'Your estimates of hours each agent needs for each task.';
export const HOURS_LABEL_SAMPLE = 'Simulated estimates';
export const HOURS_LABEL_EDITED = 'Your estimates';

// Share link limit. Longest accepted hash fragment, checked before any decoding.
export const HASH_MAX_LENGTH = 4000;

// Import form text.
export const IMPORT_LABEL = 'GitHub repo';
export const IMPORT_PLACEHOLDER = 'owner/repo';
export const IMPORT_BUTTON = 'Import issues';
export const IMPORT_BUTTON_LOADING = 'Importing...';

// Import messages. MSG_IMPORT_SUCCESS is a template: {n} is replaced by a local count.
export const MSG_IMPORT_INVALID = 'Use owner/repo.';
export const MSG_IMPORT_NOT_FOUND = 'Repo not found or private.';
export const MSG_IMPORT_RATE_LIMIT = 'GitHub limit reached. Try again in a few minutes.';
export const MSG_IMPORT_NETWORK = 'Could not reach GitHub.';
export const MSG_IMPORT_TOO_FEW = 'Need at least 2 open issues.';
export const MSG_IMPORT_SUCCESS = 'Imported {n} issues. Adjust the hours, then deal.';

// Import failure reason to message. Copy link disabled reason reuses REASON_DEAL_DISABLED.
export const IMPORT_REASON_MESSAGES = {
  invalid: MSG_IMPORT_INVALID,
  not_found: MSG_IMPORT_NOT_FOUND,
  rate_limit: MSG_IMPORT_RATE_LIMIT,
  network: MSG_IMPORT_NETWORK,
  too_few: MSG_IMPORT_TOO_FEW,
};

// Share link text.
export const COPY_LINK_BUTTON = 'Copy link';
export const MSG_LINK_COPIED = 'Link copied.';
export const LINK_COPIED_VISIBLE_MS = 3000;
