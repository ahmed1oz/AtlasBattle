import {
  CombatPreview,
  DiplomacyRelation,
  FactionId,
  GameState,
  HexCell,
  LogEntry,
  SaveSlotMeta,
  TerrainType,
  TheaterId,
  Unit,
  VisualEffect,
  WeaponSpec,
} from './types';
import { FACTIONS, FACTION_LIST } from './factions';
import { WEAPONS, WEAPON_LIST } from './weapons';
import { HEX_DIRS, hexDistance, hexId } from './theaters';
import { createInitialGameState, formatDateLabel, pairKey } from './scenarios';

export const TERRAIN_DEFENSE_BONUS: Record<TerrainType, number> = {
  plains: 0,
  steppe: 0,
  coastal: 0.08,
  desert: 0.05,
  forest: 0.28,
  marsh: 0.25,
  mountain: 0.45,
  urban: 0.48,
  water: 0,
};

export const TERRAIN_MOVE_COST: Record<TerrainType, number> = {
  plains: 1,
  steppe: 1,
  coastal: 1,
  desert: 1.2,
  forest: 1.6,
  marsh: 2.0,
  mountain: 2.3,
  urban: 1.1,
  water: 99,
};

const SAVE_PREFIX = 'frontline_atlas_save_';
const SAVE_INDEX_KEY = 'frontline_atlas_save_index';

let logSeq = 1000;
function nextLogId(): string {
  return `log_${Date.now()}_${++logSeq}`;
}

function nextFxId(): string {
  return `fx_${Date.now()}_${++logSeq}`;
}

export function getRelation(state: GameState, a: FactionId, b: FactionId): DiplomacyRelation {
  if (a === b) {
    return { status: 'allied', score: 100, sanctions: false, aidActive: false, proxyFunded: false, embargo: false };
  }
  return (
    state.relations[pairKey(a, b)] ?? {
      status: 'neutral',
      score: 0,
      sanctions: false,
      aidActive: false,
      proxyFunded: false,
      embargo: false,
    }
  );
}

export function areAtWar(state: GameState, a: FactionId, b: FactionId): boolean {
  if (a === b) return false;
  return getRelation(state, a, b).status === 'war';
}

export function areAllied(state: GameState, a: FactionId, b: FactionId): boolean {
  if (a === b) return true;
  const st = getRelation(state, a, b).status;
  return st === 'allied' || st === 'partner';
}

export function getUnitAt(state: GameState, theaterId: TheaterId, q: number, r: number): Unit | undefined {
  return state.units.find((u) => u.theaterId === theaterId && u.q === q && u.r === r && u.strength > 0);
}

export function getUnitHex(state: GameState, unit: Unit): HexCell | undefined {
  return state.hexes[hexId(unit.theaterId, unit.q, unit.r)];
}

// Compute supply level for all hexes and units via BFS from friendly hubs
export function recomputeSupply(state: GameState): void {
  const byTheater: Record<string, HexCell[]> = {};
  for (const k in state.hexes) {
    const h = state.hexes[k];
    h.supplyLevel = h.terrain === 'water' ? 80 : 28;
    if (!byTheater[h.theaterId]) byTheater[h.theaterId] = [];
    byTheater[h.theaterId].push(h);
  }

  for (const theaterId in byTheater) {
    const cells = byTheater[theaterId];
    const queue: Array<{ h: HexCell; level: number }> = [];
    const seen = new Map<string, number>();

    for (const h of cells) {
      if (
        h.controller &&
        (h.facility === 'capital' || h.facility === 'supply_hub' || h.facility === 'port' || h.facility === 'airbase')
      ) {
        const startLvl = Math.max(40, Math.round(h.integrity * 1.0));
        queue.push({ h, level: startLvl });
        seen.set(`${h.controller}:${h.id}`, startLvl);
        h.supplyLevel = Math.max(h.supplyLevel, startLvl);
      }
    }

    let head = 0;
    while (head < queue.length && head < 5000) {
      const { h, level } = queue[head++];
      if (level <= 36) continue;
      const drop = h.terrain === 'mountain' || h.terrain === 'marsh' ? 14 : h.terrain === 'desert' ? 11 : 8;
      const nextLvl = level - drop;
      for (const [dq, dr] of HEX_DIRS) {
        const nb = state.hexes[hexId(h.theaterId, h.q + dq, h.r + dr)];
        if (!nb || nb.terrain === 'water') continue;
        if (nb.controller !== h.controller) continue;
        const key = `${h.controller}:${nb.id}`;
        const prev = seen.get(key) ?? 0;
        if (nextLvl > prev) {
          seen.set(key, nextLvl);
          nb.supplyLevel = Math.max(nb.supplyLevel, nextLvl);
          queue.push({ h: nb, level: nextLvl });
        }
      }
    }
  }

  for (const u of state.units) {
    const w = WEAPONS[u.weaponId];
    const h = getUnitHex(state, u);
    if (!w || !h) continue;
    if (w.naval || w.airborne) {
      u.supply = Math.min(100, Math.max(70, h.integrity));
    } else if (FACTIONS[u.factionId].isNonState) {
      // Insurgents have resilient light footprint
      u.supply = Math.max(58, Math.min(100, Math.round((h.supplyLevel + 42) * 0.72)));
    } else {
      u.supply = Math.max(20, Math.min(100, h.supplyLevel));
    }
  }
}

