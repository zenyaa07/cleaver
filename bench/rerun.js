// Rerun of orchestrator runs whose reply hit max_tokens. All I/O is injected.
import { statedCosts } from './cleaver.js';
import { runOrchestrator, worstCaseOrchestrator } from './orchestrate.js';
import { scoreRun } from './score.js';
import { canStart, tokensToday, DAY_LIMIT } from './budget.js';
import { ApiError } from './errors.js';
export const RERUN_MAX_TOKENS = 4000;
const isOrch = (key) => /^\d+:orchestrator(-pushy)?$/.test(key);
/**
 * Keys of orchestrator runs that deadlocked and whose logged reply used the whole `cap`.
 * readLog(name) returns the log entries of one run.
 */
export function cappedKeys(results, readLog, cap = 1000) {
  return Object.entries(results.runs)
    .filter(([key, run]) => isOrch(key) && run.deadlock && !run.maxTokens)
    .filter(([key]) => {
      const [set, cond] = key.split(':');
      const first = readLog(`set${set}-${cond}`)[0];
      return first && first.valid === false && (first.usage?.completion_tokens ?? 0) >= cap;
    })
    .map(([key]) => key)
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b));
}
/** deps: {data, results, save, chat (max_tokens 4000), readLog, now, log, writeLog, limit, maxTokens} */
export async function rerunCapped(deps) {
  const { data, results, save, chat, readLog, now, log, writeLog, limit = DAY_LIMIT, maxTokens = RERUN_MAX_TOKENS } = deps;
  results.replaced ??= [];
  results.aborted ??= [];
  const byId = new Map(data.sets.map((s) => [s.id, s]));
  const stamp = () => new Date(now()).toISOString();
  for (const key of cappedKeys(results, readLog)) {
    const [set, cond] = key.split(':');
    const trueCosts = byId.get(Number(set)).costs;
    const stated = statedCosts(trueCosts, cond.endsWith('-pushy'));
    const worst = worstCaseOrchestrator({ tasks: data.tasks, stated, maxTokens });
    const used = tokensToday(results, now());
    if (!canStart(used, worst, limit)) {
      results.meta = { ...results.meta, stopped: 'budget' };
      log(`Stopping: ${used} tokens used today, rerun of ${key} could use ${worst}, limit ${limit}.`);
      save(results);
      return results;
    }
    try {
      const out = await runOrchestrator({ tasks: data.tasks, stated, chat,
        onCall: (e) => writeLog(`set${set}-${cond}-rerun`, { at: stamp(), ...e }) });
      results.replaced.push({ key, ...results.runs[key] });
      results.runs[key] = { at: stamp(), maxTokens, bundles: out.bundles, consensus: null, rounds: out.rounds,
        calls: out.calls, tokens: out.tokens, ...scoreRun({ tasks: data.tasks, trueCosts, bundles: out.bundles }) };
      save(results);
      log(`Rerun ${key}: ${out.tokens} tokens, ${results.runs[key].deadlock ? 'still deadlocked' : `EF1 ${results.runs[key].ef1}`}.`);
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      results.aborted.push({ at: stamp(), set: Number(set), condition: `${cond}-rerun`, tokens: 0, reason: err.kind });
      results.meta = { ...results.meta, apiStatus: err.kind, stopped: 'api' };
      save(results);
      log(`API problem (${err.kind}) on rerun ${key}: stopping.`);
      return results;
    }
  }
  return results;
}
