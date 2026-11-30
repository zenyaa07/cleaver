// Agents state: kit results, the loaded modules and the mutable handles. No browser APIs here.
// The kit stays the only place that runs roundRobin and the other split functions (R14.6).

import { createCrewData } from './crew.js';

export const PICK_MS = 900; // one pick, start to settle (matches --duration-pick)
export const GAP_MS = 300; // pause between picks
export const NOT_FINISHED_HEADLINE = 'Deal the picks to see the result';

// Filled by loadKit(): naiveSplit, roundRobin, roundRobinPicks, evaluateEF1, compareSlowest,
// totalCost, TASKS, AGENTS, COSTS_PER_AGENT, ghostSvg.
export const kit = {};

// Mutable handles. `player.phase` is idle | playing | done; `player.timers` holds timer ids only.
// `crew` is the editable { tasks, agents, hours }; buildState() reads it.
export const ui = {
  importFailed: false,
  importing: false, // true while an import request is in flight; written only by events.js
  sending: false, // true while labels are being sent to GitHub; a boolean only, never the token
  source: 'github', // chosen import source, 'github' or 'kiro'; written only by events-import.js
  onlyUnfinished: true, // the Kiro form checkbox; written only by events-import.js
  crew: createCrewData(),
  currentState: null,
  // Ghost coach flags; step only moves forward (see coach.js).
  coach: { step: 1, text: '', sourceChosen: false, imported: false, touched: false, reviewed: false, dealt: false, hidden: false, glowTimer: null },
  lastPickText: '',
  announceToken: 0,
  linkCopiedTimer: null,
  player: { run: 0, timers: [], phase: 'idle' },
  chop: { timer: null }, // the deal chop's timer id while the Cleaver chops; written only by events-chop.js
};

// Dynamic imports, so a failed import is returned here instead of stopping the module silently.
// Resolves to null on success, or the error (the caller shows the fallback message).
export async function loadKit() {
  try {
    const fair = await import('../../kit/fair.js');
    const data = await import('./data.js');
    const ghosts = await import('./ghosts.js');
    const { naiveSplit, roundRobin, roundRobinPicks, evaluateEF1, compareSlowest, totalCost } = fair;
    const { TASKS, AGENTS, COSTS_PER_AGENT } = data;
    const { ghostSvg } = ghosts;
    Object.assign(kit, {
      naiveSplit,
      roundRobin,
      roundRobinPicks,
      evaluateEF1,
      compareSlowest,
      totalCost,
      TASKS,
      AGENTS,
      COSTS_PER_AGENT,
      ghostSvg,
    });
    return null;
  } catch (error) {
    ui.importFailed = true;
    return error;
  }
}

// Runs a kit call. Returns { ok: true, value } or { ok: false, error }; the caller shows the fallback.
export function callKit(fn) {
  try {
    return { ok: true, value: fn() };
  } catch (error) {
    return { ok: false, error };
  }
}

export function hoursFor(agentIndex, task) {
  return ui.crew.hours[agentIndex][ui.crew.tasks.indexOf(task)];
}

// Everything the renderers read comes from kit calls.
export function buildState() {
  return callKit(() => {
    const { tasks: TASKS, agents, hours: COSTS_PER_AGENT } = ui.crew;
    const naiveBundles = kit.naiveSplit(TASKS, agents.length);
    const fairBundles = kit.roundRobin(TASKS, COSTS_PER_AGENT);
    const picks = kit.roundRobinPicks(TASKS, COSTS_PER_AGENT);
    const naive = kit.evaluateEF1(TASKS, COSTS_PER_AGENT, naiveBundles);
    const fair = kit.evaluateEF1(TASKS, COSTS_PER_AGENT, fairBundles);
    const compare = kit.compareSlowest(TASKS, COSTS_PER_AGENT, naiveBundles, fairBundles);
    const cost = {
      naive: kit.totalCost(TASKS, COSTS_PER_AGENT, naiveBundles),
      fair: kit.totalCost(TASKS, COSTS_PER_AGENT, fairBundles),
    };
    return {
      compare,
      cost,
      naive: { bundles: naiveBundles, totals: naive.totals },
      picks,
      fair: { bundles: fairBundles, totals: fair.totals, ef1: fair },
      // Shared scale: the largest load across both splits (a max over kit totals, no sums).
      scaleMax: Math.max(...naive.totals, ...fair.totals),
    };
  });
}

// Remembers the last settled pick text for the final announcement.
export function recordPick(pick) {
  const hours = hoursFor(pick.agent, pick.item);
  ui.lastPickText = `${ui.crew.agents[pick.agent]} picked ${pick.item}, ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return ui.lastPickText;
}
