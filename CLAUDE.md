# Frontline Atlas

Before doing anything, read `HANDOFF.md` (exact task list, in order) and `PLAN.md` (vision).

- Install: `npm install --legacy-peer-deps` (plain install fails).
- Typecheck after every change: `npx tsc --noEmit` must print nothing.
- Run: `npx vite --port=3000`. Screenshot tests: `scripts/shot.mjs` (see HANDOFF.md §2).
- Work on branch `overhaul`; commit after each task; never push to `main`.
- In App.tsx state updates always do `const clone = cloneState(prev)`, mutate clone, return it.