export function getReachableHexes(state: GameState, unit: Unit): Set<string> {
  const result = new Set<string>();
  const weapon = WEAPONS[unit.weaponId];
  if (!weapon || unit.moveLeft <= 0 || unit.fuel < 5) return result;

  const costMap = new Map<string, number>();
  const startKey = hexId(unit.theaterId, unit.q, unit.r);
  costMap.set(startKey, 0);
  const queue: Array<{ q: number; r: number; spent: number }> = [{ q: unit.q, r: unit.r, spent: 0 }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const [dq, dr] of HEX_DIRS) {
      const nq = cur.q + dq;
      const nr = cur.r + dr;
      const nId = hexId(unit.theaterId, nq, nr);
      const nb = state.hexes[nId];
      if (!nb) continue;

      if (weapon.naval && nb.terrain !== 'water') continue;
      if (!weapon.naval && !weapon.airborne && nb.terrain === 'water') continue;

      const occupant = getUnitAt(state, unit.theaterId, nq, nr);
      if (occupant && occupant.factionId !== unit.factionId) continue;

      let stepCost = weapon.airborne || weapon.naval ? 1 : TERRAIN_MOVE_COST[nb.terrain];
      // Zone of Control check: moving adjacent to enemy slows down ground units
      if (!weapon.airborne && !weapon.naval) {
        const adjEnemy = HEX_DIRS.some(([edq, edr]) => {
          const e = getUnitAt(state, unit.theaterId, nq + edq, nr + edr);
          return e && areAtWar(state, unit.factionId, e.factionId);
        });
        if (adjEnemy) stepCost += 0.6;
      }

      const total = cur.spent + stepCost;
      if (total > unit.moveLeft + 0.01) continue;
      const prev = costMap.get(nId);
      if (prev !== undefined && prev <= total) continue;

      costMap.set(nId, total);
      if (!occupant) {
        result.add(nId);
      }
      queue.push({ q: nq, r: nr, spent: total });
    }
  }

  return result;
}

export function getAttackableTargets(state: GameState, unit: Unit): Set<string> {
  const targets = new Set<string>();
  const weapon = WEAPONS[unit.weaponId];
  if (!weapon || unit.hasAttacked || unit.ammo < 6) return targets;

  // Check all enemy units within weapon range in the same theater
  for (const other of state.units) {
    if (other.theaterId !== unit.theaterId || other.strength <= 0) continue;
    if (!areAtWar(state, unit.factionId, other.factionId)) continue;
    const dist = hexDistance(unit.q, unit.r, other.q, other.r);
    if (dist >= 1 && dist <= weapon.range) {
      targets.add(hexId(other.theaterId, other.q, other.r));
    }
  }

  // Stand-off deep strike weapons can also hit enemy critical infrastructure (refinery, nuclear, airbase, supply_hub)
  if (weapon.indirect && weapon.range >= 3) {
    for (const k in state.hexes) {
      const h = state.hexes[k];
      if (h.theaterId !== unit.theaterId) continue;
      if (!h.controller || !areAtWar(state, unit.factionId, h.controller)) continue;
      if (
        h.facility === 'refinery' ||
        h.facility === 'nuclear' ||
        h.facility === 'airbase' ||
        h.facility === 'supply_hub' ||
        h.facility === 'port'
      ) {
        const dist = hexDistance(unit.q, unit.r, h.q, h.r);
        if (dist >= 1 && dist <= weapon.range) {
          targets.add(h.id);
        }
      }
    }
  }

  return targets;
}

function getNearbyAirDefensePenalty(state: GameState, targetTheater: TheaterId, q: number, r: number, targetFaction: FactionId, attackerWeapon: WeaponSpec): number {
  if (!attackerWeapon.airborne && attackerWeapon.category !== 'missile' && attackerWeapon.category !== 'drone') return 0;
  let penalty = 0;
  for (const u of state.units) {
    if (u.theaterId !== targetTheater || u.strength < 20) continue;
    if (u.factionId !== targetFaction && !areAllied(state, u.factionId, targetFaction)) continue;
    const w = WEAPONS[u.weaponId];
    if (!w || (w.category !== 'air_defense' && w.category !== 'ew' && !w.naval)) continue;
    const d = hexDistance(u.q, u.r, q, r);
    if (d <= w.range) {
      penalty += (w.airDefense * (u.strength / 100)) * 0.35;
    }
  }
  return Math.min(48, penalty * (1 - attackerWeapon.ewRating / 160));
}

