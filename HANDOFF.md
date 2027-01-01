# HANDOFF — Frontline Atlas overhaul (read this fully before touching code)

You are continuing an overhaul of this game. `PLAN.md` is the high-level vision. **This file is the
exact to-do list.** Do the tasks **in order**, one at a time. Do not skip ahead. Do not start a
"big refactor". Small, tested steps only.

---

## 0. Ground rules (follow every time)

1. Work on branch `overhaul`. Never commit to `main`. Never force-push.
2. After **every** task:
   - `npx tsc --noEmit` → must print **nothing** (zero errors). If errors, fix them before moving on.
   - Start the game and actually look at it (see §2). Take a screenshot and open it.
   - `git add -A && git commit -m "<Task id>: <what you did>"`.
3. Never delete a feature to make an error go away unless the task says so.
4. React state rule: inside any `setGameState((prev) => ...)`, ALWAYS start with
   `const clone = cloneState(prev);` (App.tsx already has `import { cloneState } from './game/clone';`),
   mutate `clone`, and return it. Never mutate `prev`. Engine functions mutate the state you pass in.
5. If a task says "done when", check every bullet. If you can't make it work after 3 tries,
   write what you tried at the bottom of this file under "Blockers" and move to the next task.
6. Keep all new game logic in `src/game/*.ts` (pure TypeScript, no React). Keep UI in `src/components/`.
7. Don't add new npm dependencies unless a task says so.

---

## 1. Setup

```bash
cd AtlasBattle
npm install --legacy-peer-deps     # plain `npm install` FAILS on peer deps; use this flag
npx tsc --noEmit                   # should print nothing
npx vite --port=3000               # dev server → http://localhost:3000
```

## 2. How to test (playwright screenshots)

`scripts/shot.mjs` drives the game in a headless browser. Playwright is NOT a dependency of the game,
so install it in a separate folder once:

```bash
# one-time: install playwright OUTSIDE the game folder
mkdir -p ../tools && cd ../tools && npm init -y && npm i playwright && npx playwright install chromium
cp ../AtlasBattle/scripts/shot.mjs .
# every time (dev server must be running on port 3000), from ../tools:
node shot.mjs '[{"click":"2026 Ukraine","wait":2000,"shot":"play"},{"click":"End Turn","wait":2500,"shot":"turn2"}]'
```
Screenshots go to `../shots/<name>.png`. Each step can have: `click` (visible text), `xy` ([x,y] mouse
click), `key` (keyboard key), `eval` (JS expression, result printed), `wait` (ms), `shot` (file name).
Page errors are printed at the end — **any `PAGEERR` line is a bug you must fix**.

Known click coordinates (viewport 1600x900, 2026 Ukraine):
- `[901,320]` = your Kharkiv unit (M2A3). `[922,262]` = enemy at Belgorod (ISK-M). Clicking the first
  then the second opens the battle briefing. Then click text `Fight Live Battle` or `Quick Resolve (Roll)`.

---

## 3. What the game is (map of the code)

| File | What it does |
|---|---|
| `src/App.tsx` | The whole game screen. All handlers (`handleEndTurn`, `handleFreeMapClick`, …), the top bar, bottom dock, drawers, modals. |
| `src/game/types.ts` | ALL data types. `GameState` is the save-game object. |
| `src/game/scenarios.ts` | `createInitialGameState(year, faction, cadence, difficulty)` builds a new game. |
| `src/game/continuousEngine.ts` | **The real turn engine.** `moveUnitFree`, `attackUnitFree`, `advanceTurnContinuous` (End Turn + AI). |
| `src/game/engine.ts` | Old hex engine. Only these are still used: `areAtWar`, `getRelation`, `recomputeSupply`, `fortifyUnitHex`, `resupplyReinforceUnit`, `procureWeaponUnit`, `performDiplomacyAction`, `toggleChokepoint`, save/load. `advanceTurn` (line ~825) is **dead code** but contains the economy logic you will reuse. |
| `src/game/tacticsEngine.ts` | `analyzeTacticalCombat` (hit chance + modifiers), `rollLuckyCheck` (d100), ops. |
| `src/game/intel.ts` | **NEW.** Fog of war: `isUnitVisibleTo(state, unit, factionId)`, `isUnitVisibleToPlayer`. Not wired yet. |
| `src/game/clone.ts` | **NEW.** `cloneState(s)` = deep copy. |
| `src/game/officers.ts` | Officer/character system. Fully written, **never called** (see Task 3.1). |
| `src/game/logistics.ts` | Roads, supply hubs, weather, clock. Partially used. |
| `src/game/allyComms.ts` | Ally requests (now with cooldowns). |
| `src/game/streetBattleEngine.ts` + `src/components/StreetBattleCanvas.tsx` | Real-time CQB battle mode. |
| `src/components/WarRoomCanvas.tsx` | Canvas renderer for world map + theater maps + units. |
| `src/components/*Drawer.tsx` | Side panels. `CommandStaffDrawer` and `LogisticsDrawer` are **never rendered** yet. |

