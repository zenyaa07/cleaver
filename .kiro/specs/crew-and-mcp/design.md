# Design: Kiro crew app and fair-kit MCP server

## Files
| File | Role |
| --- | --- |
| `package.json` (root) | `"type": "module"`, plus `@modelcontextprotocol/sdk` and `zod` in `dependencies`. |
| `kit/fair.js` | Adds `evaluateEF1`, `compareSlowest`, `roundRobinPicks`. Nothing existing changes. |
| `kit/fair.test.js` | fast-check properties for the three helpers. |
| `mcp/server.js` | `createServer()`, tool schemas, handlers, stdio start when run directly. |
| `mcp/server.test.js` | In-memory client tests plus one stdio spawn smoke test. |
| `.kiro/settings/mcp.json` | Workspace registration of `cleaver-fair`. |
| `apps/agents/index.html` | Shell, headline area, two columns, hours table, badge rows, live region. |
| `apps/agents/styles.css` | Tokens copied from the chores app, layout, components, one reduced-motion block. |
| `apps/agents/app.js` | State, rendering, pick animation. Imports from `../../kit/fair.js` and `./data.js`. |
| `apps/agents/data.js` | `TASKS`, `AGENTS` (name, specialty, accent, hours). Pure data. |
| `apps/agents/ghosts.js` | `ghostSvg(agentIndex)` returns the SVG markup string for one ghost. |
| `apps/agents/data.test.js` | Preset guard (R8.7). |

## Decisions
| Topic | Decision | Reason |
| --- | --- | --- |
| Module type | Set `"type": "module"` in the root `package.json`. No nested package.json files. | Node 24 rejects named imports from `kit/fair.js` because the root says `commonjs` (checked). A grep of the repo found no `require(` or `module.exports`, and the `.kiro/impeccable` scripts are `.mjs`, so the switch is safe. One setting covers `kit/`, `mcp/` and `apps/`. Vitest reads ESM natively. Re-run `npm test` after the change (task 1). |
| EF1 helper | One call returns totals, per-pair detail and the overall flag. | The server and the app both need totals and EF1 from the same inputs. One helper cannot disagree with itself. |
| EF1 test | For a judge `i` with envy toward `j`, EF1 holds if some task `t` in `i`'s own bundle has `own - cost[i][t] <= other`. | Same chores definition as the existing property test and fair-kit R2.7. Checking the single largest-cost task is enough, since removing it gives the lowest remaining cost. |
| Pairs | Unordered pairs with both directions inside. | Matches "EF1 check per agent pair" and gives the badge tooltip its two sentences. |
| Headline | `compareSlowest` returns the unrounded percent. The app rounds for display. | The kit stays exact. Rounding is presentation. |
| Pick order and running load | `roundRobinPicks` returns `{ turn, agent, item, totals }`, where `totals` is every agent's load after that pick. | The app would otherwise replay the algorithm for the turn order and sum hours for the bars. Sums stay in the kit, and the app only reads `totals`. This also removes the need for partial bundles in `evaluateEF1`. |
| Naive EF1 badges | None. Badges appear under the right column only. | Checked with the preset: the naive split passes EF1 for all three pairs (Pixel and Bolt envy a neighbour, each within one task). A pass badge on the left would blur the comparison. Revisit if the preset changes. |
| Server tests | `createServer()` is exported. `InMemoryTransport` for most tests, one spawn test. | In-memory is fast and deterministic. The spawn test proves the stdio wiring and the clean stdout. |
| Validation | `zod` schemas in the SDK's `registerTool` with `.strict()` objects. The schema pass runs inside the handler (a single `safeParse`) so the error text format is ours. | The SDK's default message for a bad argument is generic. R6.7 needs field paths. |
| Error shape | `{ isError: true, content: [{ type: "text", text }] }`. | The MCP convention for tool-level errors, so the model can read it and retry. |
| Registration path | `args: ["mcp/server.js"]` relative to the workspace root. | Portable across machines. If Kiro does not start servers from the workspace root, fall back to the absolute path and note it in the task. |
| Styles | Copy the token block and shell rules from `apps/chores/styles.css`. Do not import that file. | The chores file holds chores-only components. Extracting a shared file would edit the chores app, which is out of scope. Debt: the two token blocks can drift. |
| Motion engine | CSS transitions, JS for sequencing with `setTimeout` chains cancelable by Skip and Replay. | Same approach as the chores app. One reduced-motion block. |
| AI coach | None. | Not requested. No AI call means no fallback text is needed. |

## Kit helper contracts
```js
evaluateEF1(items, costsPerAgent, bundles)
// -> { totals: number[], ef1: boolean,
//      pairs: [{ a, b, ef1,
//        aToB: { ownCost, otherCost, envy, ef1 },
//        bToA: { ownCost, otherCost, envy, ef1 } }] }

compareSlowest(items, costsPerAgent, baselineBundles, fairBundles)
// -> { baselineFinish, fairFinish, percentSooner }

roundRobinPicks(items, costsPerAgent)
// -> [{ turn, agent, item, totals: number[] }]   totals = every agent's load after this pick
```
Costs are matched to items by `items.indexOf(item)`, as `evaluateAllocation` does. Items must be distinct.

