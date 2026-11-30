// render.js tests (task 8.7). No DOM library is installed in this repo, so a small stand-in for the few
// document features render.js uses is defined below. Fairness figures come from Kit calls, never from here.
import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { naiveSplit, roundRobin, totalCost, compareSlowest } from '../../kit/fair.js';
import { createCrewData, setTaskName, setHour, setAgentName, addTask, removeTask, setAgentCount, validateCrewData, setStrength } from './crew.js';
import { costRowLines } from './format.js';
import { TASK_MAX, TASK_MIN, REASON_TASK_LIMIT, REASON_TASK_MINIMUM, MSG_NAME_EMPTY, MSG_HOUR_INVALID,
  REASON_DEAL_DISABLED, IMPORT_LABEL, IMPORT_PLACEHOLDER, IMPORT_BUTTON, IMPORT_BUTTON_LOADING, COPY_LINK_BUTTON } from './data.js';
import {
  renderHoursTable, renderTaskControls,
} from './render-table.js';
import {
  renderImportForm, setImportLoading, setImportMessage,
  renderCopyLinkControls, setCopyLinkEnabled, showLinkField, hideLinkField,
} from './render-share.js';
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
  // Only what render-table.js uses: ".class" or a tag name, descendants only.
  querySelector(selector) {
    const match = selector.startsWith('.')
      ? (n) => n.className.split(' ').includes(selector.slice(1))
      : (n) => n.tagName === selector.toUpperCase();
    return this.walk().slice(1).find(match) ?? null;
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
    ['section', 'hours'],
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

// ---------- Import form and share link ----------

describe('import form (R1.2, R1.3, 8.8)', () => {
  const field = () => byId('import-repo');

  it('has a label tied to the input, the placeholder and the button text', () => {
    renderImportForm();
    const label = byId('import-form').all((n) => n.tagName === 'LABEL')[0];
    expect(label.textContent).toBe(IMPORT_LABEL);
    expect(label.htmlFor).toBe(field().id);
    expect(field().placeholder).toBe(IMPORT_PLACEHOLDER);
    expect(byId('import-btn').textContent).toBe(IMPORT_BUTTON);
  });

  it('is reused, not duplicated, by a second call', () => {
    renderImportForm();
    renderImportForm();
    expect(body.all((n) => n.id === 'import-form')).toHaveLength(1);
  });

  it('setImportLoading disables the button and shows Importing..., then restores it', () => {
    renderImportForm();
    setImportLoading(true);
    expect(byId('import-btn').disabled).toBe(true);
    expect(byId('import-btn').textContent).toBe(IMPORT_BUTTON_LOADING);
    expect(IMPORT_BUTTON_LOADING).toBe('Importing...');
    expect(byId('import-btn').getAttribute('aria-busy')).toBe('true');
    setImportLoading(false);
    expect(byId('import-btn').disabled).toBe(false);
    expect(byId('import-btn').textContent).toBe(IMPORT_BUTTON);
    expect(byId('import-btn').getAttribute('aria-busy')).toBeNull();
  });

  it('setImportMessage shows text and an empty string hides it', () => {
    renderImportForm();
    expect(byId('import-message').hidden).toBe(true);
    setImportMessage('Something happened.');
    expect(byId('import-message').textContent).toBe('Something happened.');
    expect(byId('import-message').hidden).toBe(false);
    setImportMessage('');
    expect(byId('import-message').textContent).toBe('');
    expect(byId('import-message').hidden).toBe(true);
  });
});

describe('share link controls (R7.1, 7.3, 9.1, 9.3)', () => {
  it('Copy link button carries the label and action', () => {
    renderCopyLinkControls();
    expect(byId('copy-link-btn').textContent).toBe(COPY_LINK_BUTTON);
    expect(byId('copy-link-btn').dataset.action).toBe('copy-link');
  });

  it('showLinkField fills a labelled field, and hideLinkField hides and clears it', () => {
    renderCopyLinkControls();
    const url = 'https://example.com/apps/agents/?crew=abc';
    showLinkField(url);
    const input = byId('link-field');
    expect(input.value).toBe(url);
    expect(input.readOnly).toBe(true);
    const label = byId('link-field-wrap').all((n) => n.tagName === 'LABEL')[0];
    expect(label.htmlFor).toBe('link-field');
    expect(label.textContent.length).toBeGreaterThan(0);
    expect(byId('link-field-wrap').hidden).toBe(false);
    hideLinkField();
    expect(byId('link-field-wrap').hidden).toBe(true);
    expect(input.value).toBe('');
  });
});

// Feature: ghostcrew-import-share, Property 7
describe('Property 7: Copy link availability tracks validateCrewData', () => {
  const opArb = fc.oneof(
    fc.record({ op: fc.constant('name'), t: fc.nat(11), v: fc.oneof(fc.string({ maxLength: 8 }), fc.constant(''), fc.constant('  ')) }),
    fc.record({ op: fc.constant('hour'), a: fc.nat(3), t: fc.nat(11), v: fc.oneof(fc.double({ min: -5, max: 30, noNaN: true }), fc.constantFrom('', 'abc', '0', '2.5')) }),
    fc.record({ op: fc.constant('add') }),
    fc.record({ op: fc.constant('remove'), t: fc.nat(11) }),
    fc.record({ op: fc.constant('agents'), n: fc.integer({ min: 0, max: 6 }) }),
  );
  const apply = (crew, o) => {
    switch (o.op) {
      case 'name': return setTaskName(crew, o.t % crew.tasks.length, o.v);
      case 'hour': return setHour(crew, o.a % crew.agents.length, o.t % crew.tasks.length, o.v);
      case 'add': return addTask(crew);
      case 'remove': return removeTask(crew, o.t % crew.tasks.length);
      default: return setAgentCount(crew, o.n);
    }
  };

  // **Validates: Requirements 7.1, 7.3, 9.1, 9.3**
  it('button is enabled exactly when the crew is valid, and the reason is the Deal reason', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 12 }), (ops) => {
        installDom();
        const crew = ops.reduce(apply, createCrewData());
        const { valid } = validateCrewData(crew);
        rendered(crew);
        setCopyLinkEnabled(valid, REASON_DEAL_DISABLED);
        const button = byId('copy-link-btn');
        const note = byId('copy-link-reason');
        expect(button.disabled).toBe(!valid);
        if (valid) {
          expect(note.hidden).toBe(true);
          expect(button.getAttribute('aria-describedby')).toBeNull();
        } else {
          expect(note.textContent).toBe(REASON_DEAL_DISABLED);
          expect(note.hidden).toBe(false);
          expect(button.getAttribute('aria-describedby')).toBe('copy-link-reason');
        }
      }),
      { numRuns: 100 },
    );
  });
});
// ---------- Strength_Select (ghostcrew-strengths) ----------
describe('Strength_Select', () => {
  const selects = () => body.all((n) => n.tagName === 'SELECT');
  const optionsOf = (select) => select.children.map((o) => o.textContent);
  it('shows one select per agent column with the options in order', () => {
    rendered(createCrewData());
    expect(selects()).toHaveLength(3);
    for (const select of selects()) {
      expect(optionsOf(select)).toEqual(['Front end', 'Back end', 'Infra', 'Docs', 'Testing', 'General']);
      expect(select.dataset.kind).toBe('strength');
    }
  });
  it('shows the visible text "Strength" in each agent column', () => {
    rendered(createCrewData());
    const labels = body.all((n) => n.className === 'strength-label');
    expect(labels.map((n) => n.textContent)).toEqual(['Strength', 'Strength', 'Strength']);
    for (const select of selects()) expect(select.parent.tagName).toBe('LABEL');
  });
  it('names each select "Strength for <agent>" and follows a rename', () => {
    rendered(createCrewData());
    expect(selects().map((s) => s.getAttribute('aria-label'))).toEqual(['Strength for Pixel', 'Strength for Sage', 'Strength for Bolt']);
    rendered(setAgentName(createCrewData(), 1, 'Nova'));
    expect(selects()[1].getAttribute('aria-label')).toBe('Strength for Nova');
  });
  it('selects the Strength of each agent and carries its index', () => {
    const crew = setStrength(createCrewData(), 2, 'testing');
    rendered(crew);
    selects().forEach((select, a) => {
      expect(select.dataset.agent).toBe(String(a));
      expect(select.children.filter((o) => o.selected).map((o) => o.value)).toEqual([crew.strengths[a]]);
    });
  });
  it('shows the same hour values after a Strength change', () => {
    const hourValues = () => inputs().filter((i) => i.dataset.kind === 'hour').map((i) => i.value);
    rendered(createCrewData());
    const before = hourValues();
    rendered(setStrength(createCrewData(), 0, 'docs'));
    expect(hourValues()).toEqual(before);
  });
});
