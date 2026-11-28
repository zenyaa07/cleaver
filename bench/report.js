// Results object to Markdown. Shows counts; invents nothing for runs that did not happen.
import { pushyGain, totalCost } from './score.js';

export const CONDITIONS = ['orchestrator', 'orchestrator-pushy', 'negotiate', 'negotiate-pushy', 'cleaver', 'cleaver-pushy']
const LLM = (c) => !c.startsWith('cleaver')
const costOf = (r) => (r.totalCost ?? totalCost(r.totals));
const API_TEXT = {
  no_key: 'GROQ_API_KEY was not found, so no negotiation was run.',
  auth: 'The API rejected the key, so no further negotiation was run.',
  daily_limit: 'The API daily limit was reached.',
  unavailable: 'The API was unavailable after retries.',
};

const runsOf = (results, cond) =>
  Object.entries(results.runs ?? {})
    .filter(([k]) => k.split(':')[1] === cond)
    .map(([k, r]) => ({ set: Number(k.split(':')[0]), ...r }))
    .sort((a, b) => a.set - b.set);
const avg = (xs) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : 'n/a');

function banner(results, setCount) {
  const { apiStatus, stopped } = results.meta ?? {};
  const lines = [];
  const negRuns = CONDITIONS.filter(LLM).reduce((n, c) => n + runsOf(results, c).length, 0);
  if (apiStatus && apiStatus !== 'ok') {
    lines.push(`**API unavailable: ${API_TEXT[apiStatus] ?? apiStatus}** No negotiation numbers are invented. Only runs that really happened are listed below.`);
  } else if (negRuns === 0) {
    lines.push('**No negotiation has been run yet.** Only Cleaver rows can be shown.');
  }
  if (stopped === 'budget') {
    const done = runsOf(results, 'orchestrator').length;
    lines.push(`**Stopped by the token budget.** ${done} of ${setCount} honest orchestrator runs finished.`);
  }
  return lines;
}

function summaryTable(results) {
  const rows = ['| Condition | Runs | EF1 pass | EF1 fail | Deadlock | Avg tokens | Avg rounds | Avg total true cost |', '|---|---|---|---|---|---|---|---|'];
  for (const c of CONDITIONS) {
    const rs = runsOf(results, c);
    const scored = rs.filter((r) => !r.deadlock);
    const pass = scored.filter((r) => r.ef1).length;
    const isNeg = LLM(c);
    const costs = scored.map(costOf).filter((x) => x !== null);
    rows.push(`| ${c} | ${rs.length} | ${pass} of ${scored.length} | ${scored.length - pass} of ${scored.length} | ${rs.length - scored.length} of ${rs.length} | ${isNeg ? avg(rs.map((r) => r.tokens)) : '0'} | ${isNeg ? avg(rs.map((r) => r.rounds)) : 'n/a'} | ${avg(costs)} |`);
  }
  return rows;
}

function runTable(results) {
  const rows = ['| Set | Condition | True cost per person | EF1 | Deadlock | Total true cost | Rounds | Tokens |', '|---|---|---|---|---|---|---|---|'];
  const all = CONDITIONS.flatMap((c) => runsOf(results, c).map((r) => ({ ...r, c })));
  all.sort((a, b) => a.set - b.set || CONDITIONS.indexOf(a.c) - CONDITIONS.indexOf(b.c));
  for (const r of all) {
    rows.push(`| ${r.set} | ${r.c} | ${r.totals ? r.totals.join(' / ') : 'n/a'} | ${r.deadlock ? 'n/a' : r.ef1 ? 'pass' : 'fail'} | ${r.deadlock ? 'yes' : 'no'} | ${costOf(r) ?? 'n/a'} | ${LLM(r.c) ? r.rounds : 'n/a'} | ${LLM(r.c) ? r.tokens : 0} |`);
  }
  return rows;
}

function gainSection(results) {
  const pair = (honest, pushy) => {
    const byHonest = Object.fromEntries(runsOf(results, honest).map((r) => [r.set, r]));
    return runsOf(results, pushy).map((p) => ({ set: p.set, gain: pushyGain(byHonest[p.set], p) }));
  };
  const kinds = [['Orchestrator', 'orchestrator'], ['Negotiate', 'negotiate'], ['Cleaver', 'cleaver']];
  const lists = kinds.map(([, k]) => pair(k, `${k}-pushy`));
  const sets = [...new Set(lists.flat().map((x) => x.set))].sort((a, b) => a - b);
  const get = (list, s) => list.find((x) => x.set === s)?.gain ?? null;
  const fmt = (g) => (g === null ? 'n/a' : String(g));
  const rows = [`| Set | ${kinds.map(([n]) => `${n} gain`).join(' | ')} |`, `|---|${kinds.map(() => '---').join('|')}|`];
  for (const s of sets) rows.push(`| ${s} | ${lists.map((l) => fmt(get(l, s))).join(' | ')} |`);
  const count = (list) => {
    const g = list.map((x) => x.gain).filter((x) => x !== null);
    return `${g.filter((x) => x < 0).length} less work, ${g.filter((x) => x === 0).length} same, ${g.filter((x) => x > 0).length} more work, out of ${g.length} sets with both runs scored`;
  };
  return ['', ...rows, '', ...kinds.map(([n], i) => `${n}: agent 1 got ${count(lists[i])}.`)].slice(1);
}
export function renderReport(results, { setCount }) {
  const tokens = Object.values(results.runs ?? {}).reduce((s, r) => s + (r.tokens ?? 0), 0)
    + (results.aborted ?? []).reduce((s, r) => s + (r.tokens ?? 0), 0)
    + (results.replaced ?? []).reduce((s, r) => s + (r.tokens ?? 0), 0);
  return [
    '# Agent bench report', '',
    ...banner(results, setCount).flatMap((l) => [l, '']),
    `Honest orchestrator runs finished: ${runsOf(results, 'orchestrator').length} of ${setCount}. Pushy orchestrator runs: ${runsOf(results, 'orchestrator-pushy').length} of 20. Honest negotiations finished: ${runsOf(results, 'negotiate').length} of 5. Pushy negotiations finished: ${runsOf(results, 'negotiate-pushy').length} of 5. Total real tokens recorded: ${tokens}.`, '',
    '## Counts by condition', '', ...summaryTable(results), '',
    '## Pushy gain (agent 1 true cost, pushy minus honest; negative means less work)', '', ...gainSection(results), '',
    '## Every run', '', ...runTable(results), '',
  ].join('\n');
}
