---
inclusion: always
---
# Cleaver rules
- All fairness logic lives in /kit. Apps import it. Apps never compute splits themselves.
- Plain HTML, CSS, JavaScript (ES modules). No frameworks.
- Every kit function has property-based tests (fast-check) in /kit/*.test.js.
- Chores app uses cutAndChoose. Agents app uses roundRobin.
- AI coach calls must have a prepared fallback text.
