import {
  FactorMod,
  GameState,
  OperationId,
  RollCheckResult,
  RollOutcomeTier,
  TacticalCombatAnalysis,
  TacticalOperationSpec,
  TerrainType,
  TheaterId,
  Unit,
  VisualEffect,
} from './types';
import { FACTIONS } from './factions';
import { WEAPONS } from './weapons';
import { THEATERS } from './theaters';
import { formatDateLabel } from './scenarios';
import { areAtWar } from './engine';

export const TACTICAL_OPERATIONS: TacticalOperationSpec[] = [
  {
    id: 'isr_recon',
    name: 'Drone Recon Sweep',
    shortDesc: 'Reveals hidden cells & gives +16% strike accuracy against spotted targets.',
    costCash: 18,
    costAmmo: 8,
    factionScope: 'both',
    baseChance: 64,
    riskNote: 'Fail risks losing drone feed for this turn.',
  },
  {
    id: 'ew_jamming',
    name: 'EW Jamming Pulse',
    shortDesc: 'Disables enemy radar, APS/Iron Dome intercepts, and drone guidance for 2 turns.',
    costCash: 28,
    costAmmo: 12,
    factionScope: 'both',
    baseChance: 52,
    riskNote: 'High resistance from modern EW armies.',
  },
  {
    id: 'sabotage_raid',
    name: 'Infiltration Sabotage',
    shortDesc: 'Behind-lines raid destroying enemy ammo, supply, and cohesion.',
    costCash: 24,
    costAmmo: 15,
    factionScope: 'both',
    baseChance: 50,
    riskNote: 'Backfire damages your own attacking cohesion.',
  },
  {
    id: 'bunker_buster',
    name: 'Deep Bunker Strike',
    shortDesc: 'Heavy precision ordnance to collapse fortifications & shock dug-in defenders.',
    costCash: 45,
    costAmmo: 28,
    factionScope: 'state',
    baseChance: 58,
    riskNote: 'Urban misses boost enemy resistance morale.',
  },
  {
    id: 'tunnel_ambush',
    name: 'Tunnel & IED Network',
    shortDesc: 'Lays hidden charges & ambush shafts against enemy armor in this theater.',
    costCash: 14,
    costAmmo: 16,
    factionScope: 'group',
    baseChance: 62,
    riskNote: 'Backfire prematurely exposes concealed cells.',
  },
  {
    id: 'decoy_spoof',
    name: 'Decoy & Deception Op',
    shortDesc: 'Re-conceals your infantry/cells & strips enemy ammo/interceptors.',
    costCash: 16,
    costAmmo: 10,
    factionScope: 'both',
    baseChance: 60,
    riskNote: 'Minimal risk, ideal before a push or retreat.',
  },
  {
    id: 'psyops_mobilize',
    name: 'Info War & Reserve Call',
    shortDesc: 'Recruits fresh reserves, raises morale, and shakes enemy cohesion.',
    costCash: 22,
    costAmmo: 0,
    factionScope: 'both',
    baseChance: 56,
    riskNote: 'Backfire triggers domestic fatigue.',
  },
];

function unitLonLat(state: GameState, unit: Unit): [number, number] {
  if (unit.lon !== undefined && unit.lat !== undefined) return [unit.lon, unit.lat];
  const h = state.hexes[`${unit.theaterId}:${unit.q},${unit.r}`];
  if (h) return [h.lon, h.lat];
  const th = THEATERS[unit.theaterId];
  return [th.centerLon, th.centerLat];
}

function normDist(theaterId: TheaterId, lon1: number, lat1: number, lon2: number, lat2: number): number {
  const th = THEATERS[theaterId];
  const cosLat = Math.max(0.35, Math.cos((th.centerLat * Math.PI) / 180));
  return Math.hypot((lon2 - lon1) * cosLat, lat2 - lat1);
}