export function previewCombat(state: GameState, attacker: Unit, targetHexId: string): CombatPreview | null {
  const targetHex = state.hexes[targetHexId];
  const aw = WEAPONS[attacker.weaponId];
  if (!targetHex || !aw) return null;

  const defender = getUnitAt(state, targetHex.theaterId, targetHex.q, targetHex.r);
  const notes: string[] = [];

  if (!defender) {
    // Infrastructure deep strike
    const dmg = Math.round((aw.softAttack * 0.55) * (attacker.strength / 100));
    return {
      attackerId: attacker.id,
      defenderId: null,
      targetHexId,
      isIndirect: true,
      isInfraStrike: true,
      attackerDamageMin: 0,
      attackerDamageMax: Math.round(getNearbyAirDefensePenalty(state, targetHex.theaterId, targetHex.q, targetHex.r, targetHex.controller ?? 'rus', aw) * 0.2),
      defenderDamageMin: Math.max(8, dmg - 6),
      defenderDamageMax: Math.min(45, dmg + 8),
      expectedTerrainBonus: 0,
      supplyMod: Math.round(attacker.supply),
      oddsRatio: 9.9,
      verdict: 'Stand-off',
      notes: [`Targets ${targetHex.label ?? targetHex.facility} integrity (-${dmg}%)`],
    };
  }

  const dw = WEAPONS[defender.weaponId];
  if (!dw) return null;

  const rawAtk = dw.armored ? aw.hardAttack : aw.softAttack;
  const airAtk = dw.airborne ? Math.max(rawAtk, aw.airAttack) : rawAtk;
  const atkStrengthFactor = (0.4 + 0.6 * (attacker.strength / 100)) * (0.65 + 0.35 * (attacker.morale / 100));
  const atkSupplyMod = 0.55 + 0.45 * (attacker.supply / 100);
  const defSupplyMod = 0.55 + 0.45 * (defender.supply / 100);

  const terrainDef = TERRAIN_DEFENSE_BONUS[targetHex.terrain] ?? 0;
  const fortDef = (targetHex.fortification + defender.entrenchment) * 0.08;
  const totalDefMult = 1 + (aw.indirect ? (terrainDef + fortDef) * 0.45 : terrainDef + fortDef);

  const adPenalty = getNearbyAirDefensePenalty(state, targetHex.theaterId, targetHex.q, targetHex.r, defender.factionId, aw);
  if (adPenalty > 6) notes.push(`AD/EW intercept reduces strike (-${Math.round(adPenalty)}%)`);
  if (terrainDef > 0.15) notes.push(`${targetHex.terrain} cover (+${Math.round(terrainDef * 100)}% def)`);
  if (targetHex.fortification + defender.entrenchment > 0) {
    notes.push(`Fortified (+${Math.round(fortDef * 100)}% def)`);
  }
  if (defender.supply < 50) notes.push('Defender low supply');
  if (attacker.supply < 50) notes.push('Attacker low supply');

  const atkPower = airAtk * atkStrengthFactor * atkSupplyMod * (1 - adPenalty / 100);
  const defPower =
    (dw.defense * (0.4 + 0.6 * (defender.strength / 100)) * defSupplyMod * totalDefMult) + 1;

  const ratio = atkPower / defPower;
  const baseDefDmg = Math.max(4, Math.min(62, Math.round(ratio * 24)));
  const baseAtkDmg = aw.indirect
    ? Math.round(adPenalty * 0.22)
    : Math.max(2, Math.min(48, Math.round((1 / Math.max(0.25, ratio)) * 18)));

  let verdict: CombatPreview['verdict'] = 'Contested';
  if (aw.indirect && baseAtkDmg <= 6) verdict = 'Stand-off';
  else if (ratio >= 1.8) verdict = 'Decisive';
  else if (ratio >= 1.25) verdict = 'Favorable';
  else if (ratio >= 0.85) verdict = 'Contested';
  else if (ratio >= 0.55) verdict = 'Risky';
  else verdict = 'Suicidal';

  return {
    attackerId: attacker.id,
    defenderId: defender.id,
    targetHexId,
    isIndirect: aw.indirect,
    isInfraStrike: false,
    attackerDamageMin: Math.max(0, baseAtkDmg - 4),
    attackerDamageMax: baseAtkDmg + 4,
    defenderDamageMin: Math.max(2, baseDefDmg - 5),
    defenderDamageMax: Math.min(78, baseDefDmg + 6),
    expectedTerrainBonus: Math.round((terrainDef + fortDef) * 100),
    supplyMod: Math.round(atkSupplyMod * 100),
    oddsRatio: Number(ratio.toFixed(2)),
    verdict,
    notes,
  };
}

export function moveUnit(
  state: GameState,
  unitId: string,
  targetHexId: string
): { state: GameState; ok: boolean; captured: boolean; fx?: VisualEffect } {
  const unit = state.units.find((u) => u.id === unitId);
  const target = state.hexes[targetHexId];
  if (!unit || !target) return { state, ok: false, captured: false };
  const reachable = getReachableHexes(state, unit);
  if (!reachable.has(targetHexId)) return { state, ok: false, captured: false };

  const weapon = WEAPONS[unit.weaponId];
  const fromHex = getUnitHex(state, unit);
  const dist = hexDistance(unit.q, unit.r, target.q, target.r);
  const cost = weapon.airborne || weapon.naval ? dist : Math.min(unit.moveLeft, dist * (TERRAIN_MOVE_COST[target.terrain] ?? 1));

  unit.q = target.q;
  unit.r = target.r;
  unit.moveLeft = Math.max(0, Number((unit.moveLeft - cost).toFixed(1)));
  unit.fuel = Math.max(0, unit.fuel - Math.round(weapon.fuelUse * 0.45 * dist));
  unit.entrenchment = 0;

  let captured = false;
  if (!weapon.airborne && !weapon.naval && target.terrain !== 'water') {
    const prevCtrl = target.controller;
    if (prevCtrl !== unit.factionId && (!prevCtrl || areAtWar(state, unit.factionId, prevCtrl))) {
      target.controller = unit.factionId;
      captured = true;
      state.factions[unit.factionId].hexesCaptured += 1;
      if (prevCtrl && state.factions[prevCtrl]) {
        state.factions[prevCtrl].hexesLost += 1;
      }
      state.factions[unit.factionId].score += Math.max(2, target.vp * 5);
      // Capture bonus log for strategic landmarks
      if (target.label) {
        state.logs.unshift({
          id: nextLogId(),
          turn: state.turn,
          dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
          category: 'combat',
          theaterId: target.theaterId,
          factionId: unit.factionId,
          title: `${FACTIONS[unit.factionId].shortName} captures ${target.label}`,
          detail: `${unit.name} secured ${target.label}${prevCtrl ? ` from ${FACTIONS[prevCtrl].name}` : ''}.`,
        });
      }
    }
  }

  recomputeSupply(state);
  const fx: VisualEffect | undefined = captured && fromHex
    ? {
        id: nextFxId(),
        kind: 'capture',
        theaterId: target.theaterId,
        fromLon: fromHex.lon,
        fromLat: fromHex.lat,
        toLon: target.lon,
        toLat: target.lat,
        color: FACTIONS[unit.factionId].color,
        startedAt: performance.now(),
        durationMs: 700,
        label: target.label ? `SECURED` : undefined,
      }
    : undefined;

  return { state: { ...state }, ok: true, captured, fx };
}

