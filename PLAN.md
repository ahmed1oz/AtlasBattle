# Frontline Atlas — Overhaul Plan

Goal: turn a feature-rich but disconnected prototype into a tight, readable, deep strategy game.
Guiding rule: **every system must feed the win condition, and every number must be visible to the player.**

## Diagnosis (playtest + code audit, T0)

| Area | Finding |
|---|---|
| Stability | Map render loop crashes on turn 3 (`cw`/`ch` undefined in night/weather overlay). Setup HUD buttons throw. 3 tsc errors. |
| Art | All commander portraits broken (asset paths point to non-existent `cmdr_up_*` files). Labels collide with unit icons. |
| Core loop | **No win/lose condition** — `victoryState` is never set. Score drives nothing. |
| Economy | Oil, sanctions, mobilization, chokepoints, dynamic income are all dead code (`engine.advanceTurn` never called). Buttons mutate state nobody reads. AI never buys units. |
| AI | Acts only in the viewed theater; perfect info; fires every turn with map-wide ranges → player loses ~1 unit/turn passively (8→3 units by T9). No objectives. |
| Characters | Officer system fully written but never seeded; Command Staff & Logistics drawers never rendered. Both CQB commanders quote the same line. |
| Exploits | Ally requests are free and unlimited. |
| Supply | Two models overwrite each other; ammo/fuel refill flat regardless of supply. Fortify does nothing. |
| Tactical (CQB) | Enemies invisible, losses fast and unexplained, no planning pause, Go-codes/sappers unwired. |
| Perf | Full world redraw every frame (50m countries + patterns), O(hexes) lookups per landmark per frame. |
| Saves | ~555KB per save, orphaned blobs fill localStorage, logs uncapped. |

## Design pillars (borrowed from the best)
1. **See it, then strike it** (modern ISR warfare): long-range fires require the target to be *spotted* (drone/recon/contact). Concealment becomes the central strategic resource.
2. **Telegraphed intent** (Into the Breach): spotted enemies show their planned move/attack arrows before you end your turn.
3. **Transparent odds** (XCOM / Fire Emblem): a full combat forecast with every modifier and expected losses for both sides.
4. **Supply is maneuver** (Unity of Command): hubs are capturable; out-of-supply units don't refill ammo/fuel and lose morale; encircled units wither.
5. **Victory is political as well as military** (Shadow Empire / HoI): theater objective control + national War Support. Lose your capital or your people's will → defeat.
6. **Characters with stakes** (CK3 / Total War lords): commanders with traits, XP, levels, loyalty, and decision events.
7. **Pressure clock** (XCOM Dark Events): enemy "pending operations" with countdowns that you can preempt.
8. **Juice & clarity** (Polytopia / Frostpunk): animated counters, alerts rail, idle-unit gate on End Turn, hotkeys, onboarding hints.

## Phases (each ends with: tsc clean → build → Playwright playtest → refine)

### Phase 0 — Stabilize
- Fix render crash, HUD preset props, CQB typing; tsc clean.
- Fix portraits (map to existing images).
- Immutable-safe state cloning helper (`cloneState`) for all handlers.
- Cap logs; lean saves (strip regenerable hexes metadata), delete orphaned blobs.
- Ally requests: cooldown + cost + relation-based odds.

### Phase 1 — Core loop that can be won
- Theater **objectives** (landmarks with VP) + per-theater control %.
- **War Support** (0-100) per faction: driven by casualties, territory, oil price, sanctions, stability.
- Victory: hold ≥X% of home-theater VP for N consecutive turns, or enemy War Support collapses. Defeat: capital lost, War Support ≤0, or all units destroyed. Turn limit → graded result.
- Revive economy: dynamic income from held facilities (cities/refineries/ports), oil price driven by chokepoints & conflicts, sanctions reduce income, mobilization trades stability for manpower/income.
- Real turn report: casualties, captures/losses, income ledger, threats.
- Difficulty actually matters (AI aggression, intel, income).

### Phase 2 — Fair, readable AI
- Range rebalance: strike range limited; long-range fires need spotting.
- Fog of war: AI uses only spotted/contact info, player sees enemy intel only when spotted.
- Utility AI: objectives (capture/hold VP, protect HQ/supply, strike high-value spotted targets), retreat when broken, procure reinforcements.
- All theaters with player presence are simulated; off-screen theaters resolve abstractly.
- `state.aiIntents` → intent arrows drawn on the map.
- Pending enemy operations (Dark-Event style) with countdowns.

### Phase 3 — Characters
- Seed officers, show Command Staff drawer, trait effects in combat, XP/level-ups, decision events (choices with costs), memorial of fallen.

### Phase 4 — UI/UX polish
- HUD redesign: animated resource counters with deltas & tooltips, War Support & objectives meter, alerts rail, End Turn gate ("3 units idle"), hotkeys (Space=next unit, Enter=end turn, F1=help).
- Combat forecast panel (side-by-side bars).
- Label collision avoidance, world map faction tint + pulsing hotspots, perf caching.
- Onboarding: contextual advisor cards (dismissible), first-turn guide.

### Phase 5 — Tactical CQB battles
- Start paused (plan phase), visible incoming fire + hit markers, artillery impact telegraph, cover indicator, kill feed with causes, better balance, retreat option.

### Phase 6 — Iterate
- Repeated scripted playthroughs (headless sim + Playwright) across factions/theaters; tune balance until passive play loses, smart play wins in ~15-30 turns.

## Content & tone note
Real-world factions are kept abstract (units and counters, no gore). Actions that harm civilians/infrastructure carry War Support and international-relations penalties — which is both realistic and good design.
