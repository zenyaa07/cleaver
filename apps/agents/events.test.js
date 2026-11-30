// Import and share event tests (task 6.4). Uses a small DOM stand-in like render.test.js, a Fake_Fetch
// and stubbed link functions. No real network, no real clipboard.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { ui, loadKit } from './state.js';
import { createCrewData } from './crew.js';
import { issuesToCrewData } from './import-crew.js';
import { encodeCrewData } from './share.js';
import {
  IMPORT_BUTTON, IMPORT_BUTTON_LOADING, IMPORT_REASON_MESSAGES, MSG_IMPORT_SUCCESS, MSG_LINK_COPIED, LINK_COPIED_VISIBLE_MS,
} from './data.js';
import { onImportSubmit, onCopyLink } from './events.js';
import { renderHoursTable } from './render-table.js';
import { renderImportForm, renderCopyLinkControls } from './render-share.js';

// ---------- Minimal DOM stand-in ----------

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
    this.value = '';
    this.focused = false;
    this._text = '';
  }
  get parentElement() { return this.parentNode; }
  get classList() {
    return { contains: (name) => this.className.split(' ').includes(name), add() { }, remove() { }, toggle() { } };
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentNode = this;
      this.children.push(node);
    }
  }
  insertBefore(node, ref) {
    node.parentNode = this;
    const at = this.children.indexOf(ref);
    this.children.splice(at < 0 ? this.children.length : at, 0, node);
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
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  removeAttribute(name) { this.attrs.delete(name); }
  addEventListener() { }
  focus() { this.focused = true; }
  select() { }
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
  querySelectorAll() { return []; }
}

// The live region records every non-empty text it is given, so announcements can be counted.
class LiveRegion extends FakeElement {
  constructor() {
    super('div');
    this.id = 'live-region';
    this.writes = [];
  }
  get textContent() { return this._text; }
  set textContent(value) {
    this._text = String(value);
    if (this._text !== '') this.writes.push(this._text);
  }
}

let body;
let live;
const BUILT_BY_RENDER = new Set([
  'import-form', 'import-btn', 'import-message', 'import-repo', 'copy-link-btn', 'copy-link-reason',
  'link-field-wrap', 'link-field', 'reset-btn',
]);

// Any id the code asks for that the page does not have is created on demand, so the real
// render functions run end to end without a browser.
function installDom() {
  body = new FakeElement('body');
  live = new LiveRegion();
  body.append(live);
  for (const [tag, id] of [
    ['tr', 'hours-head'], ['tbody', 'hours-body'], ['div', 'task-controls'], ['section', 'hours'],
  ]) {
    const node = new FakeElement(tag);
    node.id = id;
    body.append(node);
  }
  globalThis.document = {
    createElement: (tag) => new FakeElement(tag),
    getElementById(id) {
      let node = body.walk().find((n) => n.id === id);
      // Ids the render code builds itself (via ensure) must stay absent until it builds them.
      if (!node && !BUILT_BY_RENDER.has(id)) {
        node = new FakeElement('div');
        node.id = id;
        body.append(node);
      }
      return node;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    activeElement: null,
    body,
  };
}

const byId = (id) => document.getElementById(id);
const importMessage = () => byId('import-message');
const importButton = () => byId('import-btn');
const shownText = () => (importMessage().hidden ? '' : importMessage().textContent);

// ---------- Fakes ----------

const issueList = (n) => Array.from({ length: n }, (_, i) => ({ number: i + 1, title: `Issue ${i + 1}` }));
const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// Responses per failure reason, with the repo text each one needs.
const FAILURES = {
  invalid: { slug: 'not a slug', fetchFn: async () => { throw new Error('must not be called'); } },
  not_found: { slug: 'a/b', fetchFn: async () => response(404, { message: 'Not Found' }) },
  rate_limit: { slug: 'a/b', fetchFn: async () => response(403, { message: 'rate limit' }) },
  network: { slug: 'a/b', fetchFn: async () => { throw new TypeError('offline'); } },
  too_few: { slug: 'a/b', fetchFn: async () => response(200, issueList(1)) },
};

// A fetch that stays pending until `release` is called.
function pendingFetch(result) {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    await gate;
    return result;
  };
  return { fetchFn, release: () => release(), calls };
}

