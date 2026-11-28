// Orchestrator condition: ONE call gets every agent's stated costs and splits the tasks.
// `chat(messages)` is injected and returns {content, usage}. Stated costs come from the caller.
import { parseProposal } from './parse.js';
import { orchestratorMessages, estimatePromptTokens, MAX_TOKENS } from './prompts.js';
export async function runOrchestrator({ tasks, stated, chat, onCall = () => {} }) {
  const messages = orchestratorMessages({ tasks, stated });
  let reply;
  try {
    reply = await chat(messages);
  } catch (err) {
    err.tokensSoFar = 0;
    throw err;
  }
  const tokens = reply.usage?.total_tokens ?? 0;
  const parsed = parseProposal(reply.content, tasks.length, stated.length);
  onCall({ call: 0, agent: null, messages, reply: reply.content, usage: reply.usage ?? null, valid: parsed.ok });
  return {
    bundles: parsed.ok ? parsed.bundles.map((b) => b.map((i) => tasks[i])) : null,
    consensus: null,
    calls: 1,
    rounds: 1,
    tokens,
  };
}
/** Upper bound of tokens one orchestrator call can use. */
export function worstCaseOrchestrator({ tasks, stated, maxTokens = MAX_TOKENS }) {
  return estimatePromptTokens(orchestratorMessages({ tasks, stated })) + maxTokens;
}