Coordinates: units have `lon`/`lat` (degrees). Distances use `geoDist(theaterId, lon1, lat1, lon2, lat2)`
in `continuousEngine.ts`. "span" = `THEATERS[id].maxLon - THEATERS[id].minLon` (theater width); most
ranges are fractions of span.

Objectives = entries of `state.hexes` that have a `label` and `terrain !== 'water'`. They have
`controller` (who holds it), `vp` (value), `facility` ('capital' | 'city' | 'port' | 'refinery' | …).

---

## 4. Already DONE (commit dafc8a2, Phase 0)

- Map render crash on turn 3 fixed (`cw`/`ch` → `width`/`height` in WarRoomCanvas).
- tsc clean. Dead HUD-preset buttons removed from setup screen.
- Commander portraits fixed (paths in `src/game/assets.ts`).
- All App.tsx handlers use `cloneState(prev)` (no more mutating React state).
- Lean saves (hexes stored as a small delta; orphaned save blobs deleted; logs capped at 80 in saves).
- Ally requests: cooldown per request + −4 relation each ask; drawer shows "Available in N turns".
- New types in `types.ts`: `AiIntent`, `PendingThreat`, `TheaterObjective`, `CampaignEvent`,
  `CampaignEventChoice`, and optional `GameState` fields: `aiIntents`, `pendingThreats`,
  `warSupport`, `holdTurns`, `maxTurns`, `allyCooldowns`, `turnStats`, `pendingEvents`, `fallenOfficers`.
- New `src/game/intel.ts` (fog of war helpers, not wired yet).

## 5. Known bugs still open (from code audit)

- No win/lose condition: `state.victoryState` is never set on the live code path. → Task 1.3
- Economy is dead: income is flat; oil/sanctions/mobilization/chokepoints do nothing. → Task 1.2
- AI only acts in the theater the player is currently looking at (`continuousEngine.ts` ~line 550). → Task 2.4
- AI range too big: air/missile/drone fire range up to 45% of map width (`continuousEngine.ts` line ~52) → player loses ~1 unit/turn doing nothing. → Task 2.1
- AI has perfect information. → Task 2.2
- `lastTurnSummary` hardcodes casualties/captures to 0 (`continuousEngine.ts` ~line 610). → Task 1.4
- `stepWorldClock` (logistics.ts ~line 307) also increments `currentDay` → date advances twice. → Task 1.5
- `state.logs` grows forever in memory. → Task 1.5
- Fortify costs $12M but `hex.fortification` is never read by combat. → Task 2.5
- Officers never seeded; Command Staff & Logistics drawers never rendered. → Tasks 3.1, 3.2
- In street battles, guerrilla "exfiltrate" = victory after one IED hit (`streetBattleEngine.ts` ~1722). → Task 5
- `handleExitBattle` in App floors a winning unit's strength at 18 — fine, leave it.
- Perf: WarRoomCanvas redraws every country every frame, and does `Object.values(st.hexes).find(...)` per landmark per frame (~line 1032). → Task 4.6

---

## PHASE 1 — Make the campaign winnable

