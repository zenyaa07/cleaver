# Requirements: Kiro crew app and fair-kit MCP server

## Introduction
Two deliverables share `/kit/fair.js`.

- **Part 1, MCP server** (`mcp/server.js`): a Node stdio MCP server that exposes `cut_and_choose` and `round_robin` to Kiro chat and other agents. It validates input at the boundary and only calls the kit.
- **Part 2, Agents app** (`apps/agents/`): "The Kiro crew". Three simulated AI coding agents split 9 sprint tasks. The left column shows `naiveSplit`, the right column shows `roundRobin` animated pick by pick. The page shows workload bars, a computed headline, and EF1 badges.

All fairness logic lives in `/kit` (see `.kiro/steering/cleaver-rules.md`). The server and the app import it and never compute splits, totals, EF1 or the headline themselves. The browser app imports the kit directly. The MCP server is for Kiro and other agents.

## Terms
- **task**, **item**: one entry of `items`. Distinct strings or numbers, as in the fair-kit spec.
- **agent**: a party that receives a bundle. Index order is turn order.
- **costs**: `costsPerAgent[a][i]` is how many hours agent `a` needs for `items[i]`. Finite number `>= 0`. Lower is better.
- **load**: the sum of an agent's own costs over its own bundle. Shown as "N h".
- **slowest agent**: the agent with the highest load. Its load is the **finish time** of the split.
- **EF1**: envy-free up to one task. For agents `i` and `j`, if `i`'s load for its own bundle is higher than `i`'s cost for `j`'s bundle, then removing one task from `i`'s own bundle makes `i`'s load less than or equal to its cost for `j`'s bundle (same definition as fair-kit R2.7).
- **pair**: two different agents, unordered. A pair passes EF1 when EF1 holds in both directions.
- **preset**: the fixed task list and hours table in `apps/agents/data.js`.
- **pick**: one turn of `roundRobin`, where one agent takes one task.
- **running totals**: each agent's load after a given pick, counting only the tasks picked so far.
- **reduced motion**: `prefers-reduced-motion: reduce` matches.

## Requirements

### R1. New kit helpers
**User story:** As a developer of both parts, I want every fairness number to come from the kit, so that the server and the app cannot disagree.

1. THE KIT SHALL export `evaluateEF1(items, costsPerAgent, bundles)` returning `{ totals, pairs, ef1 }`, where `totals[a]` is agent `a`'s load for `bundles[a]`, `pairs` has one entry per unordered pair `(a, b)` with `a < b` in ascending order, and `ef1` is `true` only when every pair passes.
2. THE KIT SHALL give each `pairs` entry the shape `{ a, b, aToB, bToA, ef1 }`, where `aToB` is `{ ownCost, otherCost, envy, ef1 }` for agent `a` judging bundle `b`, `bToA` is the same for agent `b` judging bundle `a`, `envy` is `ownCost > otherCost`, and `ef1` is `true` when `envy` is false or removing one task from the judge's own bundle makes `ownCost` less than or equal to `otherCost`.
3. THE KIT SHALL set the pair's `ef1` to `aToB.ef1 && bToA.ef1`.
4. THE KIT SHALL export `compareSlowest(items, costsPerAgent, baselineBundles, fairBundles)` returning `{ baselineFinish, fairFinish, percentSooner }`, where each finish is the highest load among agents and `percentSooner = (baselineFinish - fairFinish) / baselineFinish * 100`, unrounded. WHEN `baselineFinish` is 0, THE KIT SHALL return `percentSooner` 0.
5. THE KIT SHALL export `roundRobinPicks(items, costsPerAgent)` returning one entry `{ turn, agent, item, totals }` per task in turn order, where `turn` counts from 0, `agent` is `turn mod n`, and `totals` is the array of every agent's running totals immediately after that pick.
6. THE KIT SHALL make `roundRobinPicks` agree with `roundRobin`: grouping the picks by agent, in turn order, SHALL equal the bundles `roundRobin` returns.
7. THE KIT SHALL build `totals` so that, from one pick to the next, only the picking agent's total changes, and it grows by that agent's cost for the picked item. Before the first pick every total is 0, and the `totals` of the last pick SHALL equal `evaluateEF1(...).totals` for the `roundRobin` bundles.
8. THE KIT SHALL validate the arguments of the three new helpers exactly as the fair-kit R5 does (`TypeError` for a non-array, `RangeError` for a length mismatch, a negative or non-finite number, or zero agents), and SHALL also throw a `RangeError`, for `evaluateEF1` and `compareSlowest` only, WHEN `bundles` does not hold exactly one array per agent, WHEN a bundle holds a value not in `items`, or WHEN the bundles do not hold every item exactly once.
9. THE KIT SHALL NOT mutate any argument of the new helpers, and SHALL return `totals` arrays that are separate copies per pick.
10. THE KIT SHALL have fast-check property tests in `kit/fair.test.js` for every new helper (see R16).

