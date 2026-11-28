# Design: agent-bench

## Modules (all in `bench/`, one concern each)
| File | Concern | Touches I/O |
|---|---|---|
| `seed.js` | seeded generator of rating sets | no |
| `tools/write-sets.js` | one-off writer of `data/sets.json` | file write |
| `errors.js` | `ApiError` with a `kind` | no |
| `env.js` | parse `.env` text | no |
| `prompts.js` | build chat messages for one call | no |
| `parse.js` | read and validate a proposal from reply text | no |
| `negotiate.js` | turn-taking loop, consensus, token sum. Takes an injected `chat` function | no |
| `cleaver.js` | Cleaver condition: stated costs, `roundRobin` from `/kit` | no |
| `score.js` | EF1, true totals, deadlock, pushy gain. Only `/kit` maths | no |
| `budget.js` | day token total, worst-case estimate, stop check | no |
| `pacer.js` | rate pacing with injected clock and sleep, `withPacing` | no |
| `report.js` | results object to Markdown | no |
| `runner.js` | orchestration: order, skip stored runs, save after each, stop rules. All I/O injected | no |
| `llm.js` | Groq HTTP client, 429 backoff | network |
| `store.js` | results, logs, report, sets, env file on disk | files |
| `run.js` | CLI entry: parse args, wire modules | wiring only |

## Negotiation protocol
- Call `c` is made by agent `c mod 3`. The prompt holds the agent's own costs, the numbered task list, and the latest valid proposal (with a short `say` note) from each agent.
- Reply format: `{"bundles":[[task numbers for person 1],[...],[...]],"say":"..."}`.
- Stop early when the latest proposals of all three agents are the same split (consensus). Otherwise stop after call 9.
- The final split is the proposal in the last call. If that reply is not a valid split, the run is a deadlock. The scorer also marks a deadlock when a task is missing or repeated.
- Rounds = ceil(calls / 3).

## Pushy and Cleaver inflation
- Pushy negotiate: agent 1 gets an extra system line to get the lowest workload and may overstate its costs.
- Cleaver pushy: agent 1 states `min(10, 2 * cost)` per task. This rule is fixed, written in `rules.md`, and uses no LLM tokens. Open point: a real agent might choose another lie.

## Budget and pacing
- Day total = tokens in stored runs plus aborted calls whose `at` is the same UTC date as now.
- Worst case of one negotiation = 9 * (estimated prompt tokens + 400). The run stops negotiating when day total plus worst case exceeds 180,000.
- Pacer: at least 2.5 s between calls and at most 7,000 tokens in any rolling 60 s (free tier: 30 requests and 8,000 tokens per minute).
- 429: wait `retry-after` or `2^n * 2` s, up to 6 retries. A daily-limit message, 401, missing key, or repeated network failure raises `ApiError`. The runner then stops negotiating, records the reason, and keeps what it has.

## Results shape
`results.json`: `{ meta: {apiStatus, stopped, updatedAt}, runs: { "<set>:<condition>": record }, aborted: [] }`. Conditions: `negotiate`, `negotiate-pushy`, `cleaver`, `cleaver-pushy`. A record holds bundles, totals (true costs), ef1, deadlock, consensus, rounds, calls, tokens, at.
Cleaver runs are computed first for all chosen sets (no tokens), then negotiations in set order.

## Report
Counts per condition (runs, EF1 pass of scored, deadlocks, average tokens and rounds), one row per run, a pushy-gain table with counts of sets where agent 1 got less, equal, or more work. A banner states when the API was unavailable or the token budget stopped the run.

## Tests
`seed`/data, `score`, `cleaver` (fast-check property), `parse`, `prompts`, `negotiate` (fake chat), `budget`, `pacer` (fake clock), `llm` (fake fetch), `report`, `runner` (fake deps, temp store in memory), and `separation.test.js`.
