// Deal chop timing: Deal first shows the Cleaver's chop, then runs the normal deal. Skip during the
// chop starts the deal at once, and the Skip listener in events.js then skips it to the end.
import { ui } from './state.js';
import { CHOP_MS } from './data.js';
import { $, prefersReducedMotion } from './render-util.js';
import { showChop, removeChop } from './render-chop.js';
import { setControls } from './render.js';
function endChop(deal) {
  clearTimeout(ui.chop.timer);
  ui.chop.timer = null;
  removeChop();
  deal();
}
// Wraps `deal`. Bind it before the Skip listener, so this Skip listener runs first.
export function withChop(deal) {
  $('skip-btn').addEventListener('click', () => {
    if (ui.chop.timer !== null) endChop(deal);
  });
  return () => {
    if (ui.chop.timer !== null) return;
    if (!ui.currentState || ui.player.phase === 'playing' || prefersReducedMotion() || !showChop()) {
      deal();
      return;
    }
    setControls({ deal: false, skip: true, replay: false });
    $('skip-btn').focus();
    ui.chop.timer = setTimeout(() => endChop(deal), CHOP_MS);
  };
}
