// Hours table, task controls, agent count control, field messages, guidance text. Import form and share link live in render-share.js. No listeners:
// clicks and edits are handled by delegated listeners in events.js.
import { createCrewData, validateCrewData } from './crew.js';
import {
  HOUR_MIN,
  HOUR_MAX,
  HOUR_STEP,
  TASK_MIN,
  TASK_MAX,
  REASON_TASK_LIMIT,
  REASON_TASK_MINIMUM,
  AGENT_MIN,
  AGENT_MAX,
  GUIDANCE_SAMPLE,
  GUIDANCE_EDITED,
  LABEL_SAMPLE,
  LABEL_EDITED,
  TABLE_CAPTION_SAMPLE,
  TABLE_CAPTION_EDITED,
  HOURS_LABEL_SAMPLE,
  HOURS_LABEL_EDITED,
  STRENGTH_KEYS,
  STRENGTH_LABELS,
  STRENGTH_LABEL,
  STRENGTH_NAME_PREFIX,
  STRENGTH_GENERAL,
} from './data.js';
import { $, el, ensure } from './render-util.js';

import { renderImportAndShare } from './render-share.js';
import { renderAreaTag } from './render-import.js';

// An editable field. `data-kind` is task-name, agent-name or hour; the indexes let
// one delegated listener in events.js find the field. aria-label is the accessible name.
function field(type, kind, label, value, indexes) {
  const input = el('input', `hours-input hours-input-${kind}`);
  input.type = type;
  input.value = String(value);
  input.setAttribute('aria-label', label);
  input.dataset.kind = kind;
  if (indexes.task !== undefined) input.dataset.task = String(indexes.task);
  if (indexes.agent !== undefined) input.dataset.agent = String(indexes.agent);
  if (type === 'number') {
    input.min = String(HOUR_MIN);
    input.max = String(HOUR_MAX);
    input.step = String(HOUR_STEP);
    input.inputMode = 'decimal';
  } else {
    input.autocomplete = 'off';
  }
  return input;
}

// Appends the field and, when `message` is a fixed validation string, an inline message linked
// with aria-describedby plus aria-invalid. Valid fields get neither.
function appendField(host, input, message, id) {
  host.append(input);
  if (!message) return;
  const note = el('span', 'field-message', message);
  note.id = id;
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', id);
  host.append(note);
}

// The Strength select of one agent column. The visible label wraps the select; the accessible
// name carries the agent name and is rebuilt on every render, so a rename shows up next render.
function strengthField(strength, agentName, agentIndex) {
  const label = el('label', 'strength-field');
  const select = el('select', 'strength-select');
  select.setAttribute('aria-label', `${STRENGTH_NAME_PREFIX} ${agentName || `agent ${agentIndex + 1}`}`);
  select.dataset.kind = 'strength';
  select.dataset.agent = String(agentIndex);
  for (const key of STRENGTH_KEYS) {
    const option = el('option', '', STRENGTH_LABELS[key]);
    option.value = key;
    option.selected = key === strength;
    select.append(option);
  }
  label.append(el('span', 'strength-label', STRENGTH_LABEL), select);
  return label;
}
// Builds the editable table from crew data. Hours may be strings while the visitor is mid-edit.
export function renderHoursTable(crew = createCrewData(), validation = validateCrewData(crew)) {
  const head = $('hours-head');
  head.replaceChildren();
  const taskHead = el('th', '', 'Task');
  taskHead.scope = 'col';
  head.append(taskHead);
  crew.agents.forEach((name, a) => {
    const th = el('th', 'agent-col');
    th.scope = 'col';
    th.dataset.agent = String(a);
    appendField(
      th,
      field('text', 'agent-name', `Agent ${a + 1} name`, name, { agent: a }),
      validation.fieldMessages.agentNames[a],
      `msg-agent-${a}`,
    );
    th.append(strengthField(crew.strengths?.[a] ?? STRENGTH_GENERAL, name, a));
    head.append(th);
  });

  const body = $('hours-body');
  body.replaceChildren();
  crew.tasks.forEach((task, t) => {
    const tr = el('tr');
    tr.dataset.task = String(t);
    const th = el('th', 'task-cell');
    th.scope = 'row';
    appendField(
      th,
      field('text', 'task-name', `Task ${t + 1} name`, task, { task: t }),
      validation.fieldMessages.taskNames[t],
      `msg-task-${t}`,
    );
    renderAreaTag(th, crew.origins?.[t]);
    th.append(renderRemoveButton(task, t, crew.tasks.length));
    tr.append(th);
    const numbers = crew.hours.map((row) => row[t]).filter((v) => typeof v === 'number' && Number.isFinite(v));
    const rowMin = numbers.length ? Math.min(...numbers) : null;
    crew.agents.forEach((agentName, a) => {
      const value = crew.hours[a][t];
      const td = el('td', value === rowMin ? 'is-min' : '');
      const label = `${agentName || `Agent ${a + 1}`} hours for ${task || `task ${t + 1}`}`;
      appendField(
        td,
        field('number', 'hour', label, value, { task: t, agent: a }),
        validation.fieldMessages.hours[a]?.[t],
        `msg-hour-${a}-${t}`,
      );
      tr.append(td);
    });
    body.append(tr);
  });
  renderTaskControls(crew.tasks.length);
  renderImportAndShare();
}

