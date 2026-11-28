// Orchestration. All I/O comes in through `deps`, so this file runs with fakes in tests.
import { runCleaver, statedCosts } from './cleaver.js';
import { runNegotiation, worstCaseTokens } from './negotiate.js';
import { runOrchestrator, worstCaseOrchestrator } from './orchestrate.js';
import { scoreRun } from './score.js';
import { canStart, tokensToday, DAY_LIMIT } from './budget.js';
import { ApiError } from './errors.js';
export const PILOT_SETS = [1, 2, 3];
/** Last set with a pushy variant, and last set at all, per condition kind. */
export const LIMITS = {
  cleaver: { pushyMax: 20, lastSet: Infinity },
  orchestrator: { pushyMax: 20, lastSet: Infinity },
  negotiate: { pushyMax: 5, lastSet: 5 },
};
const keyOf = (set, cond) => `${set}:${cond}`;
const condName = (kind, pushy) => (pushy ? `${kind}-pushy` : kind);
/** Variants (false = honest, true = pushy) of a condition kind that run on a set. */
export const jobsFor = (kind, id) => {
  const { pushyMax, lastSet } = LIMITS[kind];
  if (id > lastSet) return [];
  return id <= pushyMax ? [false, true] : [false];
};
/**
 * deps: {data:{tasks,sets}, setIds, results, save(results), chat|null, now(): ms, log(text),
 *        writeLog(name, entry), limit}
 * Order: cleaver (no tokens), orchestrator calls, then peer negotiations.
 * Returns the (mutated) results object.
 */
export async function runBench(deps) {
  const { data, setIds, results, save, chat, now, log, writeLog, limit = DAY_LIMIT } = deps;
  const byId = new Map(data.sets.map((s) => [s.id, s]));
  const stamp = () => new Date(now()).toISOString();
  results.meta = { ...results.meta, apiStatus: chat ? 'ok' : 'no_key', stopped: null };
  const store = (key, trueCosts, out) => {
    results.runs[key] = {
      at: stamp(), bundles: out.bundles, consensus: out.consensus, rounds: out.rounds,
      calls: out.calls, tokens: out.tokens, ...scoreRun({ tasks: data.tasks, trueCosts, bundles: out.bundles })
    };
    save(results);
  };
  // Pass 1: Cleaver. No tokens, always runs.
  for (const id of setIds) {
    for (const pushy of jobsFor('cleaver', id)) {
      const key = keyOf(id, condName('cleaver', pushy));
      if (results.runs[key]) continue;
      const trueCosts = byId.get(id).costs;
      const bundles = runCleaver({ tasks: data.tasks, trueCosts, pushy });
      store(key, trueCosts, { bundles, consensus: null, rounds: 0, calls: 0, tokens: 0 });
    }
  }
  log(`Cleaver done for ${setIds.length} sets.`);
  if (!chat) {
    log('No API key: LLM conditions skipped.');
    save(results);
    return results;
  }
  // Pass 2 (orchestrator) and pass 3 (peer negotiation). Each stops the whole bench on budget or API trouble.
  const stages = [
    {
      kind: 'orchestrator',
      worst: (c, pushy) => worstCaseOrchestrator({ tasks: data.tasks, stated: statedCosts(c, pushy) }),
      run: (c, pushy, id, cond) => runOrchestrator({
        tasks: data.tasks, stated: statedCosts(c, pushy), chat,
        onCall: (e) => writeLog(`set${id}-${cond}`, { at: stamp(), ...e })
      })
    },
    {
      kind: 'negotiate',
      worst: (c, pushy) => worstCaseTokens({ tasks: data.tasks, costs: c, pushy }),
      run: (c, pushy, id, cond) => runNegotiation({
        tasks: data.tasks, costs: c, pushy, chat,
        onCall: (e) => writeLog(`set${id}-${cond}`, { at: stamp(), ...e })
      })
    },
  ];
  for (const stage of stages) {
    for (const id of setIds) {
      for (const pushy of jobsFor(stage.kind, id)) {
        const cond = condName(stage.kind, pushy);
        const key = keyOf(id, cond);
        if (results.runs[key]) continue;
        const trueCosts = byId.get(id).costs;
        const worst = stage.worst(trueCosts, pushy);
        const used = tokensToday(results, now());
        if (!canStart(used, worst, limit)) {
          results.meta.stopped = 'budget';
          log(`Stopping: ${used} tokens used today, next ${cond} could use ${worst}, limit ${limit}.`);
          save(results);
          return results;
        }
        try {
          const out = await stage.run(trueCosts, pushy, id, cond);
          store(key, trueCosts, out);
          log(`Set ${id} ${cond}: ${out.calls} calls, ${out.tokens} tokens, EF1 ${results.runs[key].ef1}.`);
        } catch (err) {
          if (!(err instanceof ApiError)) throw err;
          results.aborted.push({ at: stamp(), set: id, condition: cond, tokens: err.tokensSoFar ?? 0, reason: err.kind });
          results.meta.apiStatus = err.kind;
          results.meta.stopped = 'api';
          save(results);
          log(`API problem (${err.kind}) on set ${id} ${cond}: stopping.`);
          return results;
        }
      }
    }
  }
  return results;
}
