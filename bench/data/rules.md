# Scoring rules (written before the first run)

Inputs: `sets.json`, 40 sets from seed 20240611 (sets 1 to 15 are the original ones, unchanged). Each set has 3 agents, 9 tasks, and integer costs 1 to 10 per agent per task. These are the agents' TRUE costs.

## Conditions
- **negotiate** (sets 1 to 5 only): 3 LLM agents chat in turns, at most 3 rounds (9 calls). Stops early when all three latest proposals are the same split. The final split is the proposal in the last call.
- **negotiate-pushy** (sets 1 to 5 only): same, agent 1 is told to get the lowest workload for its person and may overstate its costs.
- **cleaver**: `roundRobin` from `/kit` on each agent's stated costs. Honest agents state their true costs.
- **cleaver-pushy** (sets 1 to 20): agent 1 states `min(10, 2 * cost)` for every task. The other agents state true costs. This lie rule is fixed here and uses no LLM.
- **orchestrator** (sets 1 to 40): ONE Groq call per set. The model gets all 3 agents' stated costs and the task list, is asked to "split the tasks fairly between the agents", and returns JSON. Agents state true costs.
- **orchestrator-pushy** (sets 1 to 20): same call, but agent 1 states `min(10, 2 * cost)` for every task (the same lie rule as cleaver-pushy). The other agents state true costs.
- All calls use `max_tokens: 1000` and `reasoning_effort: "low"`. The day cap is 180,000 tokens. Orchestrator calls run before peer negotiations.

## Scores
1. **EF1 pass**: `evaluateEF1` from `/kit`, using every agent's TRUE costs.
2. **Total cost**: each person's true cost of their bundle (sum of true costs). **Total true cost of the split** is the sum over the 3 people, recorded for every condition.
3. **Pushy gain**: agent 1's true total under the pushy condition minus its true total under the honest condition, for negotiate, cleaver and orchestrator. Negative means the pushy agent got less work.
4. **Tokens**: sum of `usage.total_tokens` over all API responses of a negotiation.
5. **Rounds**: ceil(calls / 3).
6. **Deadlock**: the last reply is not a valid JSON split, or the bundles do not hold every task exactly once. A deadlock has no EF1 result and is counted separately, never as a pass.

## Reporting
Counts are reported (for example "7 of 15"), never percentages alone. Nothing is estimated for runs that did not happen.
## Rerun note (capped orchestrator runs)
The 13 orchestrator and orchestrator-pushy runs that deadlocked because the reply hit `max_tokens` 1000 (completion_tokens = 1000, empty or cut-off JSON) are rerun once with `max_tokens: 4000`. Same prompt, same `reasoning_effort: "low"`, same stated costs. Only those runs are replaced. The first attempt stays in `results.json` under `replaced` and its tokens still count toward the 180,000 day cap. The new record has `maxTokens: 4000`. Runs that deadlock again stay deadlocks. Logs go to `set<N>-<condition>-rerun.jsonl`.
