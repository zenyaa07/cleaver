# Cleaver

![Cleaver](docs/images/cover.png)

Cut. Pick. Own. No referee needed.

[Try it live](https://zenyaa07.github.io/cleaver/) · [Watch the video](https://youtu.be/8349rYUseMc) · [Read the blog](https://dev.to/zenyaa07/built-with-kiro-cleaver-your-efficient-job-splitting-helper-3h0)

One person cuts the work into plates, one for each person. Everyone else picks a plate first, and the cutter takes the last one, so the cutter has every reason to cut evenly.

## Featured apps built with Cleaver + Kiro

### 1. Chores 🧽

For households. Rate how much you hate each chore in skulls, chop the big ones into bites, one person fills the plates, the other picks first. Cheat as the cutter, and an envy ghost floats onto your own plate.

<img src="docs/images/app_chores.gif" alt="Chores app: rate chores, fill plates, pick first" width="320">

**Try it:** https://zenyaa07.github.io/cleaver/apps/chores/

### 2. Ghost Crew 👻

For AI coding agents. Pull in your GitHub issues or a Kiro tasks.md, Cleaver splits them across your agents for zero tokens, and one click labels each issue with its agent.

<img src="docs/images/app_agents.gif" alt="Ghost Crew: GitHub issues split across AI agents" width="320">

**Try it:** https://zenyaa07.github.io/cleaver/apps/agents/


## Get started

### 1. Clone and open in Kiro

```bash
git clone https://github.com/zenyaa07/cleaver.git
cd cleaver
npm install
```

Then open the `cleaver` folder in the Kiro IDE.

### 2. Try the featured apps

```bash
npx http-server -p 5173 -c-1 .
```

Open http://localhost:5173/apps/chores/ (Chores) or http://localhost:5173/apps/agents/ (Ghost Crew).

### 3. Leverage Kiro's superpowers

This kit is set up so Kiro builds your app and the kit decides every split. Everything below is already in `.kiro/` and works as soon as you open the folder.

| Kiro feature | Where | What it does for you |
|---|---|---|
| **Steering** | `.kiro/steering/` | `cleaver-rules.md` is always on: all fairness maths lives in `/kit`, so your app imports the kit and never computes a split itself. `design.md` loads only when Kiro edits `apps/`. |
| **Hooks** | `.kiro/hooks/` | Runs the tests after every spec task. Checks each new app imports the kit and is listed in this README. "Audit a split" runs by hand from the Agent Hooks panel. |
| **Custom agent** | `.kiro/agents/fairness-auditor.md` | A read-only agent that checks any split with the kit and reports who envies whom. Works in the Kiro IDE and the Kiro CLI. |
| **MCP** | `.kiro/settings/mcp.json` | Starts the `cleaver-fair` server. Ask Kiro to "split these 4 tasks fairly between 2 agents" and it calls `round_robin` or `cut_and_choose`. |
| **Power** | `power/cleaver-fair-split/` | The MCP server as a Kiro Power, so you can use Cleaver in any project. See [Kiro power](#kiro-power-cleaver-fair-split). |
| **Specs** | `.kiro/specs/` | The 9 specs (252 tasks) that built this repo. Read them to see how each app was planned. |

### 4. Check the kit

```bash
npm test
```

818 tests, including 141 property tests that throw about 14,000 random cases at the kit and apps on every run.

### 5. Start a new app and create a spec

Copy `apps/_template` to `apps/<your-app>`. In the Kiro IDE, create a new spec from the Specs panel with the **+** button, or search "New Spec" in the command palette. Describe what you are splitting, between whom, and how people rate each item.

**Example spec for a study group app**

```
Build an app called Study Split in apps/study-split, from apps/_template.
A study group splits the parts of an assignment fairly. Each member rates
how much they dislike each part from 1 to 5. One member cuts the parts into
one plate per member, the others pick first, and the cutter takes the last
plate. Use the kit for every split and show the EF1 check after the picks.
```

Kiro writes the requirements, design and tasks. The steering keeps the maths in the kit, and the hooks test each task as it lands.

### 6. Run your app

```bash
npx http-server -p 5173 -c-1 .
```

Open http://localhost:5173/apps/your-app/. That's it!

## Architecture

All fairness maths lives in one kit. Everything else imports it and never computes a split on its own.

![Cleaver architecture: Kiro builds the fairness kit, the kit powers the apps and the MCP server, Kiro agents call it through MCP](docs/images/architecture.jpg)

```mermaid
flowchart LR
  kit["kit/fair.js<br/>cut-and-choose, round robin, EF1 check"]
  kit --> chores["apps/chores<br/>Chores"]
  kit --> agents["apps/agents<br/>Ghost Crew"]
  kit --> tpl["apps/_template<br/>your app"]
  kit --> mcp["mcp/server.js<br/>MCP server"]
  mcp --> power["power/cleaver-fair-split<br/>Kiro Power"]
  mcp --> auditor[".kiro/agents<br/>fairness-auditor"]
  power --> crew["cleaver-crew<br/>Kiro Crew app"]
  agents --> gh["GitHub issues<br/>agent labels"]
```

## Rules Cleaver enforces

1. All fairness maths lives in `/kit`. Apps, the MCP server, the Power and the agents import it. None of them computes a split on its own.
2. Fairness is checked, not claimed. Every split is scored by the kit's `evaluateEF1` (envy-free up to one task).
3. The cutter takes the last plate, so the cutter has no reason to cut unevenly.
4. Every kit function has property-based tests (fast-check).
5. Every app splits data, state, rendering and events into separate files, and a `separation.test.js` checks it.

## Apps

| Folder | App | What it does |
|---|---|---|
| `apps/chores` | Chores | For households. The cutter cuts chores into plates. |
| `apps/agents` | Ghost Crew | Round robin for AI coding agents. |
| `apps/_template` | Template | Start here for your own app. |

Try both apps at https://zenyaa07.github.io/cleaver/

**Kiro Crew app.** [cleaver-crew](https://github.com/zenyaa07/cleaver-crew) is a Kiro Crew app built on this kit. Its `fair-split` skill calls `round_robin` through the Power below and shows the split on a Fair Split page.

## Make a new app

1. Copy `apps/_template` to `apps/<name>`.
2. Rename the title in `index.html` and change the item wording in `index.html`, `data.js` and `render.js`.
3. Change which kit functions `state.js` calls. The template uses `plateTotals`, `pickOrder`, `cutterEnvies` and `nextCutter`. Apps never do the fairness math themselves.
4. Run `npx http-server -p 5173 -c-1 .` from the repo root and open `/apps/<name>/`. Opening the file directly (`file://`) does not work, because browsers block ES module imports there.

The template splits by concern:

| File | Concern |
|---|---|
| `data.js` | Constants |
| `state.js` | State and transitions, calls the kit |
| `render.js` | Builds the DOM |
| `events.js` | Listeners |
| `app.js` | Only wires the others together |

## Kit

`kit/fair.js` exports:

| Function | What it does |
|---|---|
| `naiveSplit` | deal items like cards, ignoring preferences. |
| `cutAndChoose` | A cuts two plates, B takes the one B dislikes less. |
| `describeCut` | rating totals per plate for both people, and which plate B takes. |
| `evaluateAllocation` | loads and envy check for a two-person split. |
| `chooseFor` | the split when B takes a given plate. |
| `roundRobin` | agents take turns, each taking its cheapest remaining task. |
| `roundRobinPicks` | the same picks, one entry per turn with running totals. |
| `evaluateEF1` | checks whether bundles are envy-free up to one task. |
| `compareSlowest` | compares the slowest agent's finish time under two splits. |
| `plateTotals` | sums ratings per plate. |
| `pickOrder` | who picks when, with the cutter last. |
| `cutterEnvies` | true if the cutter would swap for a lighter plate. |
| `nextCutter` | the next person to cut. |
| `autoFillPlates` | fills plates evenly, highest-rated bites first, each onto the lightest plate. |

## MCP server

`mcp/server.js` exposes the kit to any AI agent over MCP (stdio).

Tools:

| Tool | Takes | Returns |
|---|---|---|
| `cut_and_choose` | `items`, `ratingsA`, `ratingsB` (dislike scores, higher is worse), `splitByA` (true puts an item on plate 1) | `{ A, B, cut }`: the items each person gets, plus plate totals and the plate B took |
| `round_robin` | `items`, `costsPerAgent` (one row of costs per agent, lower is better, row order is turn order) | `{ bundles, totals, ef1 }`: tasks and total cost per agent, plus an EF1 check for every pair |
| `auto_fill_plates` | `ratings` (0 to 100, higher is worse), `plateCount` (1 to 20) | `{ plateOf, totals }`: the plate of each bite, and each plate's total |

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
