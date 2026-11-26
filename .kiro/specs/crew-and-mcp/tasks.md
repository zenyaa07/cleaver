# Tasks: Kiro crew app and fair-kit MCP server

## Kit
- [x] 1. Set `"type": "module"` in the root `package.json` (no nested package.json files), add `@modelcontextprotocol/sdk@^1` and `zod` to `dependencies`, run `npm install`, confirm `node -e "import('./kit/fair.js')"` works, and run `npm test` to confirm the existing suites still pass _R2_
- [x] 2. Add `evaluateEF1` to `kit/fair.js` with validation and fast-check tests (EF1 true for every `roundRobin` result, totals match an independent sum, hoarding allocation flagged, pair shape, no mutation, validation errors) _R1.1, R1.2, R1.3, R1.8, R1.9, R16.1_
- [x] 3. Add `compareSlowest` with tests (formula, 0 for equal bundles, at most 100, zero baseline gives 0, validation) _R1.4, R1.8, R16.1_
- [x] 4. Add `roundRobinPicks` returning `{ turn, agent, item, totals }` with tests (regrouped picks equal `roundRobin`, `agent = turn mod n`, every item once, only the picker's total changes by its cost for the item, totals never decrease, last totals equal `evaluateEF1.totals`, separate `totals` arrays, more agents than items, no mutation) _R1.5 to R1.9, R16.1_

## Part 1: MCP server
- [x] 5. Create `mcp/server.js`: `createServer()`, zod schemas with the R6 limits, shared `safeParse` and error formatter (field paths), the stderr-only logging rule _R3.1 to R3.5, R6_
- [x] 6. Implement `cut_and_choose` (kit `cutAndChoose` and `describeCut`, `structuredContent` plus text) _R4_
- [x] 7. Implement `round_robin` (kit `roundRobin` and `evaluateEF1`, bundles with `agent`, `tasks`, `totalCost`) _R5_
- [x] 8. Write `mcp/server.test.js`: in-memory client tests for both tools, every R6 rule, kit error passthrough, internal-error masking, clean stdout; plus one stdio spawn smoke test that lists both tools _R16.2, R16.3_
- [x] 9. Create `.kiro/settings/mcp.json` with `cleaver-fair`, `autoApprove` for both tools. Confirm Kiro starts the server from the workspace root; if not, use the absolute path _R3.6, R3.7, R3.8_
- [x] 10. In Kiro chat, call each tool once with valid input and once with bad input, and check the results and error text _R16.7_
  - Note: Bad cut_and_choose call blocked by the Kiro client before reaching the server. Server error text covered by mcp/server.test.js (lines 175-228).

## Part 2: Agents app
- [x] 11. Create `apps/agents/data.js` with the 9 tasks, 3 agents and hours, and `data.test.js` for the preset guard (order, shape, `percentSooner >= 25`, EF1 pass, different strengths) _R8, R16.4_
- [x] 12. Create `styles.css`: tokens copied from the chores app, walnut shell, tickets, bars, badges, focus ring, buttons at least 44px, single reduced-motion block _R7, R14.3_
- [x] 13. Create `ghosts.js` and review the three ghosts against `mockups/mascot.svg` for style and against the Kiro logo for difference: unique gradient ids, accessory per role, accessible names _R13_
- [x] 14. Create `index.html`: header with "Simulated" label, headline area, two columns, hours table with the "Simulated estimates" heading, EF1 explainer, live region _R7, R8.3, R8.4, R11.4, R12.7_
- [x] 15. In `app.js`, render the naive column and its bars from `naiveSplit` and `evaluateEF1` (no EF1 badges on this column), with the shared scale and the "Slowest" mark _R9.1 to R9.4, R10, R12.8_
- [x] 16. Render the fair column from `roundRobinPicks` and `roundRobin`: pool, pick numbers, `renderRight(picksShown)` as a pure render _R9.2, R9.4, R9.10_
- [x] 17. Add the pick animation: Deal, Skip to end, Replay, pick counter, ghost hop and eye look, bar growth from each pick's `totals` (the app sums nothing), 900ms and 300ms timing, reduced-motion path _R9.5 to R9.9, R10.4, R13.5_
- [x] 18. Add the headline from `compareSlowest` (rounded, with "Naive: A h. Fair: B h."), the not-finished state, the not-greater-than-zero state, the live announcements _R11, R14.2_
- [x] 19. Add EF1 badges per pair under the right column only, with pass and fail icons, the detail reveal on focus or activation, and the delayed appearance after the last pick _R12_
- [x] 20. Add the kit-error fallback message and console logging _R15_
- [x] 21. Verify on a local static server: full run, Skip, Replay, reduced motion, keyboard only, widths 360px, 768px and 1280px; grep `apps/agents` for em dashes and `tailwind`; grep for hard-coded `39`, `38` and `18 h`, and confirm no EF1 badge appears under the left column _R7 to R14, R16.6_
- [x] 22. Run `npm test` and confirm the kit, MCP and preset suites are green _R16.5_
