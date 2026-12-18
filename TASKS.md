# Tasks

Add your own tasks as `- [ ] ...` lines at the top; the planner does those first and appends its own below.
`[x]` = verified and merged, `[!]` = blocked (left on a branch for you).

- [ ] Small rooms: when the floor is out of view, measure walls from the wall-ceiling line using the ceiling height learned in the same scan, and bound guessed walls by the clear floor seen beside them. Target FILTER=small HEIGHT=1 worst case under 10%.
- [ ] Walking scans: find the 3 worst rooms in `FILTER=normal HEIGHT=1 node tests/fuzz.mjs 40 31 v` and fix the cause of each.
- [ ] Non-rectangular rooms: make outline.js find U-shape notches and small angled corners it currently rounds off to a rectangle.
- [ ] Scale: add door height (80 in) and kitchen counter height (36 in) clues from more views; check scale p90 with and without HEIGHT=1.

## Backlog