### R2. Module setup so Node can import the kit
**User story:** As a maintainer, I want `kit/fair.js` to load in Node and in the browser unchanged, so that the server does not need a copy.

1. THE PROJECT SHALL set `"type": "module"` in the root `package.json`, so that Node treats `kit/fair.js` and `mcp/server.js` as ES modules, and SHALL NOT add a nested `package.json` for `kit/` or `mcp/`.
2. WHEN `node -e "import('./kit/fair.js')"` runs from the repository root, THE KIT SHALL load without error.
3. WHEN `npm test` runs after the change, every existing test SHALL still pass.
4. THE PROJECT SHALL add `@modelcontextprotocol/sdk` (version `^1`) and `zod` to `dependencies` in the root `package.json`.
5. THE KIT SHALL remain a dependency-free ES module that the browser imports by relative path.

### R3. Server shell and registration
**User story:** As a Kiro user, I want chat to find and call both tools without manual setup, so that I can split work from a prompt.

1. THE MCP SERVER SHALL live in `mcp/server.js`, use `@modelcontextprotocol/sdk` over the stdio transport, and report the name `cleaver-fair`.
2. THE MCP SERVER SHALL register exactly two tools, `cut_and_choose` and `round_robin`, each with a description and an input schema that Kiro can show.
3. THE MCP SERVER SHALL import `cutAndChoose`, `describeCut`, `roundRobin` and `evaluateEF1` from `../kit/fair.js`, and SHALL NOT contain its own split, total or EF1 computation.
4. THE MCP SERVER SHALL export `createServer()` and SHALL start the stdio transport only WHEN the file is run directly, so tests can import it.
5. THE MCP SERVER SHALL write nothing to stdout except protocol messages. Diagnostics SHALL go to stderr.
6. THE PROJECT SHALL contain `.kiro/settings/mcp.json` that registers `cleaver-fair` under `mcpServers` with `command` `node` and `args` `["mcp/server.js"]`, with the server enabled.
7. THE PROJECT SHALL list both tools in `autoApprove` for `cleaver-fair`, because they are pure functions with no file, network or process access.
8. THE PROJECT SHALL NOT edit the user-level `~/.kiro/settings/mcp.json`.

### R4. Tool `cut_and_choose`
**User story:** As an agent, I want to cut and choose over a list of items, so that I can show both people a fair result with the numbers behind it.

1. WHEN `cut_and_choose` is called with valid input, THE MCP SERVER SHALL return `{ A, B, cut }`, where `{ A, B }` is the result of `cutAndChoose(items, ratingsA, ratingsB, splitByA)` and `cut` is the result of `describeCut` with the same arguments (`totalsA`, `totalsB`, `bPlate`).
2. THE MCP SERVER SHALL return the result both as `structuredContent` and as one JSON text block.
3. THE MCP SERVER SHALL call `cutAndChoose` and `describeCut` once each per request, and SHALL NOT alter either result.
4. THE MCP SERVER SHALL treat `ratingsA` and `ratingsB` as dislike scores, higher is worse, and SHALL say so in the tool description.

### R5. Tool `round_robin`
**User story:** As an agent, I want to deal tasks to several agents by their own costs, so that I get bundles, each agent's total cost and an EF1 verdict.

1. WHEN `round_robin` is called with valid input, THE MCP SERVER SHALL return `{ bundles, totals, ef1 }`.
2. THE MCP SERVER SHALL fill `bundles` from `roundRobin(items, costsPerAgent)`, as `[{ agent, tasks, totalCost }]` in agent order, with `agent` counting from 0 and `tasks` in pick order.
3. THE MCP SERVER SHALL take every `totalCost` and the `ef1` result (`{ ef1, pairs }`) from `evaluateEF1`, and SHALL expose `totals` as the array of those costs.
4. THE MCP SERVER SHALL return the result both as `structuredContent` and as one JSON text block.
5. THE MCP SERVER SHALL describe `costsPerAgent` in the tool description as "one row per agent, lower is better, row order is turn order".

