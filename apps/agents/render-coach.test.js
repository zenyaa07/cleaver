// Tests for render-coach.js and events-coach.js with a small DOM stand-in.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { showCoachLine, setCoachHidden, mountCoach, revealControl, clearGlow } from './render-coach.js';
import { makeCoachHandlers } from './events-coach.js';
import { ui } from './state.js';
import { COACH_LINES } from './data.js';
class FakeElement {
  constructor(tag) {
    Object.assign(this, { tagName: tag.toUpperCase(), id: '', dataset: {}, children: [], parentNode: null, hidden: false, offsetWidth: 0, _text: '', innerHTML: '' });
    this.attrs = new Map();
    const owner = this;
    this._cls = new Set();
    this.classList = {
      add: (c) => owner._cls.add(c), remove: (c) => owner._cls.delete(c), contains: (c) => owner._cls.has(c),
    };
  }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(' ').filter(Boolean)); }
  append(...nodes) { for (const n of nodes) { n.parentNode = this; this.children.push(n); } }
  insertBefore(node) { node.parentNode = this; this.children.unshift(node); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  removeAttribute(k) { this.attrs.delete(k); }
  focus(opts) { globalThis.document.active = this; this.focusOpts = opts; }
  scrollIntoView(opts) { this.scrolled = opts; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children = []; this._text = String(v); }
  walk() { return [this, ...this.children.flatMap((c) => c.walk())]; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  querySelectorAll(sel) {
    const [base, not] = sel.split(':not(');
    const last = base.trim().split(' ').pop();
    const bad = not ? not.replace(')', '').slice(1) : null;
    const match = last.startsWith('#') ? (n) => n.id === last.slice(1) : (n) => n._cls.has(last.slice(1));
    return this.walk().slice(1).filter((n) => match(n) && (!bad || !n._cls.has(bad)));
  }
}
let root;
const byId = (id) => root.walk().find((n) => n.id === id) ?? null;
const live = () => byId('ghost-coach-text').querySelector('.is-live');
const lineOf = () => live().querySelector('.ghost-coach-line').textContent;
function install(reduced = false) {
  root = new FakeElement('body');
  for (const id of ['page', 'hours', 'hours-title', 'replay-btn', 'hours-body', 'import-repo', 'kiro-textarea', 'deal-btn', 'copy-link-btn']) {
    const n = new FakeElement('div');
    n.id = id;
    root.append(n);
  }
  byId('replay-btn').disabled = true;
  globalThis.document = {
    createElement: (t) => new FakeElement(t),
    getElementById: byId,
    querySelector: (sel) => root.querySelector(sel),
    querySelectorAll: (sel) => root.querySelectorAll(sel),
  };
  globalThis.matchMedia = () => ({ matches: reduced });
}
beforeEach(() => {
  install();
  Object.assign(ui.coach, { step: 1, text: '', imported: false, touched: false, reviewed: false, dealt: false, hidden: false });
  ui.coach.sourceChosen = false;
  ui.currentState = {};
  ui.crew = { origins: [] };
});
afterEach(() => { vi.useRealTimers(); delete globalThis.matchMedia; });
describe('coach strip', () => {
  it('shows the line and crossfades to the next one with a hop', () => {
    showCoachLine(COACH_LINES[0]);
    expect(live().textContent).toBe(`Coach${COACH_LINES[0]}`);
    const mascot = byId('ghost-coach').querySelector('.ghost-coach-mascot');
    expect(mascot.innerHTML).toContain('class="cleaver"'); // the Cleaver is the coach, the ghosts are the agents
    expect(mascot.classList.contains('is-hopping')).toBe(false);
    showCoachLine(COACH_LINES[1]);
    expect(live().textContent).toBe(`Coach${COACH_LINES[1]}`);
    expect(byId('ghost-coach-text').querySelectorAll('.is-live')).toHaveLength(1);
    expect(mascot.classList.contains('is-hopping')).toBe(true);
  });
  it('shows the step counter in its own span, apart from the line', () => {
    showCoachLine(COACH_LINES[1], 'Step 2 of 4');
    const layer = live();
    expect(layer.querySelector('.ghost-coach-step').textContent).toBe('Step 2 of 4');
    expect(layer.querySelector('.ghost-coach-line').textContent).toBe(COACH_LINES[1]);
    expect(layer.querySelector('.ghost-coach-label').textContent).toBe('Coach \u00B7 Step 2 of 4');
  });
  it('a new line replays the dock glow pulse; the first line does not', () => {
    showCoachLine(COACH_LINES[0], 'Step 1 of 4');
    expect(byId('ghost-coach').classList.contains('is-shining')).toBe(false);
    expect(byId('ghost-coach').classList.contains('is-entering')).toBe(true);
    showCoachLine(COACH_LINES[1], 'Step 2 of 4');
    expect(byId('ghost-coach').classList.contains('is-shining')).toBe(true);
  });
  it('builds the dock once, at the end of the page, with room under the controls', () => {
    mountCoach();
    mountCoach();
    const page = byId('page');
    expect(page.children.filter((c) => c.id === 'ghost-coach')).toHaveLength(1);
    expect(page.classList.contains('has-coach-dock')).toBe(true);
  });
  it('Hide hides the strip and keeps it hidden on later lines', () => {
    showCoachLine(COACH_LINES[0]);
    const h = makeCoachHandlers();
    const hide = byId('ghost-coach').querySelector('.ghost-coach-hide');
    h.onHideClick({ target: { closest: (s) => (s.includes('hide-coach') ? hide : null) } });
    expect(byId('ghost-coach').hidden).toBe(true);
    expect(byId('page').classList.contains('has-coach-dock')).toBe(false);
    expect(ui.coach.hidden).toBe(true);
    expect(byId('hours-title').getAttribute('tabindex')).toBe('-1');
    h.onTableChanged();
    expect(byId('ghost-coach').hidden).toBe(true);
  });
  it('reduced motion: attribute set and no hop', () => {
    install(true);
    showCoachLine(COACH_LINES[0]);
    showCoachLine(COACH_LINES[1]);
    expect(byId('ghost-coach').dataset.reducedMotion).toBe('true');
    expect(byId('ghost-coach').classList.contains('is-entering')).toBe(false);
    expect(byId('ghost-coach').classList.contains('is-shining')).toBe(false);
    expect(byId('ghost-coach').querySelector('.ghost-coach-mascot').classList.contains('is-hopping')).toBe(false);
  });
  it('setCoachHidden(false) shows it again', () => {
    setCoachHidden(true);
    setCoachHidden(false);
    expect(byId('ghost-coach').hidden).toBe(false);
    expect(byId('page').classList.contains('has-coach-dock')).toBe(true);
  });
});
describe('coach events', () => {
  it('follows the visit and announces once per change', () => {
    vi.useFakeTimers();
    const announce = vi.fn();
    const h = makeCoachHandlers(announce);
    h.refresh();
    expect(lineOf()).toBe(COACH_LINES[0]);
    h.onTableChanged();
    h.onTableChanged();
    expect(lineOf()).toBe(COACH_LINES[1]);
    h.onFocusOut({ target: { closest: () => ({}) }, relatedTarget: null });
    expect(lineOf()).toBe(COACH_LINES[2]);
    expect(lineOf()).toBe('Cleaver deals the tasks. Each ghost takes turns picking.');
    byId('replay-btn').disabled = false;
    h.onReplayChanged();
    expect(lineOf()).toBe(COACH_LINES[3]);
    vi.runAllTimers();
    expect(announce.mock.calls.map((c) => c[0])).toEqual([`Step 4 of 4. ${COACH_LINES[3]}`]);
  });
  it('announces each step that stays current', () => {
    vi.useFakeTimers();
    const announce = vi.fn();
    const h = makeCoachHandlers(announce);
    h.onTableChanged();
    vi.runAllTimers();
    expect(announce).toHaveBeenCalledWith(`Step 2 of 4. ${COACH_LINES[1]}`);
    expect(announce).toHaveBeenCalledTimes(1);
  });
  it('an import moves to step 2 and stays quiet when hidden', () => {
    vi.useFakeTimers();
    const announce = vi.fn();
    ui.crew = { origins: [{ kind: 'imported' }] };
    ui.coach.hidden = true;
    makeCoachHandlers(announce).onTableChanged();
    vi.runAllTimers();
    expect(ui.coach.step).toBe(2);
    expect(announce).not.toHaveBeenCalled();
  });
});
describe('Show me', () => {
  const click = (h, action) => h.onShowClick({ target: { closest: (s) => (s.includes(action) ? {} : null) } });
  it('picks the control for each step, scrolls, focuses and glows', () => {
    const cases = [
      [{}, null], // step 1, no source: the source buttons (none exist in this DOM)
      [{ sourceChosen: true }, 'import-repo', 'github'],
      [{ sourceChosen: true }, 'kiro-textarea', 'kiro'],
      [{ touched: true }, null], // step 2: no Strength select in this DOM
      [{ touched: true, reviewed: true }, 'deal-btn'],
      [{ dealt: true }, 'copy-link-btn'],
    ];
    for (const [flags, id, source] of cases) {
      Object.assign(ui.coach, { step: 1, sourceChosen: false, touched: false, reviewed: false, dealt: false }, flags);
      if (source) ui.source = source;
      document.active = null;
      const h = makeCoachHandlers();
      click(h, 'show-coach-target');
      if (!id) { expect(document.active ?? null).toBe(null); continue; }
      const node = byId(id);
      expect(document.active).toBe(node);
      expect(node.scrolled).toEqual({ behavior: 'smooth', block: 'center' });
      expect(node.classList.contains('coach-glow')).toBe(true);
      clearGlow();
    }
    ui.source = 'github';
  });
  it('the glow class is added, then removed after 2 seconds', () => {
    vi.useFakeTimers();
    Object.assign(ui.coach, { dealt: true });
    click(makeCoachHandlers(), 'show-coach-target');
    const node = byId('copy-link-btn');
    expect(node.classList.contains('coach-glow')).toBe(true);
    vi.advanceTimersByTime(1999);
    expect(node.classList.contains('coach-glow')).toBe(true);
    vi.advanceTimersByTime(2);
    expect(node.classList.contains('coach-glow')).toBe(false);
  });
  it('reduced motion: instant scroll, focus moves, no glow', () => {
    install(true);
    const node = revealControl('#deal-btn');
    expect(node.scrolled.behavior).toBe('auto');
    expect(document.active).toBe(node);
    expect(node.classList.contains('coach-glow')).toBe(false);
  });
  it('does not focus a disabled control, and does nothing for a missing one', () => {
    const node = byId('deal-btn');
    node.disabled = true;
    expect(revealControl('#deal-btn')).toBe(node);
    expect(document.active ?? null).toBe(null);
    expect(revealControl('#nowhere')).toBe(null);
  });
  it('choosing a source changes the line within step 1', () => {
    const h = makeCoachHandlers();
    h.refresh();
    expect(live().textContent).toContain(COACH_LINES[0]);
    ui.source = 'kiro';
    h.onSourceClick({ target: { closest: () => ({ dataset: { source: 'kiro' } }) } });
    expect(live().textContent).toContain('untick Only unfinished tasks');
    expect(live().querySelector('.ghost-coach-step').textContent).toBe('Step 1 of 4');
    ui.source = 'github';
  });
});
