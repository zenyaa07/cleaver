# Tasks: agent-bench
Run `npx vitest run` after each task and fix failures.
- [x] 1. `seed.js`, `tools/write-sets.js`, `data/sets.json`, `data/rules.md`, `data.test.js` _R1_
- [x] 2. `score.js` and `score.test.js` with hand-made splits _R3, R6.3_
- [x] 3. `cleaver.js` and `cleaver.test.js` with the fast-check EF1 property _R2.3, R6.2_
- [x] 4. `errors.js`, `parse.js`, `prompts.js`, `negotiate.js` and tests with a fake chat _R2.1, R2.2_
- [x] 5. `budget.js`, `pacer.js` and tests _R4.2, R4.3_
- [x] 6. `env.js`, `llm.js`, `store.js` and tests with a fake fetch _R4.3, R4.5, R5.1_
- [x] 7. `report.js` and `report.test.js` including the API-unavailable fallback _R5_
- [x] 8. `runner.js`, `run.js`, `separation.test.js`, `.gitignore` entries _R4, R6.1_
- [~] 9. Run `node bench/run.js --pilot`; if every set is scored with no crash, run `node bench/run.js`
- [x] 10. Write `bench/results/SUMMARY.md`