export function executeAttack(
  state: GameState,
  attackerId: string,
  targetHexId: string
): { state: GameState; ok: boolean; fx: VisualEffect[]; summary?: string } {
  const attacker = state.units.find((u) => u.id === attackerId);
  const targetHex = state.hexes[targetHexId];
  if (!attacker || !targetHex) return { state, ok: false, fx: [] };
  const aw = WEAPONS[attacker.weaponId];
  const fromHex = getUnitHex(state, attacker);
  if (!aw || !fromHex) return { state, ok: false, fx: [] };

  const attackables = getAttackableTargets(state, attacker);
  if (!attackables.has(targetHexId)) return { state, ok: false, fx: [] };

  const preview = previewCombat(state, attacker, targetHexId);
  if (!preview) return { state, ok: false, fx: [] };

  const defender = getUnitAt(state, targetHex.theaterId, targetHex.q, targetHex.r);
  const now = performance.now();
  const fx: VisualEffect[] = [];

  const fxKind: VisualEffect['kind'] =
    aw.category === 'missile'
      ? 'missile'
      : aw.category === 'drone'
        ? 'drone'
        : aw.category === 'air'
          ? 'airstrike'
          : 'tracer';

  fx.push({
    id: nextFxId(),
    kind: fxKind,
    theaterId: targetHex.theaterId,
    fromLon: fromHex.lon,
    fromLat: fromHex.lat,
    toLon: targetHex.lon,
    toLat: targetHex.lat,
    color: aw.indirect ? '#EBA346' : '#DC7068',
    startedAt: now,
    durationMs: aw.indirect ? 850 : 480,
  });

  // Resource expenditure
  attacker.hasAttacked = true;
  attacker.ammo = Math.max(0, attacker.ammo - aw.munitionsUse);
  const af = state.factions[attacker.factionId];
  af.munitions = Math.max(0, af.munitions - Math.round(aw.munitionsUse * 0.6));

  if (!defender) {
    // Deep infrastructure strike
    const dmg = Math.round(preview.defenderDamageMin + Math.random() * (preview.defenderDamageMax - preview.defenderDamageMin));
    targetHex.integrity = Math.max(10, targetHex.integrity - dmg);
    const selfDmg = Math.round(preview.attackerDamageMax * 0.4 * Math.random());
    attacker.strength = Math.max(10, attacker.strength - selfDmg);

    // Oil shock if refinery struck
    if (targetHex.facility === 'refinery') {
      state.oilPrice = Math.min(180, state.oilPrice + 3);
      if (targetHex.controller) {
        state.factions[targetHex.controller].fuel = Math.max(0, state.factions[targetHex.controller].fuel - 25);
        state.factions[targetHex.controller].incomePerTurn = Math.max(5, state.factions[targetHex.controller].incomePerTurn - 4);
      }
    }

    fx.push({
      id: nextFxId(),
      kind: 'explosion',
      theaterId: targetHex.theaterId,
      fromLon: targetHex.lon,
      fromLat: targetHex.lat,
      toLon: targetHex.lon,
      toLat: targetHex.lat,
      color: '#D98A2B',
      startedAt: now + 220,
      durationMs: 700,
      label: `-${dmg}% INFRA`,
    });

    const title = `${FACTIONS[attacker.factionId].shortName} struck ${targetHex.label ?? targetHex.facility}`;
    state.logs.unshift({
      id: nextLogId(),
      turn: state.turn,
      dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
      category: 'strike',
      theaterId: targetHex.theaterId,
      factionId: attacker.factionId,
      title,
      detail: `${attacker.name} (${aw.shortName}) degraded ${targetHex.facility} by ${dmg}% (integrity now ${targetHex.integrity}%).`,
    });
    recomputeSupply(state);
    return { state: { ...state }, ok: true, fx, summary: title };
  }

  // Unit vs unit resolution
  const defDmg = Math.round(preview.defenderDamageMin + Math.random() * (preview.defenderDamageMax - preview.defenderDamageMin));
  const atkDmg = Math.round(preview.attackerDamageMin + Math.random() * (preview.attackerDamageMax - preview.attackerDamageMin));

  defender.strength = Math.max(0, defender.strength - defDmg);
  defender.morale = Math.max(15, defender.morale - Math.round(defDmg * 0.45));
  attacker.strength = Math.max(0, attacker.strength - atkDmg);
  attacker.experience = Math.min(100, attacker.experience + 3);

  const df = state.factions[defender.factionId];
  af.casualtiesInflicted += defDmg * 10;
  af.casualtiesTaken += atkDmg * 10;
  df.casualtiesTaken += defDmg * 10;
  df.casualtiesInflicted += atkDmg * 10;

  let destroyed = false;
  if (defender.strength <= 0) {
    destroyed = true;
    state.units = state.units.filter((u) => u.id !== defender.id);
    af.score += 18;
    // Direct melee advances into empty hex
    if (!aw.indirect && !aw.airborne && targetHex.terrain !== 'water') {
      attacker.q = targetHex.q;
      attacker.r = targetHex.r;
      targetHex.controller = attacker.factionId;
      af.hexesCaptured += 1;
      df.hexesLost += 1;
    }
  }
  if (attacker.strength <= 0) {
    state.units = state.units.filter((u) => u.id !== attacker.id);
  }

  fx.push({
    id: nextFxId(),
    kind: 'explosion',
    theaterId: targetHex.theaterId,
    fromLon: targetHex.lon,
    fromLat: targetHex.lat,
    toLon: targetHex.lon,
    toLat: targetHex.lat,
    color: '#DC7068',
    startedAt: now + 180,
    durationMs: 750,
    label: destroyed ? 'DESTROYED' : `-${defDmg}%`,
  });

  const title = destroyed
    ? `${FACTIONS[attacker.factionId].shortName} destroyed ${defender.name}`
    : `${attacker.name} engaged ${defender.name} (-${defDmg}% / -${atkDmg}%)`;

  state.logs.unshift({
    id: nextLogId(),
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: aw.indirect ? 'strike' : 'combat',
    theaterId: targetHex.theaterId,
    factionId: attacker.factionId,
    title,
    detail: `${aw.shortName} vs ${WEAPONS[defender.weaponId]?.shortName ?? defender.weaponId} at ${targetHex.label ?? `${targetHex.q},${targetHex.r}`}.`,
  });

  recomputeSupply(state);
  return { state: { ...state }, ok: true, fx, summary: title };
}