### R6. Boundary validation and errors
**User story:** As an agent calling the tools, I want a clear message when my input is wrong, so that I can fix the call without guessing.

1. THE MCP SERVER SHALL validate every argument with a `zod` schema before calling the kit.
2. THE MCP SERVER SHALL accept `items` as an array of 0 to 100 entries, each a string of 1 to 200 characters or a finite number, with no duplicates.
3. THE MCP SERVER SHALL accept each rating or cost as a finite number from 0 to 1,000,000, and each `splitByA` entry as a boolean.
4. THE MCP SERVER SHALL accept `costsPerAgent` with 1 to 20 rows.
5. THE MCP SERVER SHALL require `ratingsA`, `ratingsB`, `splitByA` and every cost row to have the same length as `items`.
6. THE MCP SERVER SHALL reject unknown argument names.
7. IF validation fails, THEN THE MCP SERVER SHALL return a tool result with `isError: true` and one text block that names each bad field by path (for example `costsPerAgent[1][3]`) and states the rule it broke, and SHALL NOT call the kit.
8. IF the kit throws a `TypeError` or `RangeError`, THEN THE MCP SERVER SHALL return `isError: true` with the kit's message.
9. IF any other error occurs, THEN THE MCP SERVER SHALL return `isError: true` with the text "Internal error in <tool name>", SHALL log the details to stderr, and SHALL NOT include a stack trace or file path in the result.
10. THE MCP SERVER SHALL NOT crash or exit on any tool input.
11. THE MCP SERVER SHALL NOT mutate the parsed input.

### R7. Agents app shell and look
**User story:** As a viewer, I want the crew page to look like part of Cleaver, so that the two apps feel like one product.

1. THE APP SHALL provide `apps/agents/index.html`, which loads `styles.css` and `app.js` (as `type="module"`), and no framework, no Tailwind and no CDN script other than the Google Fonts stylesheet for Fraunces and Inter.
2. THE APP SHALL use Fraunces for headings and Inter for body text, a dark walnut background, cream paper tickets, and brass accents, in line with `.kiro/steering/design.md` and the chores app.
3. THE APP SHALL define design tokens as CSS custom properties on `:root` in `apps/agents/styles.css`, with the same names and values as `apps/chores/styles.css` for color, spacing, radius, type, duration and easing, and SHALL NOT use a hard-coded color or spacing value in a rule when a token exists.
4. THE APP SHALL show the title "The Kiro crew", one line of guidance, and a visible "Simulated" label beside the page title.
5. THE APP SHALL keep content at most 1152px wide and centered. WHILE the viewport is under 768px wide, THE APP SHALL stack the two columns in one column, naive first.
6. THE APP SHALL keep all state in memory. Reloading the page SHALL restore the initial view.
7. THE APP SHALL NOT use an em dash in any UI text.
8. THE APP SHALL size every button at least 44px by 44px, including its touch target.
9. THE APP SHALL show body text with a contrast ratio of at least 4.5:1.

### R8. Preset crew and tasks
**User story:** As a viewer, I want a believable crew with its own strengths, so that the split has something real to be fair about.

1. THE APP SHALL define in `apps/agents/data.js` exactly 9 tasks in this order: Fix login bug, Write API tests, Refactor auth, Add dark mode, Update docs, Optimise query, Set up CI, Review PR, Migrate DB.
2. THE APP SHALL define exactly 3 agents in `data.js`, each with a name, a one-line specialty and an hours row of 9 positive numbers.
3. THE APP SHALL show the full hours table (3 agents by 9 tasks) on the page, headed "Estimated hours per task", with each agent's own column or row, so the viewer can check every number.
4. THE APP SHALL label the hours "Simulated estimates" wherever the table is shown. The table SHALL carry the visible text "Simulated" and the page SHALL state that no real agents run.
5. THE PRESET SHALL be chosen so that, computed by the kit, the slowest agent under `roundRobin` finishes at least 25% sooner than under `naiveSplit`, and the `roundRobin` split passes EF1 for every pair.
6. THE PRESET SHALL give agents different strengths, with each agent's lowest hours on different tasks.
7. THE PROJECT SHALL include a test that fails if any requirement in R8.1, R8.2 or R8.5 stops holding (see R16).

### R9. Naive and fair columns
**User story:** As a viewer, I want to watch both splits side by side, so that I see what fairness changes.

