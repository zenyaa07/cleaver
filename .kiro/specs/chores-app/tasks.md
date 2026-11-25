# Tasks: Cleaver Chores app

- [x] 1. Add `describeCut` to `/kit/fair.js` with fast-check tests in `/kit/fair.test.js`, and add K1 to the fair-kit requirements _R10, K1_
- [x] 2. Add `evaluateAllocation` to `/kit/fair.js` with fast-check tests (including "`envyFreeB` is always true after `cutAndChoose`"), and add K2 to the fair-kit requirements _R10, K2_
- [x] 3. Add `chooseFor` to `/kit/fair.js` with fast-check tests (every item assigned once, B gets plate `bPlate`, order kept, agrees with `cutAndChoose` when `bPlate` matches, no mutation), and add K3 to the fair-kit requirements _R10, K3_
- [ ] 4. Create `styles.css` with the tokens (colors, spacing, radius, type, duration, easing), page shell, walnut background, buttons (min 44px), focus ring, and the `prefers-reduced-motion` block _R1, R9.7, R11_
- [ ] 5. Create `index.html` with the header, four step sections, and the inline mascot `<svg>` copied from `mockups/mascot.svg` with `data-part` attributes _R1, R8_
- [ ] 6. In `app.js`, add state, chore data, step switching, step label, focus move, in-memory reset _R1_
- [ ] 7. Build the Rate step: ticket grid, score buttons, rated summary, A to B handoff with a cleared grid, stagger and press motion _R2, R9.1_
- [ ] 8. Build the Cut step layout and placement: pointer drag, tap-select, keyboard, tray and plates, counts, CUT enable rule _R3_
- [ ] 9. Add lift, settle (FLIP) and count-up of plate totals _R9.2, R9.3.1_
- [ ] 10. Create `coach.js` with `computeCoachText` and `getCoachText`, example tests (no placement, partial, tie, normal, no em dash), and the crossfade in the Coach strip _R7, R9.3.2_
- [ ] 11. Implement the CUT moment: sequence, input lock, Web Audio sound with silent fallback, reduced-motion crossfade _R4, R9.4_
- [ ] 12. Build the Choose step: plates with B's ratings and totals, "Take Plate N", either plate can be taken via `chooseFor`, mascot pointing, dimming, 900ms hold, hover lift _R5, R9.5_
- [ ] 13. Build the Result step: loads from `evaluateAllocation` on B's actual pick, envy-free headline or "would swap" headline, slide-in, check draw, mascot hop, "Split again" _R6, R9.6_
- [ ] 14. Add the kit-error fallback screen and console logging _R10.7_
- [ ] 15. Verify on a local static server: full flow with mouse, touch (device or emulation) and keyboard; reduced motion on for every step; no `AudioContext`; width 360px, 768px and 1280px; grep the app for em dashes and for `tailwind` _R1, R9, R11_
- [ ] 16. Run `npm test` and confirm the kit suite is green _R10_
