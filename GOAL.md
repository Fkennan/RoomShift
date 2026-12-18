# Roomshift: goal

## What it is
An iPhone web app (PWA, plain JavaScript, opened in Safari and added to the Home Screen; not reliant on Claude) that
scans a room from a live camera feed with one small on-device segmentation model, works out the room's shape
and size, furniture and floor clutter automatically (just turn the camera on and off), stays accurate while
walking, and suggests furniture layouts filtered by a prompt such as "more open space" or "more countertop
space". Extras: a Decor tab sized to the scanned room, organizing news, shuffling book recommendations.

## What "done" looks like (checkable, with `npm test` and the benchmarks in tests/)
- No crashes and no "no room" results on the stress test: `node tests/fuzz.mjs 40 <seed>` over several seeds.
- Room size error with the user's height typed in (`HEIGHT=1`): worst case under 5% on normal rooms
  (`FILTER=normal`) and under 10% on rooms smaller than 100 in (`FILTER=small`); median under 2%.
- The final fit after the camera stops takes under 3 s in node for any room.
- Every module imports cleanly in node (`npm test` checks this) and the app still loads in a browser.

## Priorities right now
1. Small rooms (closets, bathrooms, vestibules): cut the worst-case error.
2. Worst cases in walking scans and in L, U, T and angled rooms.

## Constraints and out of scope
- Plain JS modules, no build step. The app runs in iPhone Safari; the scan maths also runs in node for tests.
- Changes must make physical sense for a real iPhone in a real room: never read simulator truth or tune to
  the simulator's habits. tests/fuzz.mjs and tests/bench2.mjs define the score and must not be weakened.
- Never put a `//` comment in the middle of a line that has code after it (it swallows the code).
- Finn deploys to Netlify and tests on the phone himself.
- Never delete user data; never push untested code.
