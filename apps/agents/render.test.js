// render.js tests (task 8.7). No DOM library is installed in this repo, so a small stand-in for the few
// document features render.js uses is defined below. Fairness figures come from Kit calls, never from here.
import { describe, it, expect, beforeEach } from 'vitest';
import { naiveSplit, roundRobin, totalCost, compareSlowest } from '../../kit/fair.js';
import { createCrewData, setTaskName, setHour, setAgentName, addTask, removeTask, validateCrewData } from './crew.js';
import { costRowLines } from './format.js';
import { TASK_MAX, TASK_MIN, REASON_TASK_LIMIT, REASON_TASK_MINIMUM, MSG_NAME_EMPTY, MSG_HOUR_INVALID } from './data.js';
import { renderHoursTable, renderTaskControls } from './render-table.js';
import { renderCostRow, clearCostRow } from './render-result.js';

// ---------- Minimal DOM stand-in ----------

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.id = '';
    this.className = '';
    this.dataset = {};
    this.style = { setProperty() { } };
    this.children = [];
    this.parent = null;
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this._text = '';
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }
  after(node) {
    node.parent = this.parent;
    this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, node);
  }
  setAttribute(name, value) {
    this.attrs.set(name, String(value));
  }
  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }
  removeAttribute(name) {
    this.attrs.delete(name);
  }
  get textContent() {
    return this._text + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value) {
    this.children = [];
    this._text = String(value);
  }
  walk() {
    return [this, ...this.children.flatMap((child) => child.walk())];
  }
  all(predicate) {
    return this.walk().filter(predicate);
  }
}

let body;

function installDom() {
  body = new FakeElement('body');
  for (const [tag, id] of [
    ['tr', 'hours-head'],
    ['tbody', 'hours-body'],
    ['div', 'task-controls'],
    ['div', 'headline-block'],
  ]) {
    const node = new FakeElement(tag);
    node.id = id;
    body.append(node);
  }
  globalThis.document = {
    createElement: (tag) => new FakeElement(tag),
    getElementById: (id) => body.walk().find((node) => node.id === id) ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
    body,
  };
}

const byId = (id) => document.getElementById(id);
const inputs = () => byId('hours-body').all((n) => n.tagName === 'INPUT');
const messages = () => body.all((n) => n.className === 'field-message');
const removeButtons = () => body.all((n) => n.dataset.action === 'remove-task');
const addButton = () => body.all((n) => n.dataset.action === 'add-task')[0];
const rendered = (crew) => renderHoursTable(crew, validateCrewData(crew));

// Cost and compare for a crew, from Kit calls only.
function kitFigures(crew) {
  const n = crew.agents.length;
  const naive = naiveSplit(crew.tasks, n);
  const fair = roundRobin(crew.tasks, crew.hours);
  return {
    cost: { naive: totalCost(crew.tasks, crew.hours, naive), fair: totalCost(crew.tasks, crew.hours, fair) },
    compare: compareSlowest(crew.tasks, crew.hours, naive, fair),
  };
}

beforeEach(installDom);

// ---------- Cost_Row ----------

describe('Cost_Row (R15.3)', () => {
  it.each([
    ['the Sample', (crew) => crew],
    ['an edited crew', (crew) => setHour(setTaskName(crew, 0, 'Renamed'), 1, 2, 9.5)],
  ])('shows the format.js text for %s', (_, edit) => {
    const crew = edit(createCrewData());
    const { cost, compare } = kitFigures(crew);
    const lines = costRowLines(cost, compare);
    renderCostRow(cost, compare);
    const row = byId('cost-row');
    expect(row.hidden).toBe(false);
    expect(row.children.map((c) => c.textContent)).toEqual([lines.total, lines.slowest]);
    expect(row.parent).toBe(byId('headline-block'));
  });

  it('clearCostRow empties and hides the row', () => {
    const { cost, compare } = kitFigures(createCrewData());
    renderCostRow(cost, compare);
    clearCostRow();
    expect(byId('cost-row').textContent).toBe('');
    expect(byId('cost-row').hidden).toBe(true);
  });
});

