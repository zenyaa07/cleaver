// Ghost coach dock: builds it, crossfades the line, hops the ghost, hides it. No listeners, no state.
import { ghostSvg } from './ghosts.js';
import { COACH_HIDE_LABEL, COACH_HIDE_ARIA, COACH_REGION_LABEL } from './data.js';
import { $, el, ensure, prefersReducedMotion } from './render-util.js';
function build() {
  const strip = el('div', 'ghost-coach');
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', COACH_REGION_LABEL);
  const mascot = el('div', 'ghost-coach-mascot');
  mascot.setAttribute('aria-hidden', 'true');
  mascot.innerHTML = ghostSvg(0);
  const text = el('p', 'ghost-coach-text');
  text.id = 'ghost-coach-text';
  const live = el('span', 'ghost-coach-layer is-live');
  const spare = el('span', 'ghost-coach-layer');
  spare.setAttribute('aria-hidden', 'true');
  text.append(live, spare);
  const hide = el('button', 'btn btn-secondary ghost-coach-hide', COACH_HIDE_LABEL);
  hide.type = 'button';
  hide.setAttribute('aria-label', COACH_HIDE_ARIA);
  hide.dataset.action = 'hide-coach';
  strip.append(mascot, text, hide);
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
// Hop restarts by removing the class, reading layout, then adding it again.
function hop(strip) {
  const mascot = strip.querySelector('.ghost-coach-mascot');
  if (!mascot || strip.dataset.reducedMotion === 'true') return;
  mascot.classList.remove('is-hopping');
  void mascot.offsetWidth;
  mascot.classList.add('is-hopping');
}
// Crossfade: write into the spare layer, then swap which layer is live (opacity only).
export function showCoachLine(text) {
  const strip = mountCoach();
  const region = $('ghost-coach-text');
  if (text === region.dataset.shown) return;
  const first = region.dataset.shown === undefined;
  region.dataset.shown = text;
  const live = region.querySelector('.is-live');
  const next = region.querySelector('.ghost-coach-layer:not(.is-live)');
  next.textContent = text;
  next.classList.add('is-live');
  next.removeAttribute('aria-hidden');
  live.classList.remove('is-live');
  live.setAttribute('aria-hidden', 'true');
  if (!first) hop(strip);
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