### Task 1.1 — Create `src/game/campaign.ts` with helpers

Create the file with exactly these exports (write the bodies yourself, they're simple):

```ts
import { FactionId, GameState, HexCell, TheaterId } from './types';
import { FACTIONS } from './factions';
import { areAtWar, getRelation } from './engine';

/** Labeled, non-water hexes in a theater = objectives. */
export function getObjectives(state: GameState, theaterId: TheaterId): HexCell[] {
  return Object.values(state.hexes).filter((h) => h.theaterId === theaterId && !!h.label && h.terrain !== 'water');
}

/** True if faction b is the same as a, or allied/partner with a. */
export function isSameSide(state: GameState, a: FactionId, b: FactionId | null): boolean {
  if (!b) return false;
  if (a === b) return true;
  const st = getRelation(state, a, b).status;
  return st === 'allied' || st === 'partner';
}

/** The theater the player's campaign is decided in. */
export function getPrimaryTheater(state: GameState): TheaterId {
  // 1) first home theater of player that has player units; 2) theater of first player unit; 3) homeTheaters[0]
}

/** Share (0..1) of objective VP in the theater held by the player's side. */
export function getPlayerVpShare(state: GameState, theaterId: TheaterId): number {
  // sum h.vp (use Math.max(1, h.vp)) for objectives where isSameSide(state, player, h.controller) / total
}

/** Main enemy in the theater = at-war faction with the most units there. */
export function getMainEnemy(state: GameState, theaterId: TheaterId): FactionId | null {}

/** Called once when a campaign starts (and after loading an old save). Safe to call twice. */
export function initCampaign(state: GameState): void {
  // state.warSupport ??= {} ; for every faction id in state.factions:
  //   state.warSupport[id] ??= clamp(40 + factionState.stability * 0.45, 30, 90)
  // state.holdTurns ??= 0
  // state.maxTurns ??= cadence 'monthly' ? 24 : cadence 'biweekly' ? 36 : cadence 'weekly' ? 48 : 60
  // state.pendingThreats ??= []
  // state.turnStats = { ownLost: 0, enemyLost: 0, captured: 0, lost: 0, ownDamage: 0, enemyDamage: 0 }
}
```

Call `initCampaign(fresh)` in `App.tsx` `handleStartCampaign` right after `seedInitialTactics(fresh)`
(~line 158), and `initCampaign(loaded)` in `handleLoadSave` after `seedInitialTactics(loaded)` (~line 190).
Also in the initial `useState<GameState>(() => {...})` at the top of App.

**Done when:** tsc clean; in the browser console after starting a game nothing errors.
Quick check: add `{"eval":"1"}` steps are fine; just make sure no PAGEERR.

### Task 1.2 — Revive the economy (per turn)

In `campaign.ts` add `export function runEconomyTurn(state: GameState): void`. Copy the logic from
dead `engine.ts` `advanceTurn` (~lines 850–875: oil price + the "Economy & Resource tick" loop) and add:

- Facility income: for each objective hex, the controller faction gets `+` per turn:
  capital 14, city 6, port 8, refinery `Math.round(8 * state.oilPrice / 85)`, supply_hub 3, airbase 2, others 1.
  Multiply by `h.integrity / 100`.
- Unit upkeep: each faction pays `1.2` per unit it owns (round the total).
- `f.incomePerTurn` = final net number (so the UI shows the real value). Treasury += incomePerTurn.
- Keep the clamp `Math.max(6, …)` so nobody goes broke instantly.

Then in `continuousEngine.ts` `advanceTurnContinuous`, REPLACE the block under `// Refresh income & units`
that does `f.treasury += Math.max(8, f.incomePerTurn); f.munitions += 30; f.fuel += 26` with a call to
`runEconomyTurn(state)`. Keep the per-unit refresh loop below it but change ammo/fuel refill to depend on supply:
`u.ammo += u.supply >= 55 ? 26 : 8; u.fuel += u.supply >= 55 ? 24 : 7;` and if `u.supply < 35`:
`u.morale -= 5; u.strength = Math.max(10, u.strength - 3)`.

**Done when:** Economy drawer shows income that changes when you capture a city; mobilization
"Total War" visibly raises income next turn; oil price moves between turns.

### Task 1.3 — War Support + Victory / Defeat

In `campaign.ts` add `export function evaluateCampaign(state: GameState): void` and call it at the END
of `advanceTurnContinuous` (just before `state.lastTurnSummary = {`).

War Support changes per turn (clamp 0..100), using `state.turnStats`:
- Player side: `-4 * ownLost`, `+2 * enemyLost`, `+3 * captured`, `-3 * lost`,
  `-0.5 * sanctionedBy.length`, `-1` if mobilizationLevel === 3, `+0.5` if mobilizationLevel === 1,
  `-1` if oilPrice > 120 and faction baseOilOutput < 20.
- Main enemy (getMainEnemy): mirror (`-4 * enemyLost`, `+2 * ownLost`, `-3 * captured`, `+3 * lost`).
- Non-state factions (`FACTIONS[id].isNonState`): multiply casualty effects by 0.5 (they're resilient).
- Every other faction drifts 1 point toward 60.

Victory / defeat (set `state.victoryState = { ended: true, outcome, title, reason }`):
- VICTORY "Decisive Victory": `getPlayerVpShare(primary) >= 0.65` for **3 consecutive turns**
  (use `state.holdTurns`: +1 when ≥ 0.65, reset to 0 otherwise).
- VICTORY "Enemy Sues for Peace": main enemy war support <= 0.
- DEFEAT "Capital Fallen": the player's capital objective (facility 'capital' whose label matches
  `FACTIONS[player].capital.name`, if it exists in the primary theater) is controlled by an enemy.
  Give 1 turn of grace: only defeat if it was also enemy-held last turn (store a flag `capitalLostLastTurn` — add it as optional to GameState in types.ts).
- DEFEAT "Home Front Collapsed": player war support <= 0.
- DEFEAT "Forces Destroyed": player has 0 units in primary theater AND treasury < 40.
- TURN LIMIT: `state.turn >= state.maxTurns` → VpShare ≥ 0.5 = victory "Negotiated Victory", else 'stalemate' "Frozen Conflict".

Reset `state.turnStats` to zeros at the START of `advanceTurnContinuous` (after `state.turn += 1`).
In `attackUnitFree` (continuousEngine.ts) increment turnStats: when defender destroyed → if defender is
player side `ownLost++` else if attacker is player side `enemyLost++`. In `moveUnitFree` landmark capture
(the `for (const k in state.hexes)` block at the end) → if capturer is player side `captured++`; if the
previous controller was player side `lost++`. Also count street-battle results in `App.tsx handleExitBattle`
(units removed with strength 0).

Guard: `state.turnStats ??= {...zeros}` before incrementing (old saves).

**Done when:** a headless test passes: write `scripts/sim.ts` that creates a 2026 Ukraine game
(`createInitialGameState(2026,'ukr','biweekly','standard')`, `recomputeSupply`, `seedInitialTactics`,
`initCampaign`), sets `activeTheaterId='ukraine'`, calls `advanceTurnContinuous` 40 times, prints each
turn: turn, player unit count, warSupport ukr/rus, vpShare, victoryState. Run: `npx tsx scripts/sim.ts`.
The game must END (victoryState set) by turn 36 at the latest.

### Task 1.4 — Real turn report

Replace the `state.lastTurnSummary = {...}` in `advanceTurnContinuous` so `hexesCaptured`, `hexesLost`,
`enemyCasualties`, `ownCasualties` come from `state.turnStats`, and `treasuryDelta` is the real change
(store player treasury at start of the function, subtract at the end).

In App.tsx the turn summary popup (search `TURN SUMMARY RECAP`) — add a row showing
"War Support: NN (+/-d)" for player and main enemy, and "Objectives held: X%" with "Hold 65% for 3 turns to win (N/3)".

**Done when:** screenshot after End Turn shows non-zero numbers when fighting happened.

### Task 1.5 — Small fixes
- `logistics.ts stepWorldClock` (~line 307): remove the code that increments `currentDay` on day rollover
  (the calendar is already advanced in `advanceTurnContinuous`).
- At end of `advanceTurnContinuous`: `state.logs = state.logs.slice(0, 150);`
- `difficulty` (state.difficulty): in `runEconomyTurn`, AI factions (not player) get income × 1.0 standard,
  × 1.15 hard, × 1.3 realism. In AI firing (Task 2) 'standard' AI skips attacks with odds < 45, hard < 38, realism < 32.

### Task 1.6 — HUD: War Support + Objective meter
In App.tsx top `<header>` (~line 712), next to the resources, add:
- "Support NN" (green > 60, amber 30–60, red < 30).
- "Obj XX%" with a thin progress bar and a tick at 65%.
Hovering (title attribute is fine) explains: "Hold 65% of objective value in <theater> for 3 turns to win."

**Commit Phase 1.** Run the sim and a browser playtest (play 5 turns, capture a city by moving a unit
next to a label) before moving on.

---

## PHASE 2 — Fair, readable AI

### Task 2.1 — Range rebalance (`continuousEngine.ts getUnitFireRangeDeg`, line ~37)
Change caps: missile `min(0.30, 0.14 + range*0.04)`, air `min(0.26, …)`, drone `min(0.22, …)`, naval `min(0.26, …)`.
Artillery cap `0.22`. Keep infantry/armor as is.

### Task 2.2 — Fog of war
- `canUnitFireAt` (line ~66): add at the top, after the war check:
  `if (!isUnitVisibleTo(state, defender, attacker.factionId)) return false;` (import from `./intel`).
  This means long-range fire needs spotting (drones/recon). THIS IS THE CORE NEW MECHANIC.
- When a unit fires (`attackUnitFree`), set `attacker.spotted = true` (firing reveals you) unless it
  scooted into cover (existing scoot code sets concealed; leave that, but set spotted = true before it).
- WarRoomCanvas: enemy units where `!isUnitVisibleToPlayer(state, u)` must not be drawn/hovered/clicked.
  Find where units are drawn and where hover/click hit-tests units (search `onHover(` and `onMapClick(`
  in WarRoomCanvas.tsx) and skip those units.
- Ops drawer "Drone Recon Sweep" already sets `spotted` on enemies (check `tacticsEngine.ts` isr_recon) —
  it already does (`e.spotted = true` in tacticsEngine.ts ~line 502); that's how the player reveals targets. Note `spotted` is reset to false every turn in advanceTurnContinuous — keep that.

**Done when:** at game start you can't see every enemy; after Drone Recon Sweep more appear; sim shows
player no longer loses a unit every turn while passive (≤ 3 units lost by turn 10).

### Task 2.3 — Smarter AI (utility scoring) — rewrite the AI loop in `advanceTurnContinuous` (~line 549)
For each AI unit, compute candidate actions and pick the highest score:
- `attack(target)`: only if `canUnitFireAt`. score = `hitChance + 30*(target is HQ-type: artillery/air_defense/missile) + 20*(target.strength<35) - 40*(expected attacker loss > 20)`. Skip if hitChance below difficulty threshold (Task 1.5).
- `capture(objective)`: nearest objective not held by its side, score = `40 + vp*8 - distance/span*60`. Move toward it (use `moveUnitFree` with a point limited by `getUnitMoveRadiusDeg(u)*0.9`).
- `retreat`: if `u.strength < 30 || u.morale < 30`, score 80: move away from nearest enemy toward nearest friendly-held objective.
- `hold`: score 25 (indirect units prefer hold if an enemy is within 1.2× fire range). If holding, `u.entrenchment = min(3, +1)`.
Limit: max 1 incoming-engagement popup per turn (existing behaviour) — keep it.

### Task 2.4 — Simulate all theaters
Change the AI unit filter (line ~550) to all theaters where the player has units OR that is `state.activeTheaterId`.
Other theaters: skip (they're background).

### Task 2.5 — Fortification matters
In `tacticsEngine.ts analyzeTacticalCombat`, find the defender modifiers; add factor
`{ label: 'Fortified', value: -6 * hexFortification, tone: 'bad' }` to attacker hit chance, where
hexFortification = fortification of the defender's nearest hex (`getUnitHex` in engine.ts or nearest by geoDist).

### Task 2.6 — Telegraphed intent (Into the Breach)
At the END of `advanceTurnContinuous` (after AI acted, after evaluateCampaign), compute next-turn
intents: for each AI unit that `isUnitVisibleToPlayer`, run the same scoring as Task 2.3 but DON'T
execute; push `{ unitId, factionId, theaterId, kind, fromLon, fromLat, toLon, toLat, targetUnitId, targetLabel }`
into `state.aiIntents` (reset the array first). Cap at 12.
WarRoomCanvas: draw them in the theater view: dashed red arrow for move/capture, solid red arrow +
small reticle on target for attack/strike, faint grey for retreat. Animated dash offset looks great
(`ctx.setLineDash([8,6]); ctx.lineDashOffset = -now*0.03`).
(The AI doesn't have to follow the intent exactly next turn; it's a forecast.)

### Task 2.7 — Pending threats (XCOM dark events)
In `campaign.ts` `tickThreats(state)`, called in `advanceTurnContinuous`:
- 25% chance per turn, if fewer than 2 threats, the main enemy starts one with `turnsLeft: 3`, random from:
  `strike_wave` ("Missile Barrage": on trigger, 3 random visible player units in primary theater take 15–25 strength),
  `offensive` ("Ground Offensive": on trigger, all enemy units in theater +20 morale and get a free move toward nearest objective),
  `cyber` ("Grid Cyberattack": player income −30% for 2 turns → store as a threat with effect and turnsLeft),
  `propaganda` ("Info Campaign": player war support −8).
- Each turn decrement `turnsLeft`; at 0, apply effect, log it, remove.
- Player can cancel a threat by paying `counterCost` (40–90). Add a small "Threats" list UI: a panel
  under the top action bar in App.tsx showing each threat: name, turns left, "Counter $XXM" button.
  Handler: `cloneState`, check treasury, subtract, remove threat, toast.

**Commit Phase 2.** Run sim + playtest.

---

## PHASE 3 — Characters

### Task 3.1 — Seed officers
In `initCampaign` call `ensureAllActiveOfficers(state)` (from `./officers`) — it creates officers for
factions that have units. Check that `state.officers` has entries after starting (sim can print length).

### Task 3.2 — Show Command Staff + Logistics drawers
In `App.tsx`:
1. Add `'staff' | 'logistics'` to the `OpenDrawer` type (top of file).
2. Add two buttons in the BOTTOM COMMAND DOCK (copy an existing drawer button; icons `Users` and `Truck`
   from lucide-react) labelled "Command Staff" and "Logistics".
3. Render:
```tsx
{drawer === 'staff' && (
  <CommandStaffDrawer
    gameState={gameState}
    onClose={() => setDrawer('none')}
    onAssignSeat={(id, seat) => setGameState((prev) => { const c = cloneState(prev); const r = assignCouncilSeat(c, id, seat); showToast(r.message); return r.ok ? c : prev; })}
    onRewardOfficer={(id, kind) => setGameState((prev) => { const c = cloneState(prev); const r = rewardOfficer(c, id, kind); showToast(r.message); return r.ok ? c : prev; })}
    onDispatchSpy={(id, target, action) => setGameState((prev) => { const c = cloneState(prev); const r = dispatchEspionageMission(c, id, target, action); showToast(r.message); if (r.rollCheck) setRollCheck(r.rollCheck); return r.ok ? c : prev; })}
  />
)}
{drawer === 'logistics' && (
  <LogisticsDrawer
    gameState={gameState}
    activeTheaterId={gameState.activeTheaterId}
    onClose={() => setDrawer('none')}
    onMotorizeHub={(hubId) => setGameState((prev) => { const c = cloneState(prev); const r = motorizeSupplyHub(c, hubId); showToast(r.message); return r.ok ? c : prev; })}
    onBridgeAction={(roadId, a) => setGameState((prev) => { const c = cloneState(prev); const r = toggleBridgeSabotage(c, roadId, a); showToast(r.message); return r.ok ? c : prev; })}
    onStabilizeDistrict={(tid, name) => setGameState((prev) => { const c = cloneState(prev); const r = stabilizeDistrict(c, tid, name); showToast(r.message); return r.ok ? c : prev; })}
  />
)}
```
(Both are named exports: `import { CommandStaffDrawer } from './components/CommandStaffDrawer';` and `import { LogisticsDrawer } from './components/LogisticsDrawer';`. Import the engine functions from `./game/officers` and `./game/logistics`.)
4. In `handleExitBattle` call `applyPostBattleOfficerProgression(clone, finalBattle.outcome === 'victory')`
   (you'll need to switch that handler to the cloneState pattern).

### Task 3.3 — Officer traits affect combat
In `analyzeTacticalCombat`, add a factor from `getCouncilBonuses(state, attacker.factionId)` (officers.ts
line ~190 — returns `{ hitBonus, moraleBonus, supplyBonus, spyBonus, lowLoyaltyRisk }`). Add `hitBonus` to hit chance. Show it as `{ label: 'Staff: <name>', value, tone:'good' }`.

### Task 3.4 — Decision events (CK3 style)
In `campaign.ts` `maybeSpawnEvent(state)` (called each turn, 20% chance, max 1 pending):
pick from ~8 hand-written events using the player's officers, e.g.:
- "Ambitious General" (officer ambition > 70): Promote (+loyalty 20, −$40M) / Rebuke (−loyalty 25, +war support 2) / Ignore (−loyalty 10).
- "Supply Graft Discovered": Purge (−1 officer loyalty 30, +stability) / Cover up (+$30M, −war support 4).
- "Foreign Journalist Embedded": Allow (+war support 5, enemy spots one random player unit) / Deny (−relations with allies 5).
- "Veteran's Request for Leave", "Drone Factory Offer", "Ceasefire Feelers", "Sabotage at Depot", "Hero of the Front".
Store in `state.pendingEvents`. In App.tsx show a modal (portrait, title, body, 2–3 choice buttons
with the `detail` text under each). Clicking → `resolveEvent(state, eventId, choiceId)` in campaign.ts
(switch on event kind + choice id). Every choice must have a visible consequence in `detail`.

### Task 3.5 — Unique commander look
30 factions share 6 portrait images (src/assets/images/cmdr_*.jpg). Make a `CommanderPortrait` component:
`<img>` with `object-position` varied per faction (hash of faction id → e.g. `50% 20%`, `40% 30%`),
a faction-colored border + small faction color bar, and a CSS filter variation (`hue-rotate(±10deg) saturate(0.9..1.1)`).
Use it everywhere a commander portrait is shown (grep `portraitUrl`). Give every commander a unique
quote: in `commanders.ts` use `motto` in the briefing instead of the shared `quips.engage`.

**Commit Phase 3.**

---

## PHASE 4 — UI/UX polish

### Task 4.1 — End Turn gate + hotkeys
- End Turn button text: if `readyUnits.length > 0` show "End Turn (N idle)" in amber; still clickable.
- Hotkeys in the existing `onKey` handler in App.tsx: `Space` = next ready unit (`handleNextReadyUnit`),
  `Enter` = End Turn, `?` or `F1` = toggle a help overlay listing all hotkeys. Ignore when typing in inputs.

### Task 4.2 — Animated resource counters
Small component `AnimatedNumber` (tween from old to new value over 500ms with requestAnimationFrame);
show a green/red "+12"/"−8" delta chip for 2s when it changes. Use it for Cash/Ammo/Fuel/Troops/Support.

### Task 4.3 — Alerts rail
Under the top bar on the right: list of clickable alerts computed each render:
"N units out of supply" (supply < 35), "Officer disloyal" (mood === 'disloyal'), "Threat in N turns",
"Capital under threat" (enemy unit within 0.1 span of capital). Click jumps to theater / opens drawer.

### Task 4.4 — Combat forecast panel
The hover tooltip in App.tsx (search `HOVER TOOLTIP WITH LIVE TACTICAL ODDS`) → make it a proper panel:
two bars side by side (attacker/defender) showing current strength and shaded expected loss range
(`defenderDamageMin..Max`, `attackerDamageMin..Max`), big hit % , then ALL factors (not just 5) with +/- colors.

### Task 4.5 — Onboarding
On first campaign start (localStorage flag `fa_tutorial_done`), show 5 dismissible step cards in
sequence: 1) select a unit, 2) move inside blue circle, 3) enemies are hidden — use Ops → Drone Recon,
4) capture objectives (hold 65% for 3 turns), 5) End Turn & watch red intent arrows. "Skip tutorial" button.

