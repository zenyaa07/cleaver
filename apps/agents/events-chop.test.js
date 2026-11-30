// Tests for the deal chop: events-chop.js and render-chop.js with a small DOM stand-in.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { withChop } from './events-chop.js';
import { ui } from './state.js';
import { CHOP_MS } from './data.js';
class FakeElement {
  constructor(id = '') {
    Object.assign(this, { id, dataset: {}, children: [], parentNode: null, hidden: false, disabled: false, innerHTML: '' });
    this.attrs = new Map();
    this.listeners = [];
    const cls = new Set();
    this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) };
    Object.defineProperty(this, 'className', { set: (v) => String(v).split(' ').filter(Boolean).forEach((c) => cls.add(c)) });
  }
  append(node) { node.parentNode = this; this.children.push(node); }
  remove() { if (!this.parentNode) return; this.parentNode.children = this.parentNode.children.filter((c) => c !== this); this.parentNode = null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  addEventListener(type, fn) { this.listeners.push(fn); }
  click() { this.listeners.forEach((fn) => fn({ target: this })); }
  focus() { globalThis.document.activeElement = this; }
  walk() { return [this, ...this.children.flatMap((c) => c.walk())]; }
}
let nodes;
const chop = () => nodes.pool.walk().find((n) => n.id === 'deal-chop') ?? null;
function install(reduced = false) {
  nodes = Object.fromEntries(['pool', 'deal-btn', 'skip-btn', 'replay-btn'].map((id) => [id, new FakeElement(id)]));
  globalThis.document = {
    activeElement: null,
    createElement: () => new FakeElement(),
    getElementById: (id) => nodes[id] ?? chop(),
  };
  globalThis.matchMedia = () => ({ matches: reduced });
}
beforeEach(() => {
  vi.useFakeTimers();
  install();
  ui.chop.timer = null;
  ui.player.phase = 'idle';
  ui.currentState = { picks: [] };
});
afterEach(() => {
  clearTimeout(ui.chop.timer);
  ui.chop.timer = null;
  vi.useRealTimers();
  delete globalThis.matchMedia;
});
describe('deal chop', () => {
  it('shows the Cleaver over the pool, then removes it and starts the deal', () => {
    const deal = vi.fn();
    withChop(deal)();
    const node = chop();
    expect(node).not.toBe(null);
    expect(node.parentNode).toBe(nodes.pool);
    expect(node.innerHTML).toContain('class="cleaver"');
    expect(node.getAttribute('aria-hidden')).toBe('true');
    expect(nodes.pool.classList.contains('is-chopping')).toBe(true);
    expect(nodes['deal-btn'].disabled).toBe(true);
    expect(nodes['skip-btn'].hidden).toBe(false);
    expect(document.activeElement).toBe(nodes['skip-btn']);
    vi.advanceTimersByTime(CHOP_MS - 1);
    expect(deal).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(deal).toHaveBeenCalledTimes(1);
    expect(chop()).toBe(null);
    expect(nodes.pool.classList.contains('is-chopping')).toBe(false);
    expect(ui.chop.timer).toBe(null);
  });
  it('the chop lasts 650ms, inside the 600-700ms budget', () => {
    expect(CHOP_MS).toBe(650);
  });
  it('a second Deal click during the chop is ignored', () => {
    const deal = vi.fn();
    const run = withChop(deal);
    run();
    run();
    vi.runAllTimers();
    expect(deal).toHaveBeenCalledTimes(1);
  });
  it('Skip during the chop ends it at once and starts the deal', () => {
    const deal = vi.fn();
    withChop(deal)();
    nodes['skip-btn'].click();
    expect(chop()).toBe(null);
    expect(deal).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(deal).toHaveBeenCalledTimes(1);
  });
  it('Skip outside the chop does nothing here', () => {
    const deal = vi.fn();
    withChop(deal);
    nodes['skip-btn'].click();
    expect(deal).not.toHaveBeenCalled();
  });
  it('reduced motion: no chop, the deal runs at once', () => {
    install(true);
    const deal = vi.fn();
    withChop(deal)();
    expect(deal).toHaveBeenCalledTimes(1);
    expect(chop()).toBe(null);
    expect(ui.chop.timer).toBe(null);
  });
  it('no chop while picks are playing or with nothing to deal', () => {
    const deal = vi.fn();
    ui.player.phase = 'playing';
    withChop(deal)();
    ui.player.phase = 'idle';
    ui.currentState = null;
    withChop(deal)();
    expect(deal).toHaveBeenCalledTimes(2);
    expect(chop()).toBe(null);
  });
});