export function fortifyUnitHex(state: GameState, unitId: string): { state: GameState; ok: boolean } {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || unit.hasAttacked) return { state, ok: false };
  const h = getUnitHex(state, unit);
  if (!h || h.terrain === 'water') return { state, ok: false };
  if (unit.entrenchment >= 3) return { state, ok: false };
  unit.entrenchment = Math.min(3, unit.entrenchment + 1);
  unit.moveLeft = 0;
  unit.hasAttacked = true;
  if (h.fortification < 3 && state.factions[unit.factionId].treasury >= 12) {
    h.fortification += 1;
    state.factions[unit.factionId].treasury -= 12;
  }
  return { state: { ...state }, ok: true };
}

export function resupplyReinforceUnit(state: GameState, unitId: string): { state: GameState; ok: boolean } {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit) return { state, ok: false };
  const f = state.factions[unit.factionId];
  const w = WEAPONS[unit.weaponId];
  const cost = Math.round((w?.cost ?? 60) * 0.25);
  if (f.treasury < cost || f.munitions < 10) return { state, ok: false };
  f.treasury -= cost;
  f.munitions -= 10;
  unit.strength = Math.min(100, unit.strength + 22);
  unit.morale = Math.min(100, unit.morale + 14);
  unit.ammo = 100;
  unit.fuel = 100;
  return { state: { ...state }, ok: true };
}

export function getAvailableWeaponsForFaction(state: GameState, factionId: FactionId): WeaponSpec[] {
  const fDef = FACTIONS[factionId];
  const fState = state.factions[factionId];
  const sig = new Set(fDef.signatureWeapons);

  return WEAPON_LIST.filter((w) => {
    if (w.introYear > state.currentYear) return false;
    if (sig.has(w.id)) return true;
    // Allow cross-faction compatible standard hardware
    if (fDef.isNonState) {
      return w.category === 'infantry' || w.category === 'drone' || w.id === 'technical' || w.id === 'atgm_team' || w.id === 'manpads_team' || w.id === 'fajr5';
    }
    if (fState.sanctionedBy.length >= 2 && (w.origin === 'USA' || w.origin === 'UK' || w.origin === 'France' || w.origin === 'Germany')) {
      return false;
    }
    if (fDef.affiliation === 'blue' && (w.origin === 'USA' || w.origin === 'UK' || w.origin === 'France' || w.origin === 'Germany' || w.origin === 'Israel' || w.origin === 'Universal')) {
      return true;
    }
    if (fDef.affiliation === 'red' && (w.origin === 'Russia' || w.origin === 'China' || w.origin === 'Iran' || w.origin === 'Universal' || w.origin === 'Multi-Origin')) {
      return true;
    }
    return w.origin === 'Universal' || w.origin === 'Multi-Origin' || w.origin === 'Turkey';
  });
}