### Task 4.6 — Map renderer (WarRoomCanvas.tsx) — bigger task, do in sub-steps, commit after each
a) Perf: build a `Map<string, HexCell>` of landmark label → hex ONCE (useMemo on gameState.hexes) instead of
   `Object.values(st.hexes).find(...)` in the render loop (~line 1032). Create patterns once, not per frame.
b) Label collision: before drawing labels, keep an array of drawn rectangles; for each label try offsets
   (below, above, right, left); skip if all overlap (show on hover instead). Unit labels have priority.
c) Objectives: draw labeled landmarks as a diamond in the controller's faction color, with VP pips, and a
   star for capitals. Pulse if enemy and friendly units both within 0.08 span.
d) World map: fill countries by faction affiliation color (dim), player country brighter; fix overlapping
   hotspot labels (Gaza/Levant) using the same collision approach.
e) Units: small status pip (dug-in / pinned / low supply / hidden); dim units that already acted.

### Task 4.7 — Title/setup polish
Add a subtle animated "scanline/vignette" overlay on the title, a faction emblem color block in setup list,
and show per faction "Difficulty: Easy/Medium/Hard" based on starting unit ratio in its home theater.

**Commit Phase 4.**

---

## PHASE 5 — Live CQB street battle (`streetBattleEngine.ts`, `StreetBattleCanvas.tsx`)

