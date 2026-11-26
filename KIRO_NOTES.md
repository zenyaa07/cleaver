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