export function procureWeaponUnit(
  state: GameState,
  factionId: FactionId,
  weaponId: string,
  theaterId: TheaterId
): { state: GameState; ok: boolean; error?: string; unit?: Unit } {
  const f = state.factions[factionId];
  const w = WEAPONS[weaponId];
  if (!f || !w) return { state, ok: false, error: 'Invalid hardware selection.' };
  if (f.treasury < w.cost) return { state, ok: false, error: `Insufficient treasury ($${w.cost}M required).` };
  if (f.manpower < w.manpowerCost) return { state, ok: false, error: `Insufficient manpower (${w.manpowerCost}k required).` };

  // Find a friendly hub/port/airbase or friendly land hex in the chosen theater
  const candidates: HexCell[] = [];
  for (const k in state.hexes) {
    const h = state.hexes[k];
    if (h.theaterId !== theaterId) continue;
    if (w.naval && h.terrain !== 'water') continue;
    if (!w.naval && !w.airborne && h.terrain === 'water') continue;
    if (getUnitAt(state, theaterId, h.q, h.r)) continue;
    if (w.naval || h.controller === factionId || (h.controller && areAllied(state, factionId, h.controller))) {
      candidates.push(h);
    }
  }
  candidates.sort((a, b) => {
    const score = (h: HexCell) =>
      h.facility === 'capital' ? 5 : h.facility === 'supply_hub' || h.facility === 'airbase' || h.facility === 'port' ? 4 : h.facility === 'city' ? 3 : 1;
    return score(b) - score(a);
  });

  const deployHex = candidates[0];
  if (!deployHex) {
    return { state, ok: false, error: 'No open friendly deployment hex in this theater.' };
  }

  f.treasury -= w.cost;
  f.manpower = Math.max(0, Number((f.manpower - w.manpowerCost).toFixed(1)));
  f.equipmentStockpile[w.id] = (f.equipmentStockpile[w.id] ?? 0) + 1;

  const newUnit: Unit = {
    id: `${factionId}_proc_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    name: `${FACTIONS[factionId].shortName} ${w.shortName} ${w.echelonLabel}`,
    factionId,
    weaponId: w.id,
    theaterId,
    q: deployHex.q,
    r: deployHex.r,
    lon: deployHex.lon,
    lat: deployHex.lat,
    heading: 0,
    strength: 100,
    morale: 90,
    supply: 95,
    entrenchment: 0,
    moveLeft: Math.max(1, w.move - 1),
    maxMove: w.move,
    ammo: 100,
    fuel: 100,
    hasAttacked: false,
    experience: 55,
  };
  state.units.push(newUnit);
  state.logs.unshift({
    id: nextLogId(),
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: 'economy',
    theaterId,
    factionId,
    title: `Deployed ${w.name}`,
    detail: `Procured for $${w.cost}M and deployed to ${deployHex.label ?? theaterId.toUpperCase()}.`,
  });
  recomputeSupply(state);
  return { state: { ...state }, ok: true, unit: newUnit };
}

export function performDiplomacyAction(
  state: GameState,
  actorId: FactionId,
  targetId: FactionId,
  action: 'declare_war' | 'ceasefire' | 'alliance' | 'send_aid' | 'fund_proxy' | 'impose_sanctions' | 'lift_sanctions'
): { state: GameState; ok: boolean; message: string } {
  if (actorId === targetId) return { state, ok: false, message: 'Cannot target self.' };
  const key = pairKey(actorId, targetId);
  const rel = { ...getRelation(state, actorId, targetId) };
  const actor = state.factions[actorId];
  const target = state.factions[targetId];
  const actorName = FACTIONS[actorId].name;
  const targetName = FACTIONS[targetId].name;
  let message = '';

  switch (action) {
    case 'declare_war':
      rel.status = 'war';
      rel.score = -100;
      rel.sanctions = true;
      state.globalTension = Math.min(100, state.globalTension + 6);
      actor.stability = Math.max(20, actor.stability - 4);
      if (!target.sanctionedBy.includes(actorId)) target.sanctionedBy.push(actorId);
      message = `${actorName} declared war on ${targetName}.`;
      break;
    case 'ceasefire':
      if (rel.status !== 'war') return { state, ok: false, message: 'Not currently at war.' };
      rel.status = 'ceasefire';
      rel.score = Math.min(0, rel.score + 35);
      actor.warExhaustion = Math.max(0, actor.warExhaustion - 10);
      target.warExhaustion = Math.max(0, target.warExhaustion - 10);
      message = `Ceasefire signed between ${actorName} and ${targetName}.`;
      break;
    case 'alliance':
      if (rel.status === 'war') return { state, ok: false, message: 'End hostilities before forming an alliance.' };
      if (actor.treasury < 60) return { state, ok: false, message: 'Requires $60M diplomatic commitment.' };
      actor.treasury -= 60;
      rel.status = 'allied';
      rel.score = Math.min(100, rel.score + 40);
      message = `${actorName} formalized a defense alliance with ${targetName}.`;
      break;
    case 'send_aid':
      if (actor.treasury < 80) return { state, ok: false, message: 'Requires $80M treasury for military aid package.' };
      actor.treasury -= 80;
      target.treasury += 75;
      target.munitions += 60;
      target.fuel += 40;
      rel.aidActive = true;
      rel.score = Math.min(100, rel.score + 20);
      message = `${actorName} delivered $80M in arms & munitions to ${targetName}.`;
      break;
    case 'fund_proxy':
      if (actor.treasury < 50) return { state, ok: false, message: 'Requires $50M covert funding.' };
      actor.treasury -= 50;
      target.treasury += 45;
      target.munitions += 45;
      target.proxyFundingReceived += 1;
      rel.proxyFunded = true;
      rel.score = Math.min(100, rel.score + 18);
      message = `${actorName} funded ${targetName} operations covertly.`;
      break;
    case 'impose_sanctions':
      if (target.sanctionedBy.includes(actorId)) return { state, ok: false, message: 'Sanctions already active.' };
      target.sanctionedBy.push(actorId);
      rel.sanctions = true;
      rel.embargo = true;
      rel.score = Math.max(-100, rel.score - 22);
      state.oilPrice = Math.min(180, state.oilPrice + (target.oilOutput > 40 ? 6 : 1));
      message = `${actorName} imposed economic & arms sanctions on ${targetName}.`;
      break;
    case 'lift_sanctions':
      target.sanctionedBy = target.sanctionedBy.filter((x) => x !== actorId);
      rel.sanctions = false;
      rel.embargo = false;
      rel.score = Math.min(100, rel.score + 15);
      state.oilPrice = Math.max(42, state.oilPrice - (target.oilOutput > 40 ? 5 : 1));
      message = `${actorName} lifted sanctions on ${targetName}.`;
      break;
  }

  state.relations[key] = rel;
  state.logs.unshift({
    id: nextLogId(),
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: action === 'impose_sanctions' || action === 'lift_sanctions' ? 'sanctions' : 'diplomacy',
    factionId: actorId,
    title: message,
    detail: `Relations score: ${rel.score >= 0 ? '+' : ''}${rel.score} · Status: ${rel.status.toUpperCase()}`,
  });

  return { state: { ...state }, ok: true, message };
}

export function toggleChokepoint(state: GameState, chokepointId: string): { state: GameState; ok: boolean; message: string } {
  const cp = state.chokepoints.find((c) => c.id === chokepointId);
  if (!cp) return { state, ok: false, message: 'Chokepoint not found.' };
  cp.disrupted = !cp.disrupted;
  state.oilPrice = cp.disrupted
    ? Math.min(185, state.oilPrice + cp.oilImpact)
    : Math.max(42, state.oilPrice - cp.oilImpact);
  const msg = `${cp.name} is now ${cp.disrupted ? 'BLOCKADED / DISRUPTED' : 'OPEN TO TRANSIT'} (Oil $${state.oilPrice}/bbl)`;
  state.logs.unshift({
    id: nextLogId(),
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: 'sanctions',
    theaterId: cp.theaterId,
    title: msg,
    detail: `Global energy markets react to maritime transit status.`,
  });
  return { state: { ...state }, ok: true, message: msg };
}

// End Turn + Economic Tick + AI Maneuver Engine
export function advanceTurn(state: GameState): { state: GameState; fx: VisualEffect[] } {
  const player = state.factions[state.playerFactionId];
  const prevTreasury = player.treasury;
  const prevHexes = player.hexesCaptured;
  const prevLost = player.hexesLost;
  const prevEnemyCas = player.casualtiesInflicted;
  const prevOwnCas = player.casualtiesTaken;
  const turnStartLogCount = state.logs.length;
  const allFx: VisualEffect[] = [];

  // Advance calendar
  if (state.cadence === 'biweekly') {
    if (state.currentDay === 1) {
      state.currentDay = 15;
    } else {
      state.currentDay = 1;
      state.currentMonth += 1;
    }
  } else {
    state.currentMonth += 1;
    state.currentDay = 1;
  }
  if (state.currentMonth > 12) {
    state.currentMonth = 1;
    state.currentYear += 1;
  }
  state.turn += 1;

  // Dynamic oil price from disrupted chokepoints
  let disruptedBoost = 0;
  for (const cp of state.chokepoints) {
    if (cp.disrupted) disruptedBoost += cp.oilImpact * 0.12;
  }
  state.oilPrice = Math.max(42, Math.min(185, Math.round(state.oilPrice + (Math.random() - 0.45) * 4 + disruptedBoost)));

  // Economy & Resource tick for all 30 factions
  for (const fDef of FACTION_LIST) {
    const f = state.factions[fDef.id];
    const sanctionPenalty = Math.min(0.65, f.sanctionedBy.length * 0.11);
    const oilBonus = f.oilOutput * (state.oilPrice / 85) * 0.65;
    const mobMult = f.mobilizationLevel === 3 ? 1.35 : f.mobilizationLevel === 2 ? 1.15 : 1.0;
    const grossIncome = (fDef.baseIncome + oilBonus) * (1 - sanctionPenalty);
    f.incomePerTurn = Math.max(6, Math.round(grossIncome));
    f.treasury = Math.round(f.treasury + f.incomePerTurn);
    f.munitions = Math.min(1500, Math.round(f.munitions + (fDef.isNonState ? 18 : 34 * mobMult) * (1 - sanctionPenalty * 0.5)));
    f.fuel = Math.min(1500, Math.round(f.fuel + Math.max(12, f.oilOutput * 0.9 + 20) * (1 - sanctionPenalty * 0.3)));
    f.manpower = Math.min(3500, Number((f.manpower + (fDef.isNonState ? 1.2 : 3.5 * mobMult)).toFixed(1)));
  }

  // Refresh units & passive entrenchment/resupply
  for (const u of state.units) {
    const w = WEAPONS[u.weaponId];
    if (!w) continue;
    u.moveLeft = w.move;
    u.hasAttacked = false;
    u.ammo = Math.min(100, u.ammo + (u.supply >= 55 ? 24 : 8));
    u.fuel = Math.min(100, u.fuel + (u.supply >= 55 ? 22 : 7));
    if (u.supply >= 65 && u.strength < 100) {
      u.strength = Math.min(100, u.strength + 3);
      u.morale = Math.min(100, u.morale + 4);
    } else if (u.supply < 40) {
      u.strength = Math.max(10, u.strength - 3);
      u.morale = Math.max(20, u.morale - 6);
    }
  }

  // Repair undamaged hubs slightly
  for (const k in state.hexes) {
    const h = state.hexes[k];
    if (h.facility && h.integrity < 100) {
      h.integrity = Math.min(100, h.integrity + 3);
    }
  }

  // Strategic AI turns (skip player faction)
  const aiSnapshot = [...state.units].filter((u) => u.factionId !== state.playerFactionId);
  let strikesConducted = 0;

  // Limit per-turn AI action volume for crisp readability & performance
  for (const u of aiSnapshot) {
    if (!state.units.some((x) => x.id === u.id)) continue; // destroyed earlier this turn
    const w = WEAPONS[u.weaponId];
    if (!w) continue;

    // 1. Check for favorable attack/strike opportunity
    const attackables = getAttackableTargets(state, u);
    if (attackables.size > 0) {
      let bestTargetId: string | null = null;
      let bestScore = -999;
      for (const tid of attackables) {
        const prev = previewCombat(state, u, tid);
        if (!prev) continue;
        const score = prev.isInfraStrike
          ? 28
          : (prev.defenderDamageMax - prev.attackerDamageMax * 1.1) + (prev.verdict === 'Decisive' ? 20 : prev.verdict === 'Stand-off' ? 18 : 0);
        if (score > bestScore && (prev.isIndirect || prev.oddsRatio >= 0.72)) {
          bestScore = score;
          bestTargetId = tid;
        }
      }
      if (bestTargetId) {
        const res = executeAttack(state, u.id, bestTargetId);
        if (res.ok) {
          allFx.push(...res.fx);
          if (w.indirect) strikesConducted += 1;
          continue;
        }
      }
    }

    // 2. Otherwise move toward nearest enemy or contested city in the same theater
    if (!u.hasAttacked && u.moveLeft > 0) {
      const enemies = state.units.filter(
        (e) => e.theaterId === u.theaterId && areAtWar(state, u.factionId, e.factionId)
      );
      if (enemies.length > 0) {
        let closestEnemy = enemies[0];
        let minDist = hexDistance(u.q, u.r, closestEnemy.q, closestEnemy.r);
        for (const e of enemies) {
          const d = hexDistance(u.q, u.r, e.q, e.r);
          if (d < minDist) {
            minDist = d;
            closestEnemy = e;
          }
        }
        // Keep indirect artillery/AD slightly back from contact
        const desiredDist = w.indirect && w.range >= 3 ? Math.max(2, w.range - 1) : 1;
        if (minDist > desiredDist) {
          const reachable = getReachableHexes(state, u);
          let bestMoveId: string | null = null;
          let bestDist = minDist;
          for (const hid of reachable) {
            const h = state.hexes[hid];
            if (!h) continue;
            const d = hexDistance(h.q, h.r, closestEnemy.q, closestEnemy.r);
            if (d < bestDist && d >= desiredDist - 1) {
              bestDist = d;
              bestMoveId = hid;
            }
          }
          if (bestMoveId) {
            const mRes = moveUnit(state, u.id, bestMoveId);
            if (mRes.fx) allFx.push(mRes.fx);
          }
        }
      }
    }
  }

  // AI procurement check (occasionally buys a unit for major powers with high treasury)
  for (const fDef of FACTION_LIST) {
    if (fDef.id === state.playerFactionId) continue;
    const f = state.factions[fDef.id];
    const inWar = state.activeConflicts.some((c) => c.belligerentsA.includes(fDef.id) || c.belligerentsB.includes(fDef.id));
    if (!inWar) continue;
    if (f.treasury > 260 && Math.random() < 0.25) {
      const theater = fDef.homeTheaters[0];
      const wId = fDef.signatureWeapons[Math.floor(Math.random() * fDef.signatureWeapons.length)];
      if (theater && wId && WEAPONS[wId] && WEAPONS[wId].introYear <= state.currentYear && f.treasury >= WEAPONS[wId].cost) {
        procureWeaponUnit(state, fDef.id, wId, theater);
      }
    }
  }

  recomputeSupply(state);

  // Victory / Defeat evaluation
  const playerUnits = state.units.filter((u) => u.factionId === state.playerFactionId);
  if (playerUnits.length === 0) {
    state.victoryState = {
      ended: true,
      outcome: 'defeat',
      title: 'Operational Collapse',
      reason: `All deployed ${FACTIONS[state.playerFactionId].name} formations have been destroyed or disbanded.`,
    };
  } else if (player.score >= 160 || player.hexesCaptured >= 22) {
    state.victoryState = {
      ended: true,
      outcome: 'victory',
      title: 'Strategic Dominance Achieved',
      reason: `${FACTIONS[state.playerFactionId].name} secured decisive theater objectives and geopolitical leverage.`,
    };
  }

  const newLogs = state.logs.slice(0, Math.min(8, Math.max(0, state.logs.length - turnStartLogCount)));
  state.lastTurnSummary = {
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    hexesCaptured: player.hexesCaptured - prevHexes,
    hexesLost: player.hexesLost - prevLost,
    enemyCasualties: player.casualtiesInflicted - prevEnemyCas,
    ownCasualties: player.casualtiesTaken - prevOwnCas,
    strikesConducted,
    treasuryDelta: player.treasury - prevTreasury,
    oilPrice: state.oilPrice,
    keyEvents: newLogs,
  };

  // Keep log buffer lean
  if (state.logs.length > 120) {
    state.logs = state.logs.slice(0, 120);
  }

  return { state: { ...state }, fx: allFx };
}

// ===== LOCAL STORAGE MULTI-SLOT SAVE / LOAD =====
export function listSaveSlots(): SaveSlotMeta[] {
  try {
    const raw = localStorage.getItem(SAVE_INDEX_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as SaveSlotMeta[];
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveGameToSlot(state: GameState, slotId: string, customName?: string): SaveSlotMeta | null {
  try {
    const meta: SaveSlotMeta = {
      slotId,
      name: customName ?? `${FACTIONS[state.playerFactionId].shortName} · ${state.currentYear} T${state.turn}`,
      playerFactionId: state.playerFactionId,
      year: state.currentYear,
      dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
      turn: state.turn,
      updatedAt: Date.now(),
    };
    // Lean save: hexes are regenerated from the scenario on load; only dynamic fields are stored.
    const hexDelta: Record<string, [string | null, number, number]> = {};
    for (const k in state.hexes) {
      const h = state.hexes[k];
      hexDelta[k] = [h.controller, h.fortification, h.integrity];
    }
    const serialized = JSON.stringify({
      ...state,
      hexes: {},
      hexDelta,
      logs: state.logs.slice(0, 80),
      saveSlotName: meta.name,
    });
    localStorage.setItem(SAVE_PREFIX + slotId, serialized);
    const existing = listSaveSlots().filter((s) => s.slotId !== slotId);
    existing.unshift(meta);
    const kept = existing.slice(0, 8);
    for (const dropped of existing.slice(8)) localStorage.removeItem(SAVE_PREFIX + dropped.slotId);
    localStorage.setItem(SAVE_INDEX_KEY, JSON.stringify(kept));
    return meta;
  } catch {
    return null;
  }
}

export function loadGameFromSlot(slotId: string): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_PREFIX + slotId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState & { hexDelta?: Record<string, [string | null, number, number]> };
    if (parsed.hexDelta) {
      const base = createInitialGameState(parsed.startYear, parsed.playerFactionId, parsed.cadence, parsed.difficulty);
      parsed.hexes = base.hexes;
      for (const k in parsed.hexDelta) {
        const h = parsed.hexes[k];
        if (!h) continue;
        const [c, f, i] = parsed.hexDelta[k];
        h.controller = c as FactionId | null;
        h.fortification = f;
        h.integrity = i;
      }
      delete parsed.hexDelta;
    }
    recomputeSupply(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slotId: string): void {
  try {
    localStorage.removeItem(SAVE_PREFIX + slotId);
    const existing = listSaveSlots().filter((s) => s.slotId !== slotId);
    localStorage.setItem(SAVE_INDEX_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}
