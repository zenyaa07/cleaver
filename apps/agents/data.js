// Preset for the Agents app. Data only: all splits come from /kit.
// Hours are sample estimates until the visitor edits or imports.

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
  "Split your team's tasks fairly across AI agents. Start with the sample, or import your own from GitHub or a Kiro tasks.md.";
export const LABEL_SAMPLE = 'Sample';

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
  'Sample estimates of hours each agent needs for each task.';
export const TABLE_CAPTION_EDITED = 'Your estimates of hours each agent needs for each task.';
export const HOURS_LABEL_SAMPLE = 'Sample estimates';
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
// ---------- Strengths, areas and estimates (constants only) ----------
// Area keys, in Keyword_Table order. This order is also the Estimator's tie-break order.
export const AREA_KEYS = ['frontend', 'backend', 'infra', 'docs', 'testing'];
export const AREA_LABELS = {
  frontend: 'Front end',
  backend: 'Back end',
  infra: 'Infra',
  docs: 'Docs',
  testing: 'Testing',
};
export const STRENGTH_KEYS = [...AREA_KEYS, 'general'];
export const STRENGTH_LABELS = { ...AREA_LABELS, general: 'General' };
export const KEYWORD_TABLE = [
  { area: 'frontend', keywords: ['ui', 'frontend', 'css', 'design', 'a11y'] },
  { area: 'backend', keywords: ['api', 'backend', 'server', 'database', 'db'] },
  { area: 'infra', keywords: ['ci', 'build', 'deploy', 'infra', 'docker', 'perf'] },
  { area: 'docs', keywords: ['doc', 'docs', 'documentation'] },
  { area: 'testing', keywords: ['test', 'tests', 'flaky', 'e2e'] },
];
export const DEFAULT_STRENGTHS = { Pixel: 'frontend', Sage: 'backend', Bolt: 'infra', Echo: 'docs' };
export const STRENGTH_GENERAL = 'general';
// Starting hours: the agent's Strength equals the task Area, is General, is another Area, or the task has no Area.
export const HOURS_MATCH = 2;
export const HOURS_GENERAL = 3;
export const HOURS_OTHER = 5;
export const HOURS_NO_AREA = 3;
// GitHub label limits.
export const LABEL_MAX = 10;
export const LABEL_LENGTH_MAX = 30;
// Strength select text.
export const STRENGTH_LABEL = 'Strength';
export const STRENGTH_NAME_PREFIX = 'Strength for';
// Source note and re-estimate text.
export const SOURCE_NOTE = 'Starting hours come from task keywords and agent strengths. Edit any hour.';
export const REESTIMATE_BUTTON = 'Re-estimate hours';
// ---------- Kiro tasks.md import (constants only) ----------
export const KIRO_INPUT_MAX = 50000;
export const KIRO_NAME_MAX = 40;
// Source control: which import form is shown.
export const SOURCE_KEYS = ['github', 'kiro'];
export const SOURCE_LABELS = { github: 'GitHub issues', kiro: 'Kiro tasks.md' };
export const SOURCE_GROUP_LABEL = 'Import source';
// Kiro form text.
export const KIRO_TEXTAREA_LABEL = 'Paste a Kiro tasks.md';
export const KIRO_UNFINISHED_LABEL = 'Only unfinished tasks';
export const KIRO_BUTTON = 'Import tasks';
// Kiro messages. MSG_KIRO_SUCCESS is a template: {n} is replaced by a local count.
export const MSG_KIRO_TOO_LONG = 'That file is too long.';
export const MSG_KIRO_TOO_FEW = 'Need at least 2 tasks.';
export const MSG_KIRO_SUCCESS = 'Imported {n} tasks. Adjust the hours, then deal.';

// ---------- Ghost coach dock ----------
// COACH_LINES[0] is step 1 with the sample or no source chosen; the other step 1 lines follow the chosen source.
export const COACH_LINES = [
  'Pick where your tasks come from: GitHub issues or Kiro tasks.md. Or keep the sample.',
  "Set each agent's strength, then check the hours.",
  'Cleaver deals the tasks. Each ghost takes turns picking.',
  'Done. Copy the link to share this plan.',
];
export const COACH_STEP1_BY_SOURCE = {
  github: 'Type a public repo as owner/name, e.g. vitest-dev/vitest, then press Import.',
  kiro: 'Paste your tasks.md. If every task is ticked, untick Only unfinished tasks, then Import.',
};
export const COACH_STEP_LABEL = 'Step {n} of {total}';
// Control that "Show me" brings into view: step 1 depends on the source, steps 2 to 4 are fixed.
export const COACH_TARGET_SOURCE = { none: '#source-control .source-choice', github: '#import-repo', kiro: '#kiro-textarea' };
export const COACH_TARGET_BY_STEP = [null, '.strength-select', '#deal-btn', '#copy-link-btn'];
export const COACH_HIDE_LABEL = 'Hide';
export const COACH_HIDE_ARIA = 'Hide the ghost coach';
export const COACH_SHOW_LABEL = 'Show me';
export const COACH_SHOW_ARIA = 'Show me the control for this step';
export const COACH_REGION_LABEL = 'Ghost coach';
export const COACH_ANNOUNCE_DELAY_MS = 1200; // lets a result or import message finish first
export const CHOP_MS = 650; // the Cleaver's deal chop, before the first pick (matches --chop-ms in styles-chop.css)
export const COACH_GLOW_MS = 2000; // how long the shown control keeps its glow ring

// ---------- Send to GitHub ----------
export const AGENT_LABEL_PREFIX = 'agent:';
export const SEND_SECTION_TITLE = 'Send to GitHub';
export const TOKEN_LABEL = 'GitHub token';
export const TOKEN_HELP = 'Needs a fine-grained token with Issues: read and write on this repo. Used once, never stored.';
export const SEND_BUTTON = 'Send to GitHub';
export const MSG_SEND_PROGRESS = 'Sending {n} of {total}...';
export const MSG_SEND_DONE = 'Sent. {total} issues labelled.';
export const MSG_SEND_UNAUTHORIZED = 'That token was not accepted.';
export const MSG_SEND_FORBIDDEN = 'That token cannot edit issues on this repo.';
export const MSG_SEND_RATE_LIMIT = 'GitHub rate limit reached. Try again later.';
export const MSG_SEND_NETWORK = 'Could not reach GitHub.';
export const MSG_LABEL_COLLISION = 'Two agents share the same label. Rename one to send.';
// Message_Table: Failure_Reason -> fixed message. Raw GitHub text is never shown.
export const SEND_REASON_MESSAGES = {
  unauthorized: MSG_SEND_UNAUTHORIZED,
  forbidden: MSG_SEND_FORBIDDEN,
  rate_limit: MSG_SEND_RATE_LIMIT,
  network: MSG_SEND_NETWORK,
};
export const COACH_STEP4_GITHUB = 'Done. Send the split to GitHub so each agent picks up its issues.';
