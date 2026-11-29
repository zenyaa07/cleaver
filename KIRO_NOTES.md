# Kiro Notes

A log of where Kiro was right, where it was wrong, and what I learned.

## 1. Spec caught my EF1 definition (Kiro was right)
- My prompt defined EF1 the goods way: remove one item from the other agent's bundle.
- Kiro's requirements used the chores version: remove one task from the envious agent's own bundle.
- Lesson: writing EARS requirements first exposed a wrong definition before any code existed.

## 2. Rating meaning bug found in spec review
- The first requirements treated cutAndChoose ratings as "how much I like it", so B took the higher plate.
- For chores this is backwards, and it disagreed with roundRobin, which uses costs.
- Fixed in requirements.md before implementation: ratings are dislike scores, B takes the lower plate.
- Lesson: review the spec for meaning, not just format.

## 3. PostFileSave command hook did not fire
- Hook: trigger PostFileSave, action "command", runs `npx vitest run kit` on kit/ saves.
- Hook loaded (Kiro Logs showed `registered: 1`), but tests never ran after:
  - my own saves in the editor,
  - Kiro edits made through shell commands.
- Checked by comparing the vitest results cache time with the file save time.
- Learned: PostFileSave fires only when the agent edits a file with its file-edit tool. Editor saves and shell writes do not count.
- Workaround: `npx vitest --watch kit` for live red/green feedback.
- Kiro blocks malformed MCP tool calls client-side, so bad-input checks live in server tests.
## 4. fairness-auditor custom agent
- File: `.kiro/agents/fairness-auditor.md` (Markdown with front matter, the body is the system prompt).
- Job: audit a proposed split and report EF1 pass or fail, who envies whom by how much, and each agent's total.
- It gets the `cleaver-fair` MCP server, `read`, `shell`, and `.kiro/steering/cleaver-rules.md` as a `file://` resource.
- None of the MCP tools audits an arbitrary split (`round_robin` builds its own). So the agent calls `evaluateEF1` from `kit/fair.js` through one `node --input-type=module -e` command.
- Read-only: `permissions.rules` allow only that command form and deny all `fs_write`. Shell can still write in theory, so the prompt also forbids it.
- Test: Kiro's split of spec tasks 59 to 69 (A: 59,61,68,69 / B: 60,62,63 / C: 64,65,66,67, costs 5,6,2,4,7,6,3,7,1,1,8).
  - Result: EF1 pass, totals A 16, B 17, C 17, B and C each envy A by 1 (excused by EF1).
  - I checked the totals by hand.
## Power: cleaver-fair-split
- What it is: `power/cleaver-fair-split/`, in the current Agent Plugins format from the Kiro docs (`plugin.json`, `mcp.json`, `skills/fair-split/SKILL.md`, no POWER.md). It bundles the `cleaver-fair` MCP server and one skill. The skill says to default to `round_robin` when each party has its own costs, to have the `fairness-auditor` agent or `evaluateEF1` check any split that did not come from `round_robin`, and never to compute fairness itself. No fairness code was added.
- Tested outside the IDE: I started the server with the command and working directory from the power's `mcp.json`. It listed `cut_and_choose`, `round_robin` and `auto_fill_plates`, and a `round_robin` call with 4 tasks and 2 agents returned totals 3 and 3 with EF1 true. `npx vitest run`: 31 files, 371 tests pass.
- Installed by hand on 28 Nov: Powers panel, Add Custom Power, Import power from a folder. Results below.
- Kiro got wrong or could not know:
  - The docs show `args` for a power's `mcp.json` but say nothing about the working directory. `../../mcp/server.js` assumes the folder is used in place and was only checked with that working directory. If the install copies the folder, the path breaks.
  - The docs page for install (`/docs/powers/install/`) returned 404, so install steps come from the create page.
- Activation test passed: Kiro Powers loaded the skill, and `round_robin` gave A t2,t3 = 3 and B t1,t4 = 3, EF1 pass.
- Auditor test passed: split A t1,t3,t4 / B t2 gave totals 7 vs 3, EF1 FAIL.
## Hook: Audit a split (manual)
- What it is: `.kiro/hooks/audit-a-split.kiro.hook`. It asks the agent to take the split from the open file or selection and hand it to `fairness-auditor`, with no maths of its own and no edits.
- Format problem: the hooks docs say you can no longer create a Manual trigger in the IDE. The v1 `.json` hooks here have no manual trigger, so I wrote the older `userTriggered` / `askAgent` format, which the docs say still appears in the Agent Hooks panel with a legacy label and a play button. The docs recommend a manually included steering file (a `/name` slash command) for new on-demand workflows. If the panel does not list the file, switch to that.
- Tested: the command form the auditor uses ran on a 2 agent, 4 task split and returned totals 3 and 3, EF1 true. The hook run itself is recorded below.
- Hook test passed: migrated to the new format. Running "Audit a split" with `split-check.md` open read the file, ran the `fairness-auditor` sub-agent and reported EF1 FAIL.
## Kiro CLI
- Ran `kiro-cli chat --agent fairness-auditor` (CLI V3) in the Kiro IDE terminal (Git Bash). `kiro-cli` was not on PATH, so I used the full path.
- The CLI ran the same `.kiro/agents/fairness-auditor.md` as the IDE, unchanged.
- `/tools` showed all 3 `cleaver-fair` MCP tools plus builtin `read`, `shell` and `write`. `write` is listed even though the agent denies file writes.
- `/context` showed agent files 0.0%: the steering resource `cleaver-rules.md` did not load in the CLI, unlike the IDE.
- Audit of A t1,t3,t4 / B t2: EF1 FAIL, totals 7 and 3, envy 6. Same report as the IDE. The kit command took 0.9s.
