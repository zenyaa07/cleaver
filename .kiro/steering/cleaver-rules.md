---
inclusion: always
---
# Cleaver rules
- All fairness logic lives in /kit. Apps import it. Apps never compute splits themselves.
- Plain HTML, CSS, JavaScript (ES modules). No frameworks.
- Every kit function has property-based tests (fast-check) in /kit/*.test.js.
- Chores app uses the Cut, Pick, Own rule: the cutter bundles bites into N plates, pickers each take one whole plate, the cutter takes the last plate. cutAndChoose stays in the kit for other apps. Agents app uses roundRobin.
- AI coach calls must have a prepared fallback text.
- Separation of concerns is mandatory. No file may mix state, rendering, events and data.