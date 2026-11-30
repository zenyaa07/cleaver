// Tests for render-coach.js and events-coach.js with a small DOM stand-in.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { showCoachLine, setCoachHidden, mountCoach } from './render-coach.js';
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
  focus() { globalThis.document.active = this; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children = []; this._text = String(v); }
  walk() { return [this, ...this.children.flatMap((c) => c.walk())]; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  querySelectorAll(sel) {
    const [base, not] = sel.split(':not(');
    const cls = base.slice(1);
    const bad = not ? not.replace(')', '').slice(1) : null;
    return this.walk().slice(1).filter((n) => n._cls.has(cls) && (!bad || !n._cls.has(bad)));
  }
}
let root;
const byId = (id) => root.walk().find((n) => n.id === id) ?? null;
const live = () => byId('ghost-coach-text').querySelector('.is-live');
function install(reduced = false) {
  root = new FakeElement('body');
  for (const id of ['page', 'hours', 'hours-title', 'replay-btn', 'hours-body']) {
    const n = new FakeElement('div');
    n.id = id;
    root.append(n);
  }
  byId('replay-btn').disabled = true;
  globalThis.document = { createElement: (t) => new FakeElement(t), getElementById: byId };
  globalThis.matchMedia = () => ({ matches: reduced });
}
beforeEach(() => {
  install();
  Object.assign(ui.coach, { step: 1, imported: false, touched: false, reviewed: false, dealt: false, hidden: false });
  ui.currentState = {};
  ui.crew = { origins: [] };
});
afterEach(() => { vi.useRealTimers(); delete globalThis.matchMedia; });
describe('coach strip', () => {
  it('shows the line and crossfades to the next one with a hop', () => {
    showCoachLine(COACH_LINES[0]);
    expect(live().textContent).toBe(COACH_LINES[0]);
    const mascot = byId('ghost-coach').querySelector('.ghost-coach-mascot');
    expect(mascot.classList.contains('is-hopping')).toBe(false);
    showCoachLine(COACH_LINES[1]);
    expect(live().textContent).toBe(COACH_LINES[1]);
    expect(byId('ghost-coach-text').querySelectorAll('.is-live')).toHaveLength(1);
    expect(mascot.classList.contains('is-hopping')).toBe(true);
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
    expect(live().textContent).toBe(COACH_LINES[0]);
    h.onTableChanged();
    h.onTableChanged();
    expect(live().textContent).toBe(COACH_LINES[1]);
    h.onFocusOut({ target: { closest: () => ({}) }, relatedTarget: null });
    expect(live().textContent).toBe(COACH_LINES[2]);
    byId('replay-btn').disabled = false;
    h.onReplayChanged();
    expect(live().textContent).toBe(COACH_LINES[3]);
    vi.runAllTimers();
    expect(announce.mock.calls.map((c) => c[0])).toEqual([COACH_LINES[3]]);
  });
  it('announces each step that stays current', () => {
    vi.useFakeTimers();
    const announce = vi.fn();
    const h = makeCoachHandlers(announce);
    h.onTableChanged();
    vi.runAllTimers();
    expect(announce).toHaveBeenCalledWith(COACH_LINES[1]);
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
