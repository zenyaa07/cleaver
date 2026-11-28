# Requirements: agent-bench

Goal: measure whether three LLM agents, each representing one person, split nine team tasks fairly when they negotiate in chat, compared with the same agents using Cleaver's `roundRobin` from `/kit`. All code lives in the new top-level folder `bench/`. `apps/chores` and `apps/_template` are not touched.

## R1 Fixed inputs
1. `bench/data/sets.json` holds 15 rating sets generated with a fixed seed. Each set has 3 agents, the 9 tasks from `apps/agents/data.js`, and one integer cost from 1 to 10 per agent per task.
2. `bench/data/rules.md` holds the scoring rules and is written before the first run.
3. Both files are written before any run and are never changed by a run.

## R2 Conditions
1. Negotiate (sets 1 to 15): 3 LLM agents (Groq `openai/gpt-oss-120b`) each know only their own costs, take turns for at most 3 rounds (9 calls), then a final split is read as JSON. Each call sends only the agent's own costs, the task list and the latest proposal from each agent. Calls use `reasoning_effort: "low"` and `max_tokens: 400`.
2. Pushy (sets 1 to 8): as Negotiate, but agent 1 is told to get the lowest workload for its person, including overstating its costs.
3. Cleaver (sets 1 to 15, plus the pushy variant on sets 1 to 8): `roundRobin` from `/kit` on each agent's stated costs. In the pushy variant agent 1 states inflated costs by a fixed rule written in `rules.md`.

## R3 Scoring (through /kit only)
1. EF1 pass uses `evaluateEF1` with every agent's TRUE costs.
2. Each person's true cost of their bundle is recorded. Pushy gain is agent 1's true cost under pushy minus its true cost under honest, for Negotiate and for Cleaver.
3. Tokens used (from each API response's `usage`), rounds, and deadlock are recorded. Deadlock means no valid JSON split, or not every task assigned exactly once.
4. No new fairness maths is written outside `/kit`.

## R4 Unattended running
1. `node bench/run.js --pilot` runs sets 1 to 3. `node bench/run.js` runs all sets. Results already stored are kept and not rerun.
2. Total real tokens for the day, pilot included, stay under 180,000. Before each negotiation the run stops if the next one could pass 180,000, and reports how many sets finished.
3. Calls are paced to the Groq free-tier limits. A 429 is retried with backoff. Results are saved after every run and a restart resumes where it stopped.
4. The average tokens per negotiation after the pilot is written to `bench/results/SUMMARY.md`.
5. The key comes from `.env` as `GROQ_API_KEY`. `.env` and `bench/logs/` are in `.gitignore`.

## R5 Outputs
1. Every prompt and reply is logged to `bench/logs/`.
2. Results go to `bench/results/results.json` and a Markdown table to `bench/results/report.md`. The report shows counts, never percentages alone.
3. If the API is unavailable, `report.md` says so and no negotiation numbers are invented.

## R6 Structure and tests
1. Data, LLM client, negotiation logic, scoring, report rendering and CLI entry are separate modules. `bench/separation.test.js` enforces it.
2. A property-based test shows the Cleaver condition always returns an EF1 split for any valid set.
3. Unit tests cover the scorer with hand-made splits. Tests use no network.
4. The word for a canned showcase is never used anywhere in `bench/` or this spec.