// The "×" button of one task row. Disabled at the minimum; the reason is shown as text by renderTaskControls.
function renderRemoveButton(task, index, count) {
  const button = el('button', 'remove-task', '\u00d7');
  button.type = 'button';
  button.dataset.action = 'remove-task';
  button.dataset.task = String(index);
  button.setAttribute('aria-label', `Remove ${task || `task ${index + 1}`}`);
  button.disabled = count <= TASK_MIN;
  return button;
}

// "+ Add task" under the table plus the count reason as text (not color alone).
// Fills #task-controls; creates it under the table if the page does not have it.
export function renderTaskControls(count) {
  let host = $('task-controls');
  if (!host) {
    host = el('div', 'task-controls');
    host.id = 'task-controls';
    const wrap = document.querySelector('#hours .table-wrap') ?? $('hours-table');
    wrap?.after(host);
  }
  const add = el('button', 'add-task', '+ Add task');
  add.type = 'button';
  add.dataset.action = 'add-task';
  add.disabled = count >= TASK_MAX;
  const reason = count >= TASK_MAX ? REASON_TASK_LIMIT : count <= TASK_MIN ? REASON_TASK_MINIMUM : '';
  const note = el('span', 'task-controls-reason', reason);
  note.id = 'task-controls-reason';
  note.hidden = !reason;
  if (reason) add.setAttribute('aria-describedby', note.id);
  host.replaceChildren(add, note);
}

// "Reset to sample" button in the table section. Events.js listens for data-action="reset".
export function renderResetButton() {
  return ensure(
    'reset-btn',
    () => {
      const button = el('button', 'btn btn-secondary', 'Reset to sample');
      button.type = 'button';
      button.dataset.action = 'reset';
      return button;
    },
    (button) => ($('hours') ?? $('hours-table')?.parentElement)?.append(button),
  );
}

// Container id for the segmented control. Created before the columns if the page lacks it.
export const AGENT_COUNT_ID = 'agent-count';

function agentCountContainer() {
  let container = $(AGENT_COUNT_ID);
  if (!container) {
    container = el('div');
    container.id = AGENT_COUNT_ID;
    const anchor = $('columns');
    if (anchor?.parentNode) anchor.parentNode.insertBefore(container, anchor);
    else document.body.append(container);
  }
  return container;
}

// "2 | 3 | 4 agents" segmented control. The current count has aria-pressed="true".
// Buttons carry data-count for one delegated listener in events.js.
export function renderAgentCountControl(count) {
  const container = agentCountContainer();
  container.replaceChildren();
  const group = el('div', 'agent-count-choices');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Number of agents');
  for (let n = AGENT_MIN; n <= AGENT_MAX; n++) {
    const on = n === count;
    const button = el('button', 'count-choice');
    button.type = 'button';
    button.dataset.count = String(n);
    button.setAttribute('aria-pressed', String(on));
    button.append(
      el('span', 'count-choice-num', String(n)),
      el('span', 'count-choice-label', 'agents'),
      el('span', 'count-choice-state', on ? 'Selected' : ''),
    );
    group.append(button);
  }
  container.append(group);
}

// Edited_State wording says the data is the visitor's; the Sample wording is restored when it matches again.
export function setGuidanceText(edited) {
  const set = (id, text) => {
    const node = $(id);
    if (node) node.textContent = text;
  };
  set('guidance', edited ? GUIDANCE_EDITED : GUIDANCE_SAMPLE);
  set('sim-label', edited ? LABEL_EDITED : LABEL_SAMPLE);
  set('hours-sim-label', edited ? HOURS_LABEL_EDITED : HOURS_LABEL_SAMPLE);
  const caption = document.querySelector('#hours-table caption');
  if (caption) caption.textContent = edited ? TABLE_CAPTION_EDITED : TABLE_CAPTION_SAMPLE;
}