const submit = (slug, fetchFn) => onImportSubmit({ preventDefault() { } }, { fetchFn, readSlug: () => slug });
const settle = async () => { await vi.advanceTimersByTimeAsync(100); };
const announcements = () => live.writes.slice();

beforeAll(async () => {
  expect(await loadKit()).toBeNull();
});

beforeEach(() => {
  vi.useFakeTimers();
  installDom();
  ui.crew = createCrewData();
  ui.importing = false;
  ui.announceToken = 0;
  renderHoursTable(ui.crew);
});

afterEach(() => {
  vi.useRealTimers();
});

// ---------- Import ----------

describe('onImportSubmit', () => {
  it('shows "Importing..." while pending, ignores a second submit, and restores the label', async () => {
    const pending = pendingFetch(response(200, issueList(3)));
    const first = submit('a/b', pending.fetchFn);
    await Promise.resolve();
    expect(importButton().textContent).toBe(IMPORT_BUTTON_LOADING);
    expect(importButton().disabled).toBe(true);

    await submit('a/b', pending.fetchFn);
    expect(pending.calls).toHaveLength(1);

    pending.release();
    await first;
    expect(importButton().textContent).toBe(IMPORT_BUTTON);
    expect(importButton().disabled).toBe(false);
    expect(ui.importing).toBe(false);
  });

  it('restores the label after every failure reason', async () => {
    for (const { slug, fetchFn } of Object.values(FAILURES)) {
      await submit(slug, fetchFn);
      expect(importButton().textContent).toBe(IMPORT_BUTTON);
      expect(importButton().disabled).toBe(false);
    }
  });

  it('on success applies the crew, shows the success message and announces it once', async () => {
    const issues = issueList(4);
    await submit('a/b', async () => response(200, issues));
    await settle();
    const expected = MSG_IMPORT_SUCCESS.replace('{n}', '4');
    expect(expected).toBe('Imported 4 issues. Adjust the hours, then deal.');
    expect(ui.crew).toEqual(issuesToCrewData(issues, createCrewData(), { owner: 'a', name: 'b' }));
    expect(ui.crew.repo).toEqual({ owner: 'a', name: 'b' });
    expect(shownText()).toBe(expected);
    expect(announcements()).toEqual([expected]);
  });

  for (const [reason, { slug, fetchFn }] of Object.entries(FAILURES)) {
    it(`reason ${reason} shows its fixed message and announces once`, async () => {
      await submit(slug, fetchFn);
      await settle();
      expect(shownText()).toBe(IMPORT_REASON_MESSAGES[reason]);
      expect(announcements()).toEqual([IMPORT_REASON_MESSAGES[reason]]);
    });
  }

  it('a second submit clears the old message before the new request', async () => {
    await submit(FAILURES.not_found.slug, FAILURES.not_found.fetchFn);
    expect(shownText()).toBe(IMPORT_REASON_MESSAGES.not_found);
    const pending = pendingFetch(response(200, issueList(2)));
    const second = submit('a/b', pending.fetchFn);
    await Promise.resolve();
    expect(pending.calls).toHaveLength(1);
    expect(shownText()).toBe('');
    pending.release();
    await second;
  });

  it('only ever shows a fixed message, even when the fake returns hostile text', async () => {
    const hostile = '<img src=x onerror=alert(1)> Secret token';
    const fixed = new Set([...Object.values(IMPORT_REASON_MESSAGES), MSG_IMPORT_SUCCESS.replace('{n}', '2')]);
    const fakes = [
      async () => response(500, { message: hostile }),
      async () => response(404, { message: hostile }),
      async () => { throw new Error(hostile); },
      async () => response(200, { message: hostile }),
      async () => response(200, [{ number: 1, title: hostile }, { number: 2, title: hostile }]),
    ];
    for (const fetchFn of fakes) {
      await submit('a/b', fetchFn);
      expect(fixed.has(shownText())).toBe(true);
      expect(shownText()).not.toContain('Secret');
    }
  });

  it('Property 6: a failed import never changes Crew_Data', async () => {
    // Feature: ghostcrew-import-share, Property 6
    const crewArb = fc.record({
      tasks: fc.integer({ min: 2, max: 6 }),
      agents: fc.integer({ min: 2, max: 4 }),
    }).chain(({ tasks, agents }) => fc.record({
      tasks: fc.constant(Array.from({ length: tasks }, (_, i) => `Task ${i}`)),
      agents: fc.constant(Array.from({ length: agents }, (_, i) => `Agent ${i}`)),
      hours: fc.array(fc.array(fc.integer({ min: 0, max: 198 }).map((n) => n / 2), { minLength: tasks, maxLength: tasks }),
        { minLength: agents, maxLength: agents }),
    }));
    await fc.assert(
      fc.asyncProperty(crewArb, fc.constantFrom(...Object.keys(FAILURES)), async (crew, reason) => {
        ui.crew = crew;
        const before = structuredClone(crew);
        const { slug, fetchFn } = FAILURES[reason];
        await submit(slug, fetchFn);
        expect(ui.crew).toEqual(before);
        expect(ui.crew).toBe(crew);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------- Copy link ----------

describe('onCopyLink', () => {
  const URL_TEXT = 'https://example.test/agents/#abc';

  it('writes the share hash, then copies the URL, and announces "Link copied." once', async () => {
    const order = [];
    await onCopyLink({
      writeHash: (hash) => order.push(['write', hash]),
      copyUrl: async () => { order.push(['copy']); return true; },
      getHref: () => URL_TEXT,
    });
    expect(order).toEqual([['write', encodeCrewData(ui.crew)], ['copy']]);
    await settle();
    expect(announcements()).toEqual([MSG_LINK_COPIED]);
    expect(MSG_LINK_COPIED).toBe('Link copied.');
  });

  it('shows "Link copied." next to the button for about 3 seconds, then hides it', async () => {
    renderCopyLinkControls();
    await onCopyLink({ writeHash() { }, copyUrl: async () => true, getHref: () => URL_TEXT });
    const note = byId('link-copied-note');
    expect(LINK_COPIED_VISIBLE_MS).toBe(3000);
    expect(note.textContent).toBe(MSG_LINK_COPIED);
    expect(note.hidden).toBe(false);
    await vi.advanceTimersByTimeAsync(LINK_COPIED_VISIBLE_MS - 100);
    expect(note.hidden).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(note.hidden).toBe(true);
    expect(announcements()).toEqual([MSG_LINK_COPIED]);
  });
  it('on clipboard failure shows the Link_Field with the full URL and no error text', async () => {
    await onCopyLink({ writeHash() { }, copyUrl: async () => false, getHref: () => URL_TEXT });
    await settle();
    const wrap = byId('link-field-wrap');
    expect(wrap.hidden).toBe(false);
    expect(wrap.querySelector('input').value).toBe(URL_TEXT);
    expect(wrap.querySelector('input').focused).toBe(true);
    expect(announcements()).toEqual([]);
    expect(shownText()).toBe('');
  });

  it('hides the Link_Field after a later clipboard success', async () => {
    await onCopyLink({ writeHash() { }, copyUrl: async () => false, getHref: () => URL_TEXT });
    await onCopyLink({ writeHash() { }, copyUrl: async () => true, getHref: () => URL_TEXT });
    expect(byId('link-field-wrap').hidden).toBe(true);
  });
});