function angleDiff(a: number, b: number): number {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

export function getUnitTerrain(state: GameState, unit: Unit): TerrainType {
  const [lon, lat] = unitLonLat(state, unit);
  let best: TerrainType = 'plains';
  let bestD = Infinity;
  for (const k in state.hexes) {
    const h = state.hexes[k];
    if (h.theaterId !== unit.theaterId) continue;
    const d = normDist(unit.theaterId, lon, lat, h.lon, h.lat);
    if (d < bestD) {
      bestD = d;
      best = h.terrain;
    }
  }
  return best;
}

// Compute whether an armed group/SOF starts concealed based on terrain & doctrine
export function isUnitConcealmentTerrain(terrain: TerrainType): boolean {
  return terrain === 'urban' || terrain === 'forest' || terrain === 'mountain' || terrain === 'marsh';
}

export function getAvailableOperations(state: GameState, factionId = state.playerFactionId): TacticalOperationSpec[] {
  const isGroup = FACTIONS[factionId]?.isNonState ?? false;
  return TACTICAL_OPERATIONS.filter((op) => {
    if (op.factionScope === 'both') return true;
    return op.factionScope === 'group' ? isGroup : !isGroup;
  });
}

// Roll the signature 1..100 "Lucky Number" check against target threshold
export function rollLuckyCheck(
  chance: number,
  critThreshold?: number,
  backfireThreshold?: number
): { roll: number; tier: RollOutcomeTier; tierLabel: string } {
  const c = Math.max(6, Math.min(96, Math.round(chance)));
  const crit = critThreshold ?? Math.max(4, Math.min(24, Math.round(c * 0.24)));
  const bf = backfireThreshold ?? Math.min(98, Math.max(82, c + Math.round((100 - c) * 0.62)));
  const roll = 1 + Math.floor(Math.random() * 100);

  if (roll <= crit) return { roll, tier: 'critical_success', tierLabel: 'CRITICAL HIT' };
  if (roll <= c) return { roll, tier: 'success', tierLabel: 'SUCCESS' };
  if (roll <= Math.min(bf - 1, c + 14)) return { roll, tier: 'partial', tierLabel: 'GRAZING / PARTIAL' };
  if (roll >= bf) return { roll, tier: 'backfire', tierLabel: 'BACKFIRE' };
  return { roll, tier: 'failure', tierLabel: 'FAILED' };
}

// Deep realistic tactical combat evaluation (NOT just "bigger attack wins"!)
export function analyzeTacticalCombat(
  state: GameState,
  attacker: Unit,
  defender: Unit
): TacticalCombatAnalysis {
  const aw = WEAPONS[attacker.weaponId];
  const dw = WEAPONS[defender.weaponId];
  const aDef = FACTIONS[attacker.factionId];
  const dDef = FACTIONS[defender.factionId];
  const th = THEATERS[attacker.theaterId];
  const span = th.maxLon - th.minLon;
  const factors: FactorMod[] = [];

  const terrain = getUnitTerrain(state, defender);
  const [alon, alat] = unitLonLat(state, attacker);
  const [dlon, dlat] = unitLonLat(state, defender);
  const attackAngle = Math.atan2(alat - dlat, alon - dlon); // direction FROM defender TOWARD attacker
  const defFacing = defender.heading ?? (dDef.isNonState ? Math.PI : 0);
  const relAngle = angleDiff(attackAngle, defFacing);

  const isRear = !aw.indirect && !aw.airborne && relAngle >= 2.15; // ~123°+
  const isFlank = !aw.indirect && !aw.airborne && !isRear && relAngle >= 1.15; // ~66°+

  // Check Combined Arms: friendly infantry close to armor/IFV attacker
  const supportRadius = span * 0.14;
  const hasFriendlyInfSupport = state.units.some((u) => {
    if (u.id === attacker.id || u.factionId !== attacker.factionId || u.theaterId !== attacker.theaterId || u.strength <= 15) return false;
    const uw = WEAPONS[u.weaponId];
    if (!uw || (uw.category !== 'infantry' && uw.category !== 'sof')) return false;
    const [ulon, ulat] = unitLonLat(state, u);
    return normDist(attacker.theaterId, alon, alat, ulon, ulat) <= supportRadius;
  });

  // Check Crossfire: another friendly unit near defender engaging from another angle
  const isCrossfire = state.units.some((u) => {
    if (u.id === attacker.id || u.factionId !== attacker.factionId || u.theaterId !== attacker.theaterId || u.strength <= 15) return false;
    const [ulon, ulat] = unitLonLat(state, u);
    return normDist(attacker.theaterId, dlon, dlat, ulon, ulat) <= span * 0.16;
  });

  // Check Friendly Air Defense / EW cover shielding defender from missiles/drones/air
  let hasApsOrAd = false;
  let apsInterceptChance = 0;
  const isProjectile = aw.indirect || aw.airborne || aw.category === 'drone' || aw.category === 'missile';
  const defJammed = (defender.jammedTurns ?? 0) > 0;
  if (isProjectile && !defJammed) {
    if (dw.category === 'air_defense' || dw.airDefense >= 55) {
      hasApsOrAd = true;
      apsInterceptChance += 28;
    } else if (dw.armored && !dDef.isNonState && (aw.category === 'drone' || aw.category === 'missile' || aw.id.includes('atgm'))) {
      // Active Protection System (Trophy / Arena / hard-kill APS) on modern MBTs
      hasApsOrAd = true;
      apsInterceptChance += 22;
    }
    // Nearby SAM / Iron Dome battery
    for (const u of state.units) {
      if (u.theaterId !== defender.theaterId || u.factionId !== defender.factionId || u.strength < 25 || (u.jammedTurns ?? 0) > 0) continue;
      const uw = WEAPONS[u.weaponId];
      if (!uw || (uw.category !== 'air_defense' && !uw.naval)) continue;
      const [ulon, ulat] = unitLonLat(state, u);
      if (normDist(defender.theaterId, dlon, dlat, ulon, ulat) <= span * 0.28) {
        hasApsOrAd = true;
        apsInterceptChance += 18;
      }
    }
    apsInterceptChance = Math.min(58, Math.round(apsInterceptChance * (1 - aw.ewRating / 165)));
  }

  // Asymmetric Concealed Ambush
  const isAmbush = Boolean(
    attacker.concealed &&
    !attacker.spotted &&
    (isUnitConcealmentTerrain(terrain) || aDef.isNonState)
  );

  // Armor Overmatch vs Penetration
  const isAntiTank =
    aw.hardAttack >= 62 ||
    aw.category === 'armor' ||
    aw.category === 'air' ||
    aw.category === 'helicopter' ||
    aw.category === 'drone' ||
    aw.id.includes('atgm');
  const armorOvermatch = dw.armored && !isAntiTank && !isAmbush && !isRear;
  const urbanArmorPenalty = aw.category === 'armor' && terrain === 'urban' && !hasFriendlyInfSupport;
  const hasCombinedArms = aw.category === 'armor' && hasFriendlyInfSupport;

  // Start base chance from core stats ratio
  const rawAtk = dw.armored ? aw.hardAttack : aw.softAttack;
  const effAtk = dw.airborne ? Math.max(rawAtk, aw.airAttack) : rawAtk;
  const ratio = (effAtk * (0.45 + 0.55 * (attacker.strength / 100))) / Math.max(18, dw.defense);
  let chance = Math.round(42 + Math.min(26, Math.max(-20, (ratio - 1) * 24)));
  factors.push({ label: 'Base Matchup', value: chance, tone: 'neutral' });

  // Terrain & Urban Cover
  if (terrain === 'urban') {
    if (dw.category === 'infantry' || dw.category === 'sof' || dDef.isNonState) {
      chance -= 16;
      factors.push({ label: 'Urban Rubble Cover', value: -16, tone: 'bad' });
    }
    if (urbanArmorPenalty) {
      chance -= 18;
      factors.push({ label: 'Unescorted Tank in City', value: -18, tone: 'bad' });
    }
  } else if (terrain === 'mountain') {
    chance -= 18;
    factors.push({ label: 'Mountain Defile', value: -18, tone: 'bad' });
  } else if (terrain === 'forest' || terrain === 'marsh') {
    chance -= 11;
    factors.push({ label: 'Dense Cover', value: -11, tone: 'bad' });
  } else if ((terrain === 'plains' || terrain === 'desert' || terrain === 'steppe') && aw.category === 'armor') {
    chance += 12;
    factors.push({ label: 'Open Ground Armor', value: 12, tone: 'good' });
  }

  // Entrenchment (bypassed partially on flank, completely on rear/ambush)
  if (defender.entrenchment > 0 && !aw.indirect && !isRear) {
    const entPen = isFlank ? defender.entrenchment * 4 : defender.entrenchment * 8;
    chance -= entPen;
    factors.push({ label: `Dug-In Lv${defender.entrenchment}`, value: -entPen, tone: 'bad' });
  }

  // Flanking / Rear / Crossfire
  if (isRear) {
    chance += 22;
    factors.push({ label: 'Rear Strike', value: 22, tone: 'good' });
  } else if (isFlank) {
    chance += 14;
    factors.push({ label: 'Flank Attack', value: 14, tone: 'good' });
  }
  if (isCrossfire) {
    chance += 11;
    factors.push({ label: 'Crossfire Support', value: 11, tone: 'good' });
  }

  // Combined Arms
  if (hasCombinedArms) {
    chance += 14;
    factors.push({ label: 'Combined Arms', value: 14, tone: 'good' });
  }

  // Concealed Ambush (Armed Groups / SOF specialty!)
  if (isAmbush) {
    chance += 22;
    factors.push({ label: 'Concealed Ambush', value: 22, tone: 'good' });
  }

  // Recon / ISR lock bonus against spotted target
  if (defender.spotted) {
    chance += 14;
    factors.push({ label: 'ISR Target Lock', value: 14, tone: 'good' });
  } else if (defender.concealed && dDef.isNonState) {
    chance -= 20;
    factors.push({ label: 'Hidden Guerrilla Cell', value: -20, tone: 'bad' });
  }

  // Armor Overmatch vs Top-Attack/ATGM
  if (armorOvermatch) {
    chance -= 26;
    factors.push({ label: 'Heavy Armor Deflects', value: -26, tone: 'bad' });
  } else if (dw.armored && aw.category === 'drone') {
    chance += 12;
    factors.push({ label: 'Top-Attack FPV/Drone', value: 12, tone: 'good' });
  }

  // Suppression & Cohesion (Two-Layer Damage!)
  const aSupp = attacker.suppression ?? 0;
  const dSupp = defender.suppression ?? 0;
  if (aSupp >= 35) {
    const p = aSupp >= 65 ? 20 : 12;
    chance -= p;
    factors.push({ label: 'Attacker Pinned', value: -p, tone: 'bad' });
  }
  if (dSupp >= 35 || defender.morale < 45) {
    const b = dSupp >= 65 || defender.morale < 30 ? 18 : 11;
    chance += b;
    factors.push({ label: 'Target Suppressed', value: b, tone: 'good' });
  }

  // Jammed bonus / penalty
  if (defJammed) {
    chance += 12;
    factors.push({ label: 'Target EW Jammed', value: 12, tone: 'good' });
  }

  // Supply & Ammo
  if (attacker.ammo < 25 || attacker.supply < 42) {
    chance -= 16;
    factors.push({ label: 'Low Ammo / Supply', value: -16, tone: 'bad' });
  }

  // APS / Air Defense warning note
  if (hasApsOrAd && apsInterceptChance > 0) {
    factors.push({ label: `APS/SAM Intercept ${apsInterceptChance}%`, value: -Math.round(apsInterceptChance * 0.4), tone: 'neutral' });
  }

  chance = Math.max(8, Math.min(95, Math.round(chance)));
  const critThreshold = Math.max(5, Math.min(24, Math.round(chance * 0.25)));
  const backfireThreshold = Math.min(98, Math.max(80, chance + Math.round((100 - chance) * 0.58)));

  // Calculate expected damage ranges (physical HP vs morale/suppression!)
  const dmgScale = 0.55 + (chance / 100) * 0.72;
  const atkBaseDmg = (aw.indirect ? 18 : 22) * dmgScale * (isAmbush ? 1.3 : 1) * (armorOvermatch ? 0.5 : 1);
  const defDamageMin = Math.max(4, Math.round(atkBaseDmg * 0.72));
  const defDamageMax = Math.max(10, Math.round(atkBaseDmg * 1.28));

  const retFactor = aw.indirect ? 0 : (1 - Math.min(0.65, dSupp / 120)) * (isAmbush ? 0.42 : isRear ? 0.45 : isFlank ? 0.68 : 1);
  const atkDamageMin = aw.indirect ? 0 : Math.max(1, Math.round((12 + (100 - chance) * 0.16) * retFactor * 0.7));
  const atkDamageMax = aw.indirect ? 0 : Math.max(3, Math.round((12 + (100 - chance) * 0.16) * retFactor * 1.28));

  const suppressionInflicted = Math.min(
    65,
    Math.round((aw.category === 'artillery' || aw.natoSymbol === 'mlrs' ? 38 : aw.category === 'air' ? 34 : isAmbush ? 36 : 22) * (0.7 + chance / 200))
  );
  const moraleDamage = Math.min(35, Math.round(suppressionInflicted * 0.48 + (isRear || isAmbush ? 8 : 0)));

  let verdict: TacticalCombatAnalysis['verdict'] = 'Contested';
  if (isAmbush) verdict = 'Ambush!';
  else if (aw.indirect && chance >= 60) verdict = 'Stand-off';
  else if (chance >= 76) verdict = 'Decisive';
  else if (chance >= 60) verdict = 'Favorable';
  else if (chance >= 44) verdict = 'Contested';
  else if (chance >= 28) verdict = 'Risky';
  else verdict = 'Suicidal';

  const tags: string[] = [];
  if (isAmbush) tags.push('AMBUSH');
  if (isRear) tags.push('REAR STRIKE');
  else if (isFlank) tags.push('FLANK');
  if (isCrossfire) tags.push('CROSSFIRE');
  if (hasCombinedArms) tags.push('COMBINED ARMS');
  if (urbanArmorPenalty) tags.push('UNESCORTED TANK');
  if (armorOvermatch) tags.push('ARMOR OVERMATCH');
  if (defender.spotted) tags.push('ISR LOCK');
  if (defJammed) tags.push('JAMMED');

  return {
    attackerId: attacker.id,
    defenderId: defender.id,
    hitChance: chance,
    critThreshold,
    backfireThreshold,
    apsInterceptChance,
    terrain,
    isAmbush,
    isFlank,
    isRear,
    isCrossfire,
    hasCombinedArms,
    armorOvermatch,
    urbanArmorPenalty,
    defenderDamageMin: defDamageMin,
    defenderDamageMax: defDamageMax,
    attackerDamageMin: atkDamageMin,
    attackerDamageMax: atkDamageMax,
    suppressionInflicted,
    moraleDamage,
    factors,
    verdict,
    tacticTag: tags.slice(0, 2).join(' · ') || 'FRONTAL ASSAULT',
  };
}

// Execute a high-stakes Operations / Intelligence mission with the 1..100 Lucky Number check!
export function executeTacticalOperation(
  state: GameState,
  opId: OperationId,
  theaterId: TheaterId
): { state: GameState; ok: boolean; error?: string; rollCheck?: RollCheckResult; fx: VisualEffect[] } {
  const op = TACTICAL_OPERATIONS.find((x) => x.id === opId);
  if (!op) return { state, ok: false, error: 'Operation not found.', fx: [] };
  const f = state.factions[state.playerFactionId];
  const fDef = FACTIONS[state.playerFactionId];
  if (f.treasury < op.costCash) {
    return { state, ok: false, error: `Need $${op.costCash}M cash for ${op.name}.`, fx: [] };
  }
  if (f.munitions < op.costAmmo) {
    return { state, ok: false, error: `Need ${op.costAmmo} ammo for ${op.name}.`, fx: [] };
  }

  f.treasury -= op.costCash;
  f.munitions -= op.costAmmo;

  const th = THEATERS[theaterId];
  const myUnits = state.units.filter((u) => u.theaterId === theaterId && u.factionId === state.playerFactionId && u.strength > 0);
  const enemyUnits = state.units.filter((u) => u.theaterId === theaterId && areAtWar(state, state.playerFactionId, u.factionId) && u.strength > 0);

  // Calculate dynamic lucky-number odds from theater conditions
  const factors: FactorMod[] = [{ label: 'Base Chance', value: op.baseChance, tone: 'neutral' }];
  let chance = op.baseChance;

  const hasDrones = myUnits.some((u) => WEAPONS[u.weaponId]?.category === 'drone' || WEAPONS[u.weaponId]?.category === 'air');
  const hasEw = myUnits.some((u) => WEAPONS[u.weaponId]?.category === 'ew' || WEAPONS[u.weaponId]?.ewRating >= 65);
  const enemyEwCount = enemyUnits.filter((u) => WEAPONS[u.weaponId]?.category === 'ew' || WEAPONS[u.weaponId]?.category === 'air_defense').length;
  const urbanCount = enemyUnits.filter((u) => getUnitTerrain(state, u) === 'urban').length;

  if (op.id === 'isr_recon' && hasDrones) {
    chance += 18;
    factors.push({ label: 'Active Drones / Air', value: 18, tone: 'good' });
  }
  if (op.id === 'ew_jamming') {
    if (hasEw) {
      chance += 16;
      factors.push({ label: 'EW Assets Present', value: 16, tone: 'good' });
    }
    if (enemyEwCount > 0) {
      const p = Math.min(20, enemyEwCount * 8);
      chance -= p;
      factors.push({ label: 'Enemy Air Def / EW', value: -p, tone: 'bad' });
    }
  }
  if ((op.id === 'tunnel_ambush' || op.id === 'sabotage_raid') && (fDef.isNonState || urbanCount > 0)) {
    chance += 14;
    factors.push({ label: 'Urban / Cover Advantage', value: 14, tone: 'good' });
  }
  if (op.id === 'bunker_buster' && hasDrones) {
    chance += 12;
    factors.push({ label: 'Air Superiority', value: 12, tone: 'good' });
  }
  if (f.stability >= 70) {
    chance += 6;
    factors.push({ label: 'High Stability', value: 6, tone: 'good' });
  }

  chance = Math.max(12, Math.min(94, chance));
  const critT = Math.max(5, Math.min(22, Math.round(chance * 0.24)));
  const bfT = Math.min(97, Math.max(82, chance + Math.round((100 - chance) * 0.6)));
  const { roll, tier, tierLabel } = rollLuckyCheck(chance, critT, bfT);
  const now = performance.now();
  const fx: VisualEffect[] = [];
  let outcomeText = '';

  const okRoll = tier === 'critical_success' || tier === 'success';
  const crit = tier === 'critical_success';

  switch (op.id) {
    case 'isr_recon': {
      if (okRoll) {
        let revealed = 0;
        for (const e of enemyUnits) {
          if (!e.spotted) revealed += 1;
          e.spotted = true;
          e.concealed = false;
          if (crit) e.suppression = Math.min(100, (e.suppression ?? 0) + 16);
          const [elon, elat] = unitLonLat(state, e);
          fx.push({
            id: `fx_isr_${now}_${Math.random()}`,
            kind: 'capture',
            theaterId,
            fromLon: elon,
            fromLat: elat,
            toLon: elon,
            toLat: elat,
            color: '#6FB8F0',
            startedAt: now,
            durationMs: 900,
            label: 'SPOTTED',
          });
        }
        outcomeText = crit
          ? `Full satellite + drone lock! Revealed ${revealed} hidden unit(s) and rattled defenders.`
          : `Recon sweep spotted all enemy positions in ${th.shortName} (+14% strike chance).`;
      } else if (tier === 'partial') {
        if (enemyUnits[0]) {
          enemyUnits[0].spotted = true;
          enemyUnits[0].concealed = false;
        }
        outcomeText = `Partial radar contact — 1 enemy position spotted.`;
      } else {
        outcomeText = tier === 'backfire'
          ? `Drone lost to enemy jamming/SAMs! Recon failed.`
          : `Cloud cover & decoys blocked reconnaissance sweep.`;
      }
      break;
    }

    case 'ew_jamming': {
      if (okRoll) {
        for (const e of enemyUnits) {
          e.jammedTurns = crit ? 3 : 2;
          e.suppression = Math.min(100, (e.suppression ?? 0) + (crit ? 26 : 15));
          const [elon, elat] = unitLonLat(state, e);
          fx.push({
            id: `fx_ew_${now}_${Math.random()}`,
            kind: 'capture',
            theaterId,
            fromLon: elon,
            fromLat: elat,
            toLon: elon,
            toLat: elat,
            color: '#A78BFA',
            startedAt: now,
            durationMs: 850,
            label: 'JAMMED',
          });
        }
        outcomeText = `Enemy radar, APS & Iron Dome offline for ${crit ? 3 : 2} turns!`;
      } else if (tier === 'partial') {
        if (enemyUnits[0]) enemyUnits[0].jammedTurns = 1;
        outcomeText = `Brief interference hit 1 enemy unit for 1 turn.`;
      } else {
        if (tier === 'backfire' && myUnits[0]) myUnits[0].jammedTurns = 1;
        outcomeText = tier === 'backfire'
          ? `Counter-EW traced your signal! Friendly comms disrupted.`
          : `Enemy frequency-hopping defeated jamming pulse.`;
      }
      break;
    }

    case 'sabotage_raid': {
      if (okRoll && enemyUnits.length > 0) {
        const tgt = enemyUnits[Math.floor(Math.random() * enemyUnits.length)];
        const loss = crit ? 22 : 12;
        tgt.strength = Math.max(5, tgt.strength - loss);
        tgt.ammo = Math.max(10, tgt.ammo - 35);
        tgt.supply = Math.max(15, tgt.supply - 30);
        tgt.suppression = Math.min(100, (tgt.suppression ?? 0) + 32);
        const [elon, elat] = unitLonLat(state, tgt);
        fx.push({
          id: `fx_sab_${now}_${Math.random()}`,
          kind: 'explosion',
          theaterId,
          fromLon: elon,
          fromLat: elat,
          toLon: elon,
          toLat: elat,
          color: '#EBA346',
          startedAt: now,
          durationMs: 900,
          label: `RAID -${loss}%`,
        });
        outcomeText = `Raiders hit ${tgt.name} (-${loss}% HP, ammo & supply sabotaged)!`;
      } else if (tier === 'partial' && enemyUnits[0]) {
        enemyUnits[0].ammo = Math.max(15, enemyUnits[0].ammo - 18);
        outcomeText = `Partial disruption: ${enemyUnits[0].name} lost ammo cache.`;
      } else {
        if (tier === 'backfire' && myUnits[0]) myUnits[0].morale = Math.max(20, myUnits[0].morale - 12);
        outcomeText = tier === 'backfire'
          ? `Raid team compromised during extraction! Friendly morale hit.`
          : `Enemy patrol forced infiltrators to abort.`;
      }
      break;
    }

    case 'bunker_buster': {
      const target = [...enemyUnits].sort((a, b) => (b.entrenchment - a.entrenchment) || (b.strength - a.strength))[0];
      if (okRoll && target) {
        const dmg = crit ? 34 : 20;
        target.strength = Math.max(5, target.strength - dmg);
        target.entrenchment = 0;
        target.suppression = Math.min(100, (target.suppression ?? 0) + 48);
        target.morale = Math.max(15, target.morale - 22);
        target.concealed = false;
        target.spotted = true;
        const [elon, elat] = unitLonLat(state, target);
        fx.push({
          id: `fx_bb_${now}_${Math.random()}`,
          kind: 'explosion',
          theaterId,
          fromLon: elon,
          fromLat: elat + 0.08,
          toLon: elon,
          toLat: elat,
          color: '#FF6B4A',
          startedAt: now,
          durationMs: 1100,
          label: `BREACHED -${dmg}%`,
        });
        outcomeText = `Fortifications collapsed on ${target.name} (-${dmg}% HP, entrenchment wiped)!`;
      } else if (tier === 'partial' && target) {
        target.entrenchment = Math.max(0, target.entrenchment - 1);
        target.suppression = Math.min(100, (target.suppression ?? 0) + 20);
        outcomeText = `Near miss shook ${target.name}'s bunker (-1 fortification).`;
      } else {
        if (tier === 'backfire' && enemyUnits[0]) {
          enemyUnits[0].morale = Math.min(100, enemyUnits[0].morale + 14);
          f.stability = Math.max(20, f.stability - 4);
        }
        outcomeText = tier === 'backfire'
          ? `Collateral miss fueled enemy recruitment (+morale) and political blowback.`
          : `Ordinance failed to penetrate deep bunker shaft.`;
      }
      break;
    }

    case 'tunnel_ambush': {
      const armoredEnemy = enemyUnits.find((u) => WEAPONS[u.weaponId]?.armored) ?? enemyUnits[0];
      if (okRoll && armoredEnemy) {
        const dmg = crit ? 32 : 19;
        armoredEnemy.strength = Math.max(5, armoredEnemy.strength - dmg);
        armoredEnemy.suppression = Math.min(100, (armoredEnemy.suppression ?? 0) + 46);
        armoredEnemy.morale = Math.max(15, armoredEnemy.morale - 20);
        const [elon, elat] = unitLonLat(state, armoredEnemy);
        fx.push({
          id: `fx_ied_${now}_${Math.random()}`,
          kind: 'explosion',
          theaterId,
          fromLon: elon,
          fromLat: elat,
          toLon: elon,
          toLat: elat,
          color: '#FF8A3D',
          startedAt: now,
          durationMs: 950,
          label: `AMBUSH -${dmg}%`,
        });
        outcomeText = `IED / Tunnel ambush slammed ${armoredEnemy.name} (-${dmg}% HP & pinned)!`;
      } else if (tier === 'partial' && armoredEnemy) {
        armoredEnemy.suppression = Math.min(100, (armoredEnemy.suppression ?? 0) + 22);
        outcomeText = `Early detonation pinned ${armoredEnemy.name} in place.`;
      } else {
        if (tier === 'backfire') {
          for (const u of myUnits) u.concealed = false;
        }
        outcomeText = tier === 'backfire'
          ? `Mine/tunnel shaft discovered! Friendly cells lost concealment.`
          : `Enemy column bypassed rigged route.`;
      }
      break;
    }

    case 'decoy_spoof': {
      if (okRoll) {
        for (const u of myUnits) {
          const w = WEAPONS[u.weaponId];
          if (w && (w.category === 'infantry' || w.category === 'sof' || fDef.isNonState)) {
            u.concealed = true;
            u.spotted = false;
          }
          u.suppression = Math.max(0, (u.suppression ?? 0) - 20);
        }
        for (const e of enemyUnits) {
          e.ammo = Math.max(10, e.ammo - (crit ? 26 : 14));
        }
        outcomeText = `Decoys drew enemy fire (-ammo) and concealed friendly units!`;
      } else {
        outcomeText = `Enemy spotted the decoy signatures — minimal effect.`;
      }
      break;
    }

    case 'psyops_mobilize': {
      if (okRoll) {
        const gain = crit ? 18 : 10;
        f.manpower = Math.min(3500, f.manpower + gain);
        for (const u of myUnits) u.morale = Math.min(100, u.morale + 14);
        for (const e of enemyUnits) e.morale = Math.max(15, e.morale - (crit ? 18 : 10));
        outcomeText = `Mobilization boosted reserves (+${gain}k troops) and shook enemy morale!`;
      } else {
        if (tier === 'backfire') f.stability = Math.max(20, f.stability - 5);
        outcomeText = `Counter-messaging muted campaign impact.`;
      }
      break;
    }
  }

  const rollCheck: RollCheckResult = {
    id: `roll_${now}_${Math.random()}`,
    title: op.name,
    subtitle: `${th.shortName} · ${fDef.shortName}`,
    chance,
    critThreshold: critT,
    backfireThreshold: bfT,
    roll,
    tier,
    tierLabel,
    outcomeText,
    factors,
    timestamp: now,
  };

  state.logs.unshift({
    id: `op_${now}_${Math.random()}`,
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: 'event',
    theaterId,
    factionId: state.playerFactionId,
    title: `[${roll}/${chance}% ${tierLabel}] ${op.name}`,
    detail: outcomeText,
  });

  return { state: { ...state }, ok: true, rollCheck, fx };
}
