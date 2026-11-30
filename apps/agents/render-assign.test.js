// Tests for render-assign.js: Agent_Label tags, Token_Input, Status_Line. A small DOM stand-in, like render-import.test.js.
import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { agentLabel } from './assign.js';
import { renderSendSection, setSendStatus, showAgentLabelTags, clearAgentLabelTags } from './render-assign.js';

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.id = '';
    this.className = '';
    this.dataset = {};
    this.children = [];
    this.parentNode = null;
    this.attrs = new Map();
    this.hidden = false;
    this._text = '';
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentNode = this;
      this.children.push(node);
    }
  }
  after(node) {
    node.parentNode = this.parentNode;
    this.parentNode.children.splice(this.parentNode.children.indexOf(this) + 1, 0, node);
  }
  remove() {
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  get textContent() { return this._text + this.children.map((child) => child.textContent).join(''); }
  set textContent(value) {
    this.children = [];
    this._text = String(value);
  }
  walk() { return [this, ...this.children.flatMap((child) => child.walk())]; }
  hasClass(name) { return this.className.split(' ').includes(name); }
  querySelector(selector) {
    return this.walk().slice(1).find((n) => n.hasClass(selector.slice(1))) ?? null;
  }
}

let body;
let fairAgents;
function installDom(agentCount = 3) {
  body = new FakeElement('body');
  const hours = new FakeElement('section');
  hours.id = 'hours';
  fairAgents = new FakeElement('div');
  fairAgents.id = 'fair-agents';
  for (let i = 0; i < agentCount; i += 1) {
    const row = new FakeElement('div');
    row.className = 'agent-row';
    row.dataset.agent = String(i);
    const agentBody = new FakeElement('div');
    agentBody.className = 'agent-body';
    row.append(agentBody);
    fairAgents.append(row);
  }
  body.append(hours, fairAgents);
  globalThis.document = {
    createElement: (tag) => new FakeElement(tag),
    getElementById: (id) => body.walk().find((node) => node.id === id) ?? null,
    querySelector: () => null,
    querySelectorAll: (selector) => {
      if (selector === '#fair-agents .agent-row') return fairAgents.walk().filter((n) => n.hasClass('agent-row'));
      if (selector.startsWith('.')) return body.walk().filter((n) => n.hasClass(selector.slice(1)));
      return [];
    },
    body,
  };
}
beforeEach(() => installDom());

const byId = (id) => document.getElementById(id);
const tags = () => body.walk().filter((n) => n.hasClass('agent-label-tag'));
const names = ['Ana', 'Mo Li', 'Sam  Jay'];

describe('Agent_Label tag', () => {
  it('does not exist before a send', () => {
    expect(tags()).toEqual([]);
  });
  it('shows agentLabel(name) as its textContent in each agent row body', () => {
    showAgentLabelTags(names.map(agentLabel));
    const shownTags = tags();
    expect(shownTags.map((t) => t.textContent)).toEqual(names.map((n) => agentLabel(n)));
    for (const tag of shownTags) expect(tag.parentNode.hasClass('agent-body')).toBe(true);
  });
  it('is not duplicated when shown again, and a missing entry removes that row tag', () => {
    showAgentLabelTags(names.map(agentLabel));
    showAgentLabelTags([agentLabel('Ana'), undefined, agentLabel('Sam Jay')]);
    expect(tags().map((t) => t.textContent)).toEqual(['agent:ana', 'agent:sam-jay']);
  });
  it('is removed by clearAgentLabelTags', () => {
    showAgentLabelTags(names.map(agentLabel));
    clearAgentLabelTags();
    expect(tags()).toEqual([]);
  });
  // Feature: ghostcrew-github-assign, Property: tag text matches agentLabel for any name
  it('textContent equals agentLabel(name) for any names', () => {
    fc.assert(
      fc.property(fc.array(fc.string({ minLength: 1, maxLength: 12 }).filter((s) => s.trim() !== ''), { minLength: 1, maxLength: 3 }), (list) => {
        installDom(list.length);
        showAgentLabelTags(list.map(agentLabel));
        expect(tags().map((t) => t.textContent)).toEqual(list.map((n) => agentLabel(n)));
        clearAgentLabelTags();
        expect(tags()).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Send_Section', () => {
  beforeEach(() => { renderSendSection(); });
  it('has a password Token_Input with autocomplete off', () => {
    const input = byId('send-token');
    expect(input.tagName).toBe('INPUT');
    expect(input.type).toBe('password');
    expect(input.autocomplete).toBe('off');
  });
  it('has a Status_Line that is a live region', () => {
    const status = byId('send-status');
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
  });
  it('sets Status_Line text and clears it on empty text', () => {
    setSendStatus('Could not reach GitHub.');
    expect(byId('send-status').textContent).toBe('Could not reach GitHub.');
    setSendStatus('');
    expect(byId('send-status').textContent).toBe('');
  });
  it('is built once', () => {
    renderSendSection();
    expect(body.walk().filter((n) => n.id === 'send-section')).toHaveLength(1);
  });
});