## MCP tool contracts
```jsonc
// cut_and_choose
// in:  { items, ratingsA, ratingsB, splitByA }
// out: { A: [...], B: [...], cut: { totalsA: [n, n], totalsB: [n, n], bPlate: 1 | 2 } }

// round_robin
// in:  { items, costsPerAgent }
// out: { bundles: [{ agent: 0, tasks: [...], totalCost: n }, ...],
//        totals: [n, ...],
//        ef1: { ef1: true, pairs: [...] } }
```
Handler flow: `safeParse` input, then call the kit, then build the result, all inside one `try`. Zod issues become lines of the form `<path>: <message>`. Kit `TypeError` and `RangeError` pass their messages through. Anything else becomes "Internal error in <tool>" and goes to stderr.

Registration:
```json
{
  "mcpServers": {
    "cleaver-fair": {
      "command": "node",
      "args": ["mcp/server.js"],
      "autoApprove": ["cut_and_choose", "round_robin"],
      "disabled": false
    }
  }
}
```

## Preset (verified with the kit)
Task order: Fix login bug, Write API tests, Refactor auth, Add dark mode, Update docs, Optimise query, Set up CI, Review PR, Migrate DB.

| Agent | Specialty | Hours in task order |
| --- | --- | --- |
| Pixel | UI and front end | 8, 6, 9, 2, 3, 9, 8, 3, 10 |
| Sage | APIs and data | 3, 2, 3, 8, 4, 2, 6, 2, 3 |
| Bolt | Infra and ops | 6, 5, 7, 7, 5, 6, 2, 4, 2 |

Results from the kit on these numbers (checked by running the kit's logic on the preset):

| Split | Pixel | Sage | Bolt | Slowest |
| --- | --- | --- | --- | --- |
| Naive (in order) | 18 h | 8 h | 15 h | 18 h |
| Round robin | 8 h | 7 h | 11 h | 11 h |

Slowest agent finishes about 38.9% sooner (shown as 39%).

EF1 on the preset, per pair (agent to agent, own cost vs other's bundle cost):

| Pair | Naive | Round robin |
| --- | --- | --- |
| Pixel and Sage | Pixel envies (18 vs 12), within one task. Passes. | No envy. Passes. |
| Pixel and Bolt | No envy. Passes. | No envy. Passes. |
| Sage and Bolt | Bolt envies (15 vs 14), within one task. Passes. | No envy. Passes. |

The naive split passes EF1 on every pair, which is why only the right column shows badges. Names and specialties are placeholders and can change. Any change must keep the R8.5 test green. The names are neutral and not Kiro product names.

## Agents app layout
```
header: brand mark, title "The Kiro crew", [Simulated] label
guidance line
headline block (R11)            live region (visually hidden)
+-----------------------------+  +-----------------------------+
| Naive split                 |  | Fair split                  |
| caption                     |  | caption     [Deal][Skip][Replay]
| Ghost Name  ticket ticket   |  | Pool: unassigned tickets    |
|   bar ........ 18 h Slowest |  | Ghost Name  ticket ticket   |
| ... x3                      |  |   bar ........ 8 h          |
|                             |  | EF1 badges x3 (after deal)  |
+-----------------------------+  +-----------------------------+
Estimated hours per task (Simulated)  [table]
EF1 one-sentence explainer
```

## Animation
- State: `picksShown` (0 to 9), `timerId`, `playing`.
- `renderRight(picksShown)` is a pure render from the first `picksShown` entries of `roundRobinPicks`. Replay and Skip call it directly, so every state is reachable without timing.
- Play: for each pick, add the `picking` class on the ghost, move the ticket (transform, FLIP), grow the bar to the running load, then call `renderRight(k)` at settle. Each pick takes 900ms, with a 300ms gap (R9.5). Durations come from tokens.
- Skip clears timers and calls `renderRight(9)`.
- Reduced motion: `play()` calls `renderRight(9)` at once.
- Bar widths and the "N h" labels come from `picks[picksShown - 1].totals`, or all zeros when `picksShown` is 0. The app never sums hours.

## Ghost art
- A ghost is a 120 by 150 viewBox: rounded dome head, body with a three-lobe wavy hem, two eyes in the mascot's style (dark oval, small white glint), a brass rivet on the accessory, a bevel highlight stroke down the left edge.
- Silhouette differs from Kiro's logo: tilted head accessory, a short stubby arm on one side, hem with three lobes of unequal size.
- Accents: Pixel brass (`--color-brass`), Sage teal (`--color-glow-teal` family), Bolt violet (`--color-glow-violet` family). The accessory differs: visor, headband, tiny wrench.
- Gradient ids carry the agent index, for example `ghostBody-0`.
- Eye direction is a CSS custom property set when a pick starts.

## Error handling
| Case | Behavior |
| --- | --- |
| Bad tool input | `isError` result with field paths, kit not called. |
| Kit throws Type/RangeError | `isError` with kit message. |
| Other server error | "Internal error in <tool>", details on stderr. |
| Kit import or call fails in the app | Replace columns with the fallback message, log to console. |

## Testing
- `kit/fair.test.js`: properties from R16.1. Reuse the existing `rrScenario` arbitrary. Add a bundles arbitrary built by shuffling items into n bundles for `evaluateEF1` and `compareSlowest` validation tests. For `roundRobinPicks`, check the running totals against an independent fold over the picks.
- `mcp/server.test.js`: in-memory transport tests plus the stdio smoke test.
- `apps/agents/data.test.js`: asserts 9 tasks in order, 3 agents of 9 positive hours, `percentSooner >= 25`, every pair passes EF1 under round robin, each agent has a different row minimum task.
- UI: manual checks in R16.6. No browser test framework is added.
