// Negotiation logic. `chat(messages)` is injected and returns {content, usage}.
import { parseProposal } from './parse.js';
import { buildMessages, estimatePromptTokens, MAX_TOKENS } from './prompts.js';

const canon = (p) => JSON.stringify(p.map((b) => [...b].sort((x, y) => x - y)));

export async function runNegotiation({ tasks, costs, pushy = false, chat, onCall = () => {}, maxRounds = 3 }) {
  const n = costs.length;
  const latest = new Array(n).fill(null);
  const says = new Array(n).fill('');
  let tokens = 0;
  let calls = 0;
  let final = null;
  let consensus = false;
  for (let call = 0; call < maxRounds * n; call++) {
    const agent = call % n;
    const messages = buildMessages({ tasks, costs, agent, latest, says, pushy });
    let reply;
    try {
      reply = await chat(messages);
    } catch (err) {
      err.tokensSoFar = tokens;
      throw err;
    }
    calls++;
    tokens += reply.usage?.total_tokens ?? 0;
    const parsed = parseProposal(reply.content, tasks.length, n);
    onCall({ call, agent, messages, reply: reply.content, usage: reply.usage ?? null, valid: parsed.ok });
    if (parsed.ok) {
      latest[agent] = parsed.bundles;
      says[agent] = parsed.say;
      final = parsed.bundles;
    } else {
      final = null;
    }
    if (latest.every(Boolean) && new Set(latest.map(canon)).size === 1) {
      consensus = true;
      break;
    }
  }
  return {
    bundles: final ? final.map((b) => b.map((i) => tasks[i])) : null,
    consensus,
    calls,
    rounds: Math.ceil(calls / n),
    tokens,
  };
}

/** Upper bound of tokens one negotiation can use: every call at full prompt size plus max_tokens. */
export function worstCaseTokens({ tasks, costs, pushy = false, maxRounds = 3 }) {
  const full = costs.map(() => costs.map((_, a) => Array.from({ length: costs.length }, (__, k) =>
    tasks.map((___, i) => i).filter((i) => i % costs.length === (k + a) % costs.length))));
  const latest = full[0];
  const says = latest.map(() => 'x'.repeat(120));
  const prompt = Math.max(...costs.map((_, agent) =>
    estimatePromptTokens(buildMessages({ tasks, costs, agent, latest, says, pushy }))));
  return maxRounds * costs.length * (prompt + MAX_TOKENS);
}