// ---------- Field messages ----------

describe('field messages (R8.4, R8.5)', () => {
  it('valid crew has no messages, aria-invalid or aria-describedby', () => {
    rendered(createCrewData());
    expect(messages()).toHaveLength(0);
    for (const input of inputs()) {
      expect(input.getAttribute('aria-invalid')).toBeNull();
      expect(input.getAttribute('aria-describedby')).toBeNull();
    }
  });

  it('an invalid name and hour show their fixed message linked to the field, and clear when fixed', () => {
    const bad = setHour(setTaskName(createCrewData(), 0, ''), 0, 1, 'abc');
    rendered(bad);
    expect(messages().map((m) => m.textContent).sort()).toEqual([MSG_HOUR_INVALID, MSG_NAME_EMPTY].sort());
    for (const note of messages()) {
      const field = inputs().find((i) => i.getAttribute('aria-describedby') === note.id);
      expect(field).toBeDefined();
      expect(field.getAttribute('aria-invalid')).toBe('true');
    }
    expect(inputs().filter((i) => i.getAttribute('aria-invalid') === 'true')).toHaveLength(2);

    rendered(createCrewData());
    expect(messages()).toHaveLength(0);
    expect(inputs().filter((i) => i.getAttribute('aria-invalid') !== null)).toHaveLength(0);
    expect(inputs().filter((i) => i.getAttribute('aria-describedby') !== null)).toHaveLength(0);
  });

  it('an empty agent name shows a message on the header field', () => {
    rendered(setAgentName(createCrewData(), 0, ''));
    const head = byId('hours-head').all((n) => n.className === 'field-message');
    expect(head.map((m) => m.textContent)).toEqual([MSG_NAME_EMPTY]);
  });
});

// ---------- Remove names and limits ----------

describe('Remove button names (R4.3)', () => {
  it('names follow renames and fall back for an empty name', () => {
    let crew = createCrewData();
    rendered(crew);
    expect(removeButtons().map((b) => b.getAttribute('aria-label'))).toEqual(crew.tasks.map((t) => `Remove ${t}`));
    crew = setTaskName(crew, 1, 'Polish brass');
    rendered(crew);
    expect(removeButtons()[1].getAttribute('aria-label')).toBe('Remove Polish brass');
    crew = setTaskName(crew, 1, '');
    rendered(crew);
    expect(removeButtons()[1].getAttribute('aria-label')).toBe('Remove task 2');
  });
});

describe('task count limits (R4.3)', () => {
  const grow = (target) => {
    let crew = createCrewData();
    while (crew.tasks.length < target) crew = addTask(crew);
    while (crew.tasks.length > target) crew = removeTask(crew, 0);
    return crew;
  };

  it('at the maximum Add is disabled with the limit text; removes stay enabled', () => {
    rendered(grow(TASK_MAX));
    expect(addButton().disabled).toBe(true);
    expect(byId('task-controls-reason').textContent).toBe(REASON_TASK_LIMIT);
    expect(byId('task-controls-reason').hidden).toBe(false);
    expect(removeButtons()).toHaveLength(TASK_MAX);
    expect(removeButtons().every((b) => !b.disabled)).toBe(true);
  });

  it('at the minimum every remove is disabled with the minimum text; Add stays enabled', () => {
    rendered(grow(TASK_MIN));
    expect(removeButtons()).toHaveLength(TASK_MIN);
    expect(removeButtons().every((b) => b.disabled)).toBe(true);
    expect(addButton().disabled).toBe(false);
    expect(byId('task-controls-reason').textContent).toBe(REASON_TASK_MINIMUM);
  });

  it('between the limits both are enabled and no reason shows', () => {
    rendered(createCrewData());
    expect(addButton().disabled).toBe(false);
    expect(removeButtons().every((b) => !b.disabled)).toBe(true);
    expect(byId('task-controls-reason').hidden).toBe(true);
    renderTaskControls(TASK_MAX);
    expect(addButton().disabled).toBe(true);
  });
});
