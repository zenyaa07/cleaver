// Deal chop: the Cleaver appears over the task pool for one chop. No listeners, no state.
import { cleaverSvg } from './cleaver.js';
import { $, el } from './render-util.js';
export function showChop() {
  const pool = $('pool');
  if (!pool) return null;
  removeChop();
  const node = el('div', 'deal-chop');
  node.id = 'deal-chop';
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = cleaverSvg('chop');
  pool.classList.add('is-chopping');
  pool.append(node);
  return node;
}
export function removeChop() {
  $('pool')?.classList.remove('is-chopping');
  $('deal-chop')?.remove();
}