1. THE APP SHALL show a left column headed "Naive split" with the caption "Tasks dealt in order, hours ignored", and a right column headed "Fair split" with the caption "Round robin: each agent picks the task that costs it least".
2. THE APP SHALL fill the left column from `naiveSplit(tasks, 3)` and the right column from `roundRobinPicks` and `roundRobin`, all imported from `../../kit/fair.js`.
3. THE APP SHALL show, for each agent in each column, a ghost, the agent's name, and a ticket for each assigned task with the task name and the hours that agent needs.
4. WHEN the page loads, THE APP SHALL show the left column complete and the right column empty with all 9 tasks in an "Unassigned" pool, and a button "Deal the picks".
5. WHEN the user activates "Deal the picks", THE APP SHALL animate the right column one pick at a time in the order of `roundRobinPicks`: the picking agent's ghost highlights, the ticket moves from the pool to that agent's bundle, and the agent's bar grows. Each pick SHALL take 900ms from start to settle, with 300ms between picks.
6. WHILE the picks are playing, THE APP SHALL disable "Deal the picks", SHALL show a "Skip to end" button, and SHALL show the pick count as "Pick N of 9" with the picker's name.
7. WHEN the user activates "Skip to end", THE APP SHALL show the final right column with no further animation.
8. WHEN the last pick settles, THE APP SHALL enable a "Replay" button that resets the right column to the empty state, and SHALL show the headline and the EF1 badges (R11, R12).
9. WHILE reduced motion is on, THE APP SHALL show the final right column at once, without transitions, SHALL show the headline and badges at once, and SHALL still offer "Replay", which re-renders the final state.
10. THE APP SHALL show pick order on each right-column ticket (a number 1 to 9) so the order is readable without animation.

### R10. Workload bars
**User story:** As a viewer, I want to see each agent's total hours, so that the imbalance in the naive split is obvious.

1. THE APP SHALL show one horizontal bar per agent in each column, with the label "N h" and the agent's name, where N is the agent's load from `evaluateEF1(...).totals`.
2. THE APP SHALL use one shared scale for all six bars: the full bar width equals the largest load across both splits.
3. THE APP SHALL mark the slowest agent's bar in each column and label it "Slowest" in text, not by color alone.
4. WHILE the right column is animating, THE APP SHALL grow each bar to the `totals` of the current pick from `roundRobinPicks`, and SHALL NOT sum hours itself. WHEN the right column is empty, every bar SHALL show 0 h.
5. THE APP SHALL expose each bar to assistive technology as a `meter` or `progressbar` role with a label such as "Pixel workload, 8 hours".

### R11. Headline metric
**User story:** As a viewer, I want one number that says what fairness bought, so that I can judge it at a glance.

1. THE APP SHALL show a headline "Slowest agent finishes X% sooner" with X from `compareSlowest(...).percentSooner`, rounded to the nearest whole number.
2. THE APP SHALL show under the headline the two numbers behind it, in the form "Naive: A h. Fair: B h." with `A = baselineFinish` and `B = fairFinish`.
3. THE APP SHALL NOT hard-code X, A or B anywhere in `index.html`, `app.js` or `data.js`.
4. WHILE the right column has not finished, THE APP SHALL show the headline area as "Deal the picks to see the result" and SHALL NOT show a partial percentage.
5. IF `percentSooner` is not greater than 0, THEN THE APP SHALL show "Fair split finishes at the same time or later" with the numbers instead of a percentage.
6. WHEN the headline appears, THE APP SHALL announce it through a polite live region.

### R12. EF1 badges
**User story:** As a viewer, I want proof that the fair split is fair to every pair, so that I can trust the headline.

1. THE APP SHALL show, under the right column only, one badge per agent pair (3 pairs), labeled with both names, for example "Pixel and Sage".
2. THE APP SHALL take each badge's state from the `pairs` entries of `evaluateEF1` for the `roundRobin` bundles, and SHALL NOT compute envy itself.
3. WHEN a pair passes EF1, THE APP SHALL show the badge as "EF1 ✓" with a check icon.
4. WHEN a pair fails EF1, THE APP SHALL show the badge as "EF1 ✗" with a cross icon, so state never depends on color alone.
5. THE APP SHALL show the badges only after the last pick settles (or at once under reduced motion).
6. WHEN a badge is activated or focused, THE APP SHALL reveal the numbers behind it: for each direction, "Name values own bundle at N h and the other bundle at M h".
7. THE APP SHALL include a one-sentence plain-language explanation of EF1: "EF1 means nobody would prefer another agent's bundle after dropping one of their own tasks."
8. THE APP SHALL NOT show EF1 badges under the left column. Reason: with the preset, the naive split also passes EF1 for all three pairs (two agents would envy a neighbour, but each by less than one task), so a naive badge would show a pass and weaken the comparison. THE PROJECT SHALL revisit this requirement if the preset changes so that the naive split fails EF1 for some pair.

