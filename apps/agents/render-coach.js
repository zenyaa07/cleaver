// Ghost coach dock: builds it, crossfades the line, hops the Cleaver, hides it. No listeners, no state.
import { cleaverSvg } from './cleaver.js';
import { COACH_HIDE_LABEL, COACH_HIDE_ARIA, COACH_SHOW_LABEL, COACH_SHOW_ARIA, COACH_REGION_LABEL } from './data.js';
import { $, el, ensure, prefersReducedMotion } from './render-util.js';
const COACH_NAME = 'Coach'; // the small label, as in the Chores coach
const COACH_BUBBLE_LABEL = 'Coach';
// The same lightbulb the Chores coach uses.
const BULB_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z"/></svg>';
function build() {
  const strip = el('div', prefersReducedMotion() ? 'ghost-coach' : 'ghost-coach is-entering');
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', COACH_REGION_LABEL);
  const mascot = el('div', 'ghost-coach-mascot');
  mascot.setAttribute('aria-hidden', 'true');
  mascot.innerHTML = cleaverSvg('coach'); // the Cleaver is the fair-split rule; the ghosts are the agents
  const bubble = el('aside', 'ghost-coach-bubble');
  bubble.setAttribute('aria-label', COACH_BUBBLE_LABEL);
  const icon = el('span', 'ghost-coach-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = BULB_SVG;
  const body = el('div', 'ghost-coach-body');
  const text = el('div', 'ghost-coach-text');
  text.id = 'ghost-coach-text';
  const live = el('span', 'ghost-coach-layer is-live');
  const spare = el('span', 'ghost-coach-layer');
  spare.setAttribute('aria-hidden', 'true');
  text.append(live, spare);
  body.append(text);
  bubble.append(icon, body);
  const hide = el('button', 'btn btn-secondary ghost-coach-hide', COACH_HIDE_LABEL);
  hide.type = 'button';
  hide.setAttribute('aria-label', COACH_HIDE_ARIA);
  hide.dataset.action = 'hide-coach';
  const show = el('button', 'btn btn-secondary ghost-coach-show', COACH_SHOW_LABEL);
  show.type = 'button';
  show.setAttribute('aria-label', COACH_SHOW_ARIA);
  show.dataset.action = 'show-coach-target';
  const actions = el('div', 'ghost-coach-actions');
  actions.append(show, hide);
  strip.append(mascot, bubble, actions);
  return strip;
}
// The dock sits at the end of the page; CSS pins it to the bottom of the viewport.
function place(strip) {
  $('page').append(strip);
}
// The page gets room under the last controls only while the dock is showing.
function setPageRoom(on) {
  const page = $('page');
  if (on) page?.classList.add('has-coach-dock');
  else page?.classList.remove('has-coach-dock');
}
export function mountCoach() {
  const strip = ensure('ghost-coach', build, place);
  strip.dataset.reducedMotion = prefersReducedMotion() ? 'true' : 'false';
  setPageRoom(!strip.hidden);
  return strip;
}
// Restarts a one-shot CSS animation: remove the class, read layout, add it again.
function replay(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}
// One layer: the "Coach" label with the step beside it, then the line.
function fillLayer(layer, text, label) {
  layer.textContent = '';
  const head = el('span', 'ghost-coach-label');
  head.append(el('span', 'ghost-coach-name', COACH_NAME));
  if (label) {
    const sep = el('span', 'ghost-coach-sep', ' \u00B7 ');
    sep.setAttribute('aria-hidden', 'true');
    head.append(sep, el('span', 'ghost-coach-step', label));
  }
  layer.append(head, el('span', 'ghost-coach-line', text));
}
// Crossfade: write into the spare layer, then swap which layer is live (opacity only).
// A change after the first line gives the ghost a hop and the dock one glow pulse.
export function showCoachLine(text, label = '') {
  const strip = mountCoach();
  const region = $('ghost-coach-text');
  const key = `${label}|${text}`;
  if (key === region.dataset.shown) return;
  const first = region.dataset.shown === undefined;
  region.dataset.shown = key;
  const live = region.querySelector('.is-live');
  const next = region.querySelector('.ghost-coach-layer:not(.is-live)');
  fillLayer(next, text, label);
  next.classList.add('is-live');
  next.removeAttribute('aria-hidden');
  live.classList.remove('is-live');
  live.setAttribute('aria-hidden', 'true');
  if (first || strip.dataset.reducedMotion === 'true') return;
  const mascot = strip.querySelector('.ghost-coach-mascot');
  if (mascot) replay(mascot, 'is-hopping');
  replay(strip, 'is-shining');
}
// ---------- Show me ----------
// Scrolls the control into view, moves focus to it and gives it the glow ring. Returns the control or null.
export function revealControl(selector) {
  clearGlow();
  const node = selector ? document.querySelector(selector) : null;
  if (!node) return null;
  const reduced = prefersReducedMotion();
  node.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  if (!node.disabled) node.focus?.({ preventScroll: true });
  if (!reduced) replay(node, 'coach-glow');
  return node;
}
export function clearGlow() {
  document.querySelectorAll('.coach-glow').forEach((node) => node.classList.remove('coach-glow'));
}
export function setCoachHidden(hidden) {
  const strip = mountCoach();
  strip.hidden = Boolean(hidden);
  setPageRoom(!hidden);
  if (!hidden) return;
  const title = $('hours-title'); // the Hide button is gone, so focus goes to the section heading
  title?.setAttribute('tabindex', '-1');
  title?.focus?.();
}
