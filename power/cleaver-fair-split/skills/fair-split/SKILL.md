---
name: fair-split
description: Split tasks or chores fairly between people or agents using the Cleaver kit tools, then check the split. Use when asked to split tasks, divide chores, assign work between agents, or make a fair split.
---

# Fair split

All fairness maths lives in the Cleaver kit (`kit/fair.js`), exposed by the `cleaver-fair` MCP server. Never compute a split, a total or an envy check yourself, and never invent a fairness formula.

## Step 1: Collect the inputs

You need:
- The tasks, all distinct.
- The number of people or agents.
- Each party's cost for each task (lower is better). If the user gives no costs, ask. Do not make costs up.

## Step 2: Pick the tool

| Situation | Tool |
|---|---|
| Each party has its own costs for the tasks (the usual case, and every agent split) | `round_robin` with `items` and `costsPerAgent` (one row per party, row order is turn order) |
| Two people, one cuts the tasks into two plates and the other picks | `cut_and_choose` with `items`, `ratingsA`, `ratingsB` (dislike scores, higher is worse) and `splitByA` |
| Three or more people, one cutter bundles the tasks into N plates | `auto_fill_plates` with `ratings` (0 to 100, higher is worse) and `plateCount`, then each picker takes one whole plate and the cutter takes the last |

Default to `round_robin`. Use it whenever parties value tasks differently.

## Step 3: Check the split

- `round_robin` already returns an `ef1` check. Report its verdict as given.
- For any split you did not get from `round_robin` (a person's or another agent's proposal), ask the `fairness-auditor` agent to audit it, or have it call `evaluateEF1` from `kit/fair.js`. If the agent is not available, say that the split is unchecked. Do not check it by hand.

EF1 here is the chores version: a party's envy of another is excused when removing one task from its own bundle brings its cost down to at most its cost for the other's bundle.

## Step 4: Report

Give each party's tasks and total cost, the EF1 verdict, and any pair that envies another, using the numbers the tool returned. If the tool returned an error, report the message and ask for corrected input.
