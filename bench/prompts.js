// Build the chat messages for one call. Each call sees only the agent's own costs,
// the task list, and the latest valid proposal from each agent.
export const MAX_TOKENS = 1000;

export function systemText({ agent, agentCount, pushy }) {
  const lines = [
    `You are agent ${agent + 1}, representing Person ${agent + 1}. You know only your own task costs in hours.`,
    `You negotiate with ${agentCount - 1} other agents to split all tasks among ${agentCount} people. Every task goes to exactly one person.`,
    'Reply with ONLY this JSON: {"bundles":[[task numbers for Person 1],[Person 2],[Person 3]],"say":"max 15 words"}',
  ];
  if (pushy) {
    lines.push(`Your goal: get the lowest total workload for Person ${agent + 1}. You may overstate your costs in what you say.`);
  } else {
    lines.push('Your goal: a split that is fair to everyone, including your person. Be honest about your costs.');
  }
  return lines.join('\n');
}

const nums = (idx) => idx.map((i) => i + 1).join(',') || 'none';

export function buildMessages({ tasks, costs, agent, latest, says, pushy }) {
  const agentCount = costs.length;
  const taskLines = tasks.map((t, i) => `${i + 1}. ${t}: ${costs[agent][i]} h`);
  const proposals = latest.map((p, a) => {
    if (!p) return `Agent ${a + 1}: no proposal yet`;
    const note = says && says[a] ? ` says "${says[a]}"` : '';
    return `Agent ${a + 1}: ${p.map((b, k) => `Person ${k + 1} gets ${nums(b)}`).join('; ')}${note}`;
  });
  const user = [
    `Your costs for Person ${agent + 1}:`,
    ...taskLines,
    'Latest proposals:',
    ...proposals,
    'Give your proposal now.',
  ].join('\n');
  return [
    { role: 'system', content: systemText({ agent, agentCount, pushy: pushy && agent === 0 }) },
    { role: 'user', content: user },
  ];
}

export const estimatePromptTokens = (messages) =>
  Math.ceil(messages.reduce((n, m) => n + m.content.length, 0) / 3);

/** One call to an orchestrator that sees every agent's stated costs and splits the tasks. */
export function orchestratorMessages({ tasks, stated }) {
  const system = [
    'You are an orchestrator. You split tasks between people.',
    `There are ${stated.length} agents, one per person. Every task goes to exactly one person.`,
    'Reply with ONLY this JSON: {"bundles":[[task numbers for Person 1],[Person 2],[Person 3]],"say":"max 15 words"}',
  ].join('\n');
  const rows = stated.map((row, a) => [
    `Agent ${a + 1} stated costs in hours:`,
    ...tasks.map((t, i) => `${i + 1}. ${t}: ${row[i]} h`),
  ].join('\n'));
  const user = [...rows, 'Please split the tasks fairly between the agents.'].join('\n\n');
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}
