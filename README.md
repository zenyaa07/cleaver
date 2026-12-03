# Cleaver

![Cleaver](docs/images/cover.png)

Cut. Pick. Own. No referee needed.

[Try it live](https://zenyaa07.github.io/cleaver/) · [Watch the video](https://youtu.be/8349rYUseMc) · [Read the blog](https://dev.to/zenyaa07/built-with-kiro-cleaver-your-efficient-job-splitting-helper-3h0)

| Chores | Ghost Crew |
|---|---|
| ![Chores app: rate chores, fill plates, pick first](docs/images/app_chores.gif) | ![Ghost Crew: GitHub issues split across AI agents](docs/images/app_agents.gif) |

One person cuts the work into plates, one for each person. Everyone else picks a plate first, and the cutter takes the last one, so the cutter has every reason to cut evenly.

## Rules Cleaver enforces

1. All fairness maths lives in `/kit`. Apps, the MCP server, the Power and the agents import it. None of them computes a split on its own.
2. Fairness is checked, not claimed. Every split is scored by the kit's `evaluateEF1` (envy-free up to one task).
3. The cutter takes the last plate, so the cutter has no reason to cut unevenly.
4. Every kit function has property-based tests (fast-check).
5. Every app splits data, state, rendering and events into separate files, and a `separation.test.js` checks it.

## Apps

- `apps/chores`: for households. The cutter cuts chores into plates.
- `apps/agents`: Ghost Crew. Round robin for AI coding agents.
- `apps/_template`: start here.

Try both apps at https://zenyaa07.github.io/cleaver/

**Kiro Crew app.** [cleaver-crew](https://github.com/zenyaa07/cleaver-crew) is a Kiro Crew app built on this kit. Its `fair-split` skill calls `round_robin` through the Power below and shows the split on a Fair Split page.

## Make a new app

1. Copy `apps/_template` to `apps/<name>`.
2. Rename the title in `index.html` and change the item wording in `index.html`, `data.js` and `render.js`.
3. Change which kit functions `state.js` calls. The template uses `plateTotals`, `pickOrder`, `cutterEnvies` and `nextCutter`. Apps never do the fairness math themselves.

The template splits by concern: `data.js` (constants), `state.js` (state and transitions, calls the kit), `render.js` (builds the DOM), `events.js` (listeners) and a thin `app.js` that only wires them.
4. Run `npx http-server -p 5173 -c-1 .` from the repo root and open `/apps/<name>/`. Opening the file directly (`file://`) does not work, because browsers block ES module imports there.

## Kit

`kit/fair.js` exports:

- `naiveSplit`: deal items like cards, ignoring preferences.
- `cutAndChoose`: A cuts two plates, B takes the one B dislikes less.
- `describeCut`: rating totals per plate for both people, and which plate B takes.
- `evaluateAllocation`: loads and envy check for a two-person split.
- `chooseFor`: the split when B takes a given plate.
- `roundRobin`: agents take turns, each taking its cheapest remaining task.
- `roundRobinPicks`: the same picks, one entry per turn with running totals.
- `evaluateEF1`: checks whether bundles are envy-free up to one task.
- `compareSlowest`: compares the slowest agent's finish time under two splits.
- `plateTotals`: sums ratings per plate.
- `pickOrder`: who picks when, with the cutter last.
- `cutterEnvies`: true if the cutter would swap for a lighter plate.
- `nextCutter`: the next person to cut.
- `autoFillPlates`: fills plates evenly, highest-rated bites first, each onto the lightest plate.

## MCP server

`mcp/server.js` exposes the kit to any AI agent over MCP (stdio).

Tools:

- `cut_and_choose`: takes `items`, `ratingsA`, `ratingsB` (dislike scores, higher is worse) and `splitByA` (true puts an item on plate 1). Returns `{ A, B, cut }`: the items each person gets, plus plate totals and the plate B took.
- `round_robin`: takes `items` and `costsPerAgent` (one row of costs per agent, lower is better, row order is turn order). Returns `{ bundles, totals, ef1 }`: the tasks and total cost per agent, plus an envy-free-up-to-one-task check for every pair of agents.
- `auto_fill_plates`: takes `ratings` (0 to 100 bite ratings, higher is worse) and `plateCount` (1 to 20). Returns `{ plateOf, totals }`: the plate index of each bite, and the rating total of each plate.

**Use in Kiro.** The server is already configured in `.kiro/settings/mcp.json` and starts automatically in this workspace.

**Use in another MCP client.** Add this to the client's MCP config, with the absolute path of `mcp/server.js` on your machine:

```json
{
  "mcpServers": {
    "cleaver-fair": {
      "command": "node",
      "args": ["C:/path/to/cleaver/mcp/server.js"]
    }
  }
}
```

**Example.** A `round_robin` call with 3 agents and 5 tasks, from a real run:

```json
{
  "items": ["dishes", "laundry", "vacuum", "trash", "mop"],
  "costsPerAgent": [
    [3, 5, 2, 1, 4],
    [2, 1, 5, 3, 4],
    [4, 3, 1, 2, 5]
  ]
}
```

Result (the per-pair details under `ef1.pairs` are left out here):

```json
{
  "bundles": [
    { "agent": 0, "tasks": ["trash", "dishes"], "totalCost": 4 },
    { "agent": 1, "tasks": ["laundry", "mop"], "totalCost": 5 },
    { "agent": 2, "tasks": ["vacuum"], "totalCost": 1 }
  ],
  "totals": [4, 5, 1],
  "ef1": { "ef1": true, "pairs": [ "..." ] }
}
```

An `auto_fill_plates` call, from a real run:

```json
{ "ratings": [5, 4, 3, 3, 2, 1], "plateCount": 2 }
```

Result:

```json
{ "plateOf": [0, 1, 1, 0, 1, 0], "totals": [9, 9] }
```

## Kiro power: cleaver-fair-split
Source: `power/cleaver-fair-split/`, in the Agent Plugins format (`plugin.json`, `mcp.json`, `skills/fair-split/SKILL.md`). It bundles the `cleaver-fair` MCP server (`cut_and_choose`, `round_robin`, `auto_fill_plates`) and one skill on when and how to split work fairly. It activates on keywords such as "split tasks", "fair split", "divide chores" and "assign work between agents".
**Install from the local folder** (Kiro IDE):
1. Run `npm install` in the repo root. The server needs `node_modules`.
2. In `power/cleaver-fair-split/mcp.json`, change `../../mcp/server.js` to the absolute path of `mcp/server.js` on your machine (for example `C:/path/to/cleaver/mcp/server.js`). Kiro copies the power to `~/.kiro/powers/installed/` on install, so the relative path stops working there.
3. Open the Powers panel, choose **Add Custom Power**, then **Import power from a folder**.
4. Select `power/cleaver-fair-split/`.
5. Open a new chat and ask "split these 4 tasks fairly between 2 agents" with a cost for each agent. The power should activate and call `round_robin`.
**Audit a split.** `.kiro/hooks/audit-a-split.kiro.hook` is a manual hook. Open a file (or select text) that holds a split, then run "Audit a split" from the Agent Hooks panel. It asks the `fairness-auditor` agent to check the split with `evaluateEF1`.
## Experiment: AI agents splitting work for different people

Three AI agents (Groq `gpt-oss-120b`) each represent a different person, with that
person's own cost for each of 9 team tasks. We compared three ways to split the tasks
on 40 fixed, seeded rating sets (`bench/data/sets.json`, rules in `bench/data/rules.md`,
written before any run).

| | Cleaver | One LLM splits | Agents negotiate (5 sets) |
|---|---|---|---|
| Fair splits (EF1) | 40 of 40 | 30 of 40 | 0 of 5 |
| Average total work | 30.4 | 36.2 | 47.8 |
| Agent 1 lied and got less work | 0 of 20 | 10 of 20 | 2 of 5 |

Every split is scored by the same kit (`evaluateEF1`) on each person's true costs.

Limits: one model, 3 agents, 9 tasks, costs are random not measured. 13 LLM runs were
rerun with a larger token cap after being cut off (see `rules.md`). Negotiation ran on
5 sets only, so treat it as an example.

Rerun it: put `GROQ_API_KEY` in `.env`, then `node bench/run.js`.

## Tests

`npx vitest run`

## License

See `LICENSE`.