Keep the exported API used by App.tsx: `createStreetBattle`, `previewUnitParticipants`, `StreetBattleState`
(App reads `units[].sourceUnitId`, `units[].strengthWeight`, `units[].hp`, `outcome`, `outcomeReason`,
`enemyKills`, `playerLosses`, `areaName`, `theaterId`), `BattleEngagementInfo`, and `<StreetBattleCanvas initialBattle onExit />`.

Playtest finding: lost 5 of 6 units in 20 seconds to enemies never seen. Do in order:
1. Start PAUSED with a "Begin Assault (Space)" button and a 3-line objectives card; Space toggles pause.
2. Every shot draws a tracer; unseen enemy that fires gets a pulsing "contact" marker for 3s.
3. Damage ×0.5 for units in heavy cover; suppression pins before it kills. Target battle length 2–5 min.
4. "Retreat" button: units run to entry edge; battle ends as 'defeat' keeping survivors.
5. MLRS/artillery shows impact circle with 2s countdown before it lands.
6. Fix exfiltrate-victory-after-one-IED (~line 1722): require ≥ 3 enemy kills or ≥ 50% enemy strength lost.
7. After-action card (kills, losses, MVP) with "Return to Map" before calling `onExit`.
8. Perf: only call `setHud` when values actually changed, max 4×/sec.

**Commit Phase 5.**

---

## PHASE 6 — Balance loop
Use `scripts/sim.ts` (from Task 1.3). Add a mode where the player side is ALSO controlled by the AI
function. Targets:
- Passive player (no actions): loses by turn ~20–30 (not turn 3, not never).
- AI-vs-AI in Ukraine: result varies between runs (not always the same side).
- Try 4 scenarios: 2026 Ukraine (ukr), 2026 Gaza (isr and hmas), 2026 Taiwan (twn), 2025 Sahel (mli).
Tune numbers in `campaign.ts` and `getUnitFireRangeDeg` only. Write results in a table at the bottom of this file.

---

## Blockers
(write here if stuck)

## Balance results
(write here)
