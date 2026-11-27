// Cleaver chores app: entry point. Wiring only.
// State lives in state.js, drawing in render.js, listeners and flow in events.js,
// constants in data.js. Fairness logic lives in /kit/fair.js.

import { renderAll, bindEvents } from './events.js';

bindEvents();
renderAll();