### R13. Ghost crew art
**User story:** As a viewer, I want the agents to be characters, so that the page has the same charm as the cleaver mascot.

1. THE APP SHALL draw each agent as an inline SVG ghost created for Cleaver, in the line, gradient and face style of `apps/chores/mockups/mascot.svg` (same outline weight, bevel highlight, brass rivet detail and eye style).
2. THE GHOST SHALL NOT copy or trace the Kiro logo. Each ghost SHALL have its own silhouette, with a wavy hem and a tilted head accessory, and a distinct accent color (brass, teal and violet, from the glow tokens).
3. THE APP SHALL give each ghost one role accessory (for example a visor, a headband, a tiny wrench) so the three can be told apart without color.
4. THE APP SHALL define each ghost's gradients with unique ids, so three inline SVGs on one page do not collide.
5. WHEN an agent picks, THE GHOST SHALL play a short hop and its eyes SHALL look toward the picked ticket. Under reduced motion, the hop SHALL be replaced by a highlight ring.
6. THE ghost SVGs SHALL have `role="img"` and an accessible name such as "Pixel, UI specialist ghost".

### R14. Accessibility and motion
**User story:** As a user of assistive technology or reduced motion, I want the page to work for me.

1. THE APP SHALL make every control reachable and operable with the keyboard, with a visible focus ring.
2. WHEN each pick settles, THE APP SHALL announce "Pixel picked Add dark mode, 2 hours" through a polite live region. Under "Skip to end" the app SHALL announce only the final result.
3. THE APP SHALL define one `prefers-reduced-motion: reduce` block in `styles.css` that turns off every transition, animation and transform movement.
4. THE APP SHALL NOT use color as the only carrier of meaning (slowest, pass, fail, picker).
5. THE APP SHALL keep animation to `transform` and `opacity`, apart from the bar width, which may transition.

### R15. Errors in the app
**User story:** As a viewer, I want a clear message if something breaks, so that I do not see an empty page.

1. IF a kit import or call throws, THEN THE APP SHALL show a message "The crew could not be loaded. Reload the page." in place of the columns, and SHALL log the error to the console.
2. THE APP SHALL NOT call any AI service. The page has no coach text, so the cleaver-rules fallback rule does not apply here.

### R16. Tests and verification
**User story:** As a maintainer, I want fast checks that fail when the promises break.

1. THE PROJECT SHALL test every new kit helper with fast-check properties in `kit/fair.test.js`, including at least: `evaluateEF1` says `ef1` is `true` for every `roundRobin` result; `evaluateEF1.totals` matches an independent sum; `evaluateEF1` flags an allocation that gives one agent everything when that agent has positive costs and another agent has an empty bundle; `compareSlowest` equals the formula, is 0 when both bundles are the same, and is at most 100; `roundRobinPicks` regrouped equals `roundRobin`; picks use `turn mod n`; every task appears once; each pick changes only the picker's total, by that agent's cost for the item; totals never decrease; the last pick's totals equal `evaluateEF1.totals`; each pick's `totals` is its own array; no argument is mutated; validation errors match R1.8.
2. THE PROJECT SHALL test the MCP server in `mcp/server.test.js` through the SDK client over an in-memory transport: both tools return the kit's results for valid input; each validation rule in R6 returns `isError: true` with the field path; a kit `RangeError` returns its message; `createServer` writes nothing to stdout.
3. THE PROJECT SHALL smoke-test the real process once: spawn `node mcp/server.js`, list tools over stdio and get both names.
4. THE PROJECT SHALL test the preset in `apps/agents/data.test.js` as R8.7 says.
5. THE PROJECT SHALL pass `npm test`.
6. THE PROJECT SHALL be verified by hand on a local static server for R7 to R14: full run, "Skip to end", "Replay", reduced motion, keyboard only, and widths 360px, 768px and 1280px. A grep of `apps/agents` SHALL find no em dash and no `tailwind`.
7. THE PROJECT SHALL be verified in Kiro chat: after enabling the server, a prompt that calls each tool returns a result.
