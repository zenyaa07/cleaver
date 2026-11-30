// Tests for render-import.js: Area tag, Source note, Re-estimate button. A small DOM stand-in, like render.test.js.
import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { createCrewData } from './crew.js';
import { renderHoursTable } from './render-table.js';
import { renderImportControls, renderAreaTag, setSourceChosen, setKiroMessage } from './render-import.js';
import { renderImportForm } from './render-share.js';
import { AREA_KEYS, AREA_LABELS, SOURCE_NOTE, REESTIMATE_BUTTON, KIRO_TEXTAREA_LABEL, KIRO_UNFINISHED_LABEL, KIRO_BUTTON } from './data.js';
class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.id = '';
    this.className = '';
    this.dataset = {};
    this.style = { setProperty() { } };
    this.children = [];
    this.parentNode = null;
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this._text = '';
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentNode = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }
  after(node) {
    node.parentNode = this.parentNode;
    this.parentNode.children.splice(this.parentNode.children.indexOf(this) + 1, 0, node);
  }
  insertBefore(node, ref) {
    node.parentNode = this;
    this.children.splice(this.children.indexOf(ref), 0, node);
  }
  remove() {
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  removeAttribute(name) { this.attrs.delete(name); }
  get textContent() { return this._text + this.children.map((child) => child.textContent).join(''); }
  set textContent(value) {
    this.children = [];
    this._text = String(value);
  }
  walk() { return [this, ...this.children.flatMap((child) => child.walk())]; }
  querySelector(selector) {
    const match = selector.startsWith('.')
      ? (n) => n.className.split(' ').includes(selector.slice(1))
      : (n) => n.tagName === selector.toUpperCase();
    return this.walk().slice(1).find(match) ?? null;
  }
  querySelectorAll(selector) {
    return this.walk().slice(1).filter((n) => n.className.split(' ').includes(selector.slice(1)));
  }
  all(predicate) { return this.walk().filter(predicate); }
}
let body;
function installDom() {
  body = new FakeElement('body');
  for (const [tag, id] of [['tr', 'hours-head'], ['tbody', 'hours-body'], ['div', 'task-controls'], ['section', 'hours']]) {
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
beforeEach(installDom);
const byId = (id) => document.getElementById(id);
const tagsByRow = () => byId('hours-body').children.map((tr) => tr.all((n) => n.className === 'area-tag').map((n) => n.textContent));
const withOrigins = (specs) => {
  const base = createCrewData();
  const origins = base.tasks.map((_, t) => {
    const spec = specs[t % specs.length];
    return spec === 'manual' ? { kind: 'manual' } : { kind: 'imported', area: spec };
  });
  return { ...base, origins };
};
const shown = (node) => node !== null && node.hidden === false;
describe('Area_Tag', () => {
  it('shows the Area name for an imported row with an Area', () => {
    renderHoursTable(withOrigins(['backend']));
    for (const tags of tagsByRow()) expect(tags).toEqual(['Back end']);
  });
  it('shows nothing for an imported row with no Area', () => {
    renderHoursTable(withOrigins([null]));
    for (const tags of tagsByRow()) expect(tags).toEqual([]);
  });
  it('shows nothing for a manual row', () => {
    renderHoursTable(createCrewData());
    for (const tags of tagsByRow()) expect(tags).toEqual([]);
  });
  it('keeps the tag in the same cell as the task name input', () => {
    renderHoursTable(withOrigins(['docs']));
    const cell = byId('hours-body').children[0].children[0];
    expect(cell.all((n) => n.className === 'area-tag')).toHaveLength(1);
    expect(cell.all((n) => n.dataset.kind === 'task-name')).toHaveLength(1);
  });
  it('replaces an existing tag when called again on the same cell', () => {
    const cell = new FakeElement('th');
    renderAreaTag(cell, { kind: 'imported', area: 'docs' });
    renderAreaTag(cell, { kind: 'imported', area: 'infra' });
    expect(cell.all((n) => n.className === 'area-tag').map((n) => n.textContent)).toEqual(['Infra']);
    renderAreaTag(cell, { kind: 'manual' });
    expect(cell.all((n) => n.className === 'area-tag')).toEqual([]);
  });
  // Feature: ghostcrew-strengths, Property 21
  it('is absent, present with the Area name, or absent, and never shows raw label or title text', () => {
    const spec = fc.oneof(fc.constant('manual'), fc.constant(null), fc.constantFrom(...AREA_KEYS));
    fc.assert(
      fc.property(fc.array(spec, { minLength: 1, maxLength: 4 }), fc.string({ minLength: 3, maxLength: 12 }), (specs, title) => {
        installDom();
        const crew = withOrigins(specs);
        crew.tasks[0] = `zz${title}`;
        renderHoursTable(crew);
        crew.origins.forEach((origin, t) => {
          const expected = origin.kind === 'imported' && origin.area ? [AREA_LABELS[origin.area]] : [];
          expect(tagsByRow()[t]).toEqual(expected);
        });
        for (const tags of tagsByRow()) for (const text of tags) expect(Object.values(AREA_LABELS)).toContain(text);
      }),
    );
  });
});
describe('Source_Note and Reestimate_Button', () => {
  it('shows the fixed Source_Note and the button when a row is imported', () => {
    renderImportControls(withOrigins(['manual', 'api']));
    expect(shown(byId('source-note'))).toBe(true);
    expect(byId('source-note').textContent).toBe('Starting hours come from task keywords and agent strengths. Edit any hour.');
    expect(byId('source-note').textContent).toBe(SOURCE_NOTE);
    expect(shown(byId('reestimate-btn'))).toBe(true);
    expect(byId('reestimate-btn').textContent).toBe('Re-estimate hours');
    expect(byId('reestimate-btn').textContent).toBe(REESTIMATE_BUTTON);
  });
  it('hides both for a crew with only manual rows, and again after a reset', () => {
    renderImportControls(withOrigins(['docs']));
    renderImportControls(createCrewData());
    expect(shown(byId('source-note'))).toBe(false);
    expect(shown(byId('reestimate-btn'))).toBe(false);
  });
  it('hides both for a crew with no origins at all', () => {
    renderImportControls({ tasks: ['a'], agents: ['x'], hours: [[1]] });
    expect(shown(byId('source-note'))).toBe(false);
    expect(shown(byId('reestimate-btn'))).toBe(false);
  });
  it('builds each control once and reuses it', () => {
    renderImportControls(withOrigins(['docs']));
    renderImportControls(withOrigins(['docs']));
    expect(body.all((n) => n.id === 'source-note')).toHaveLength(1);
    expect(body.all((n) => n.id === 'reestimate-btn')).toHaveLength(1);
  });
  // Feature: ghostcrew-strengths, Property 22
  it('both show exactly when at least one row is imported', () => {
    const spec = fc.oneof(fc.constant('manual'), fc.constant(null), fc.constantFrom(...AREA_KEYS));
    fc.assert(
      fc.property(fc.array(spec, { minLength: 1, maxLength: 9 }), (specs) => {
        installDom();
        const crew = withOrigins(specs);
        renderImportControls(crew);
        const any = crew.origins.some((o) => o.kind === 'imported');
        expect(shown(byId('source-note'))).toBe(any);
        expect(shown(byId('reestimate-btn'))).toBe(any);
      }),
    );
  });
});

// ---------- Source_Control and Kiro_Form (ghostcrew-strengths) ----------
describe('Source_Control', () => {
  const buttons = () => byId('source-control').all((n) => n.tagName === 'BUTTON');
  beforeEach(() => {
    renderImportForm(); // the GitHub form the control sits next to
    renderImportControls(createCrewData());
  });
  it('offers GitHub issues and Kiro tasks.md with GitHub chosen on load', () => {
    expect(buttons().map((b) => b.querySelector('.source-choice-label').textContent)).toEqual(['GitHub issues', 'Kiro tasks.md']);
    expect(buttons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(buttons().map((b) => b.querySelector('.source-choice-state').textContent)).toEqual(['Selected', '']);
    expect(byId('import-form').hidden).toBe(false);
    expect(byId('kiro-form').hidden).toBe(true);
  });
  it('shows the Kiro form and hides the GitHub form when Kiro is chosen, and back', () => {
    setSourceChosen('kiro');
    expect(buttons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(byId('import-form').hidden).toBe(true);
    expect(byId('kiro-form').hidden).toBe(false);
    setSourceChosen('github');
    expect(byId('import-form').hidden).toBe(false);
    expect(byId('kiro-form').hidden).toBe(true);
  });
  it('sits before the GitHub form and the Kiro form after it', () => {
    const order = byId('hours').children.map((n) => n.id);
    expect(order.indexOf('source-control')).toBeLessThan(order.indexOf('import-form'));
    expect(order.indexOf('kiro-form')).toBe(order.indexOf('import-form') + 1);
  });
  it('keeps typed text in both forms when the source changes or the controls render again', () => {
    byId('kiro-textarea').value = 'typed tasks';
    byId('import-repo').value = 'octo/hello';
    setSourceChosen('kiro');
    renderImportControls(createCrewData(), 'kiro');
    setSourceChosen('github');
    expect(byId('kiro-textarea').value).toBe('typed tasks');
    expect(byId('import-repo').value).toBe('octo/hello');
    expect(body.all((n) => n.id === 'kiro-textarea')).toHaveLength(1);
  });
});
describe('Kiro_Form', () => {
  beforeEach(() => {
    renderImportForm();
    renderImportControls(createCrewData());
  });
  it('has a labelled textarea, a labelled checkbox that is on by default, and the Import tasks button', () => {
    const label = byId('kiro-form').all((n) => n.tagName === 'LABEL' && n.htmlFor === 'kiro-textarea');
    expect(label.map((n) => n.textContent)).toEqual([KIRO_TEXTAREA_LABEL]);
    expect(byId('kiro-textarea').tagName).toBe('TEXTAREA');
    const box = byId('kiro-unfinished');
    expect(box.type).toBe('checkbox');
    expect(box.checked).toBe(true);
    expect(box.parentNode.textContent).toBe(KIRO_UNFINISHED_LABEL);
    expect(byId('kiro-btn').textContent).toBe(KIRO_BUTTON);
    expect(byId('kiro-btn').type).toBe('submit');
  });
  it('shows and hides its message', () => {
    expect(byId('kiro-message').hidden).toBe(true);
    setKiroMessage('Need at least 2 tasks.');
    expect(byId('kiro-message').hidden).toBe(false);
    expect(byId('kiro-message').textContent).toBe('Need at least 2 tasks.');
    setKiroMessage('');
    expect(byId('kiro-message').hidden).toBe(true);
  });
  it('points the textarea at its message', () => {
    expect(byId('kiro-textarea').getAttribute('aria-describedby')).toBe('kiro-message');
  });
});
