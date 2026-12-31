import { GameState, RollCheckResult, TheaterId, Unit, VisualEffect } from './types';
import { FACTIONS } from './factions';
import { WEAPONS } from './weapons';
import { THEATERS, hexId } from './theaters';
import { formatDateLabel } from './scenarios';
import { areAtWar, recomputeSupply } from './engine';
import {
  analyzeTacticalCombat,
  getUnitTerrain,
  isUnitConcealmentTerrain,
  rollLuckyCheck,
} from './tacticsEngine';
import { recomputeLogisticsSupply, stepWorldClock } from './logistics';
import { tickOfficerLoyaltyTurn } from './officers';

export function getUnitLonLat(state: GameState, unit: Unit): [number, number] {
  if (unit.lon !== undefined && unit.lat !== undefined) return [unit.lon, unit.lat];
  const h = state.hexes[hexId(unit.theaterId, unit.q, unit.r)];
  if (h) return [h.lon, h.lat];
  const th = THEATERS[unit.theaterId];
  return [th.centerLon, th.centerLat];
}

// Free-movement radius in longitude degrees, scaled realistically to each theater's size!
export function getUnitMoveRadiusDeg(unit: Unit): number {
  const th = THEATERS[unit.theaterId];
  const w = WEAPONS[unit.weaponId];
  if (!w || unit.moveLeft <= 0 || unit.fuel < 4) return 0;
  const span = th.maxLon - th.minLon;
  const suppPenalty = (unit.suppression ?? 0) >= 60 ? 0.55 : (unit.suppression ?? 0) >= 35 ? 0.78 : 1;
  const perMovePoint = span * 0.068 * suppPenalty;
  return Math.max(0.03, unit.moveLeft * perMovePoint);
}

// Realistic weapon firing range scaled to each theater's size:
// Infantry/Insurgents = tight close-quarters; Armor/IFV = direct sightline; Artillery/Rockets/Air/Missiles = long-range circle
export function getUnitFireRangeDeg(unit: Unit): number {
  const th = THEATERS[unit.theaterId];
  const w = WEAPONS[unit.weaponId];
  if (!w || unit.hasAttacked || unit.ammo < 5) return 0;
  const span = th.maxLon - th.minLon;
  let frac = 0.055;
  if (w.category === 'infantry' || w.category === 'sof') {
    frac = w.id.includes('atgm') || w.id.includes('manpads') ? 0.085 : 0.05;
  } else if (w.category === 'armor' || w.category === 'ifv') {
    frac = 0.075;
  } else if (w.category === 'helicopter') {
    frac = 0.14;
  } else if (w.category === 'artillery' || w.category === 'air_defense' || w.category === 'ew') {
    frac = Math.min(0.28, 0.11 + w.range * 0.042);
  } else if (w.category === 'missile' || w.category === 'air' || w.category === 'drone' || w.category === 'naval') {
    frac = Math.min(0.45, 0.16 + w.range * 0.055);
  } else {
    frac = w.range === 1 ? 0.052 : Math.min(0.32, 0.09 * w.range);
  }
  return Math.max(0.032, span * frac);
}

// Distance in theater-normalized degrees (compensates for latitude cosine distortion)
export function geoDist(theaterId: TheaterId, lon1: number, lat1: number, lon2: number, lat2: number): number {
  const th = THEATERS[theaterId];
  const cosLat = Math.max(0.35, Math.cos((th.centerLat * Math.PI) / 180));
  return Math.hypot((lon2 - lon1) * cosLat, lat2 - lat1);
}

export function canUnitFireAt(state: GameState, attacker: Unit, defender: Unit): boolean {
  if (attacker.theaterId !== defender.theaterId) return false;
  if (attacker.id === defender.id || defender.strength <= 0) return false;
  if (!areAtWar(state, attacker.factionId, defender.factionId)) return false;
  const rangeDeg = getUnitFireRangeDeg(attacker);
  if (rangeDeg <= 0) return false;
  const [alon, alat] = getUnitLonLat(state, attacker);
  const [dlon, dlat] = getUnitLonLat(state, defender);
  return geoDist(attacker.theaterId, alon, alat, dlon, dlat) <= rangeDeg;
}

// Initialize authentic concealment for armed groups & SOF in urban/mountain/forest cover
export function seedInitialTactics(state: GameState): void {
  for (const u of state.units) {
    const fDef = FACTIONS[u.factionId];
    const w = WEAPONS[u.weaponId];
    if (!fDef || !w) continue;
    u.suppression = u.suppression ?? 0;
    u.jammedTurns = u.jammedTurns ?? 0;
    const terrain = getUnitTerrain(state, u);
    const stealthType = fDef.isNonState || w.category === 'sof' || w.id.includes('atgm');
    if (u.concealed === undefined) {
      u.concealed = Boolean(stealthType && isUnitConcealmentTerrain(terrain) && !w.airborne && !w.naval);
    }
    u.spotted = u.spotted ?? false;
  }
}

export function moveUnitFree(
  state: GameState,
  unitId: string,
  targetLon: number,
  targetLat: number
): { state: GameState; ok: boolean; fx?: VisualEffect; trapRoll?: RollCheckResult } {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit) return { state, ok: false };
  const th = THEATERS[unit.theaterId];
  const w = WEAPONS[unit.weaponId];
  const fDef = FACTIONS[unit.factionId];
  if (!w || !fDef) return { state, ok: false };

  const clampedLon = Math.max(th.minLon + 0.02, Math.min(th.maxLon - 0.02, targetLon));
  const clampedLat = Math.max(th.minLat + 0.02, Math.min(th.maxLat - 0.02, targetLat));
  const [curLon, curLat] = getUnitLonLat(state, unit);
  const dist = geoDist(unit.theaterId, curLon, curLat, clampedLon, clampedLat);
  const maxRadius = getUnitMoveRadiusDeg(unit);
  if (dist < 0.005 || dist > maxRadius * 1.08) return { state, ok: false };

  const fractionSpent = Math.min(1, dist / Math.max(0.001, maxRadius));
  unit.heading = Math.atan2(clampedLat - curLat, clampedLon - curLon);
  unit.lon = clampedLon;
  unit.lat = clampedLat;
  unit.moveLeft = Math.max(0, Number((unit.moveLeft * (1 - fractionSpent)).toFixed(2)));
  unit.fuel = Math.max(0, unit.fuel - Math.round(w.fuelUse * fractionSpent * 0.6));
  unit.entrenchment = 0;

  // Keep logical hex index synced to closest cell for supply & fortification lookups
  let bestHexDist = Infinity;
  let nearestHex = null as typeof state.hexes[string] | null;
  for (const k in state.hexes) {
    const h = state.hexes[k];
    if (h.theaterId !== unit.theaterId) continue;
    const d = geoDist(unit.theaterId, clampedLon, clampedLat, h.lon, h.lat);
    if (d < bestHexDist) {
      bestHexDist = d;
      nearestHex = h;
      unit.q = h.q;
      unit.r = h.r;
    }
  }

  // Re-evaluate concealment when light groups/SOF move into cover
  const destTerrain = nearestHex?.terrain ?? 'plains';
  if ((fDef.isNonState || w.category === 'sof') && isUnitConcealmentTerrain(destTerrain)) {
    unit.concealed = !unit.spotted;
  } else if (!w.airborne && !w.naval && destTerrain === 'plains') {
    unit.concealed = false;
  }

  // Check Urban IED / Tunnel Ambush Trap when unescorted conventional armor enters hostile urban territory!
  let trapRoll: RollCheckResult | undefined;
  let trapFx: VisualEffect | undefined;
  const span = th.maxLon - th.minLon;
  const nearHostileGroup = state.units.find((e) => {
    if (e.theaterId !== unit.theaterId || !areAtWar(state, unit.factionId, e.factionId) || e.strength <= 15) return false;
    if (!FACTIONS[e.factionId]?.isNonState && !e.concealed) return false;
    const [elon, elat] = getUnitLonLat(state, e);
    return geoDist(unit.theaterId, clampedLon, clampedLat, elon, elat) <= span * 0.14;
  });

  if (
    w.category === 'armor' &&
    !fDef.isNonState &&
    destTerrain === 'urban' &&
    nearHostileGroup
  ) {
    const hasInfEscort = state.units.some((f) => {
      if (f.id === unit.id || f.factionId !== unit.factionId || f.theaterId !== unit.theaterId) return false;
      const fw = WEAPONS[f.weaponId];
      if (!fw || (fw.category !== 'infantry' && fw.category !== 'sof')) return false;
      const [flon, flat] = getUnitLonLat(state, f);
      return geoDist(unit.theaterId, clampedLon, clampedLat, flon, flat) <= span * 0.13;
    });
    if (!hasInfEscort && unit.factionId === state.playerFactionId) {
      const trapChance = 54;
      const res = rollLuckyCheck(trapChance, 15, 86);
      const hit = res.tier === 'critical_success' || res.tier === 'success';
      const loss = res.tier === 'critical_success' ? 24 : hit ? 14 : 0;
      if (loss > 0) {
        unit.strength = Math.max(10, unit.strength - loss);
        unit.suppression = Math.min(100, (unit.suppression ?? 0) + 34);
        unit.morale = Math.max(15, unit.morale - 14);
        nearHostileGroup.spotted = true;
        trapFx = {
          id: `fx_trap_${Date.now()}`,
          kind: 'explosion',
          theaterId: unit.theaterId,
          fromLon: clampedLon,
          fromLat: clampedLat,
          toLon: clampedLon,
          toLat: clampedLat,
          color: '#FF7D45',
          startedAt: performance.now(),
          durationMs: 900,
          label: `IED TRAP -${loss}%`,
        };
      }
      trapRoll = {
        id: `trap_${Date.now()}`,
        title: 'Urban Ambush Risk Check',
        subtitle: `${unit.name} entered rubble without infantry escort`,
        chance: trapChance,
        critThreshold: 15,
        backfireThreshold: 86,
        roll: res.roll,
        tier: hit ? 'backfire' : 'success',
        tierLabel: hit ? 'TRAP SPRUNG!' : 'AVOIDED',
        outcomeText: hit
          ? `Concealed cell detonated IED/tunnel charge (-${loss}% HP, Pinned!). Escort tanks with infantry in cities.`
          : `Lead crew spotted wires and dodged the ambush in time.`,
        factors: [
          { label: 'Unescorted Tank in Urban', value: 34, tone: 'bad' },
          { label: 'Nearby Hidden Cell', value: 20, tone: 'bad' },
        ],
        timestamp: performance.now(),
      };
    }
  }

  // Capture nearest landmark if close enough!
  let capturedName: string | undefined;
  for (const k in state.hexes) {
    const h = state.hexes[k];
    if (h.theaterId !== unit.theaterId || !h.label || h.terrain === 'water') continue;
    const d = geoDist(unit.theaterId, clampedLon, clampedLat, h.lon, h.lat);
    if (d < span * 0.06 && h.controller !== unit.factionId && (!h.controller || areAtWar(state, unit.factionId, h.controller))) {
      h.controller = unit.factionId;
      capturedName = h.label;
      state.factions[unit.factionId].score += Math.max(5, h.vp * 5);
      state.factions[unit.factionId].hexesCaptured += 1;
      state.logs.unshift({
        id: `cap_${Date.now()}_${Math.random()}`,
        turn: state.turn,
        dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
        category: 'combat',
        theaterId: unit.theaterId,
        factionId: unit.factionId,
        title: `${FACTIONS[unit.factionId].shortName} secured ${h.label}`,
        detail: `${unit.name} entered and captured ${h.label}.`,
      });
    }
  }

  recomputeSupply(state);
  return {
    state: { ...state },
    ok: true,
    trapRoll,
    fx:
      trapFx ??
      (capturedName
        ? {
            id: `fx_cap_${Date.now()}`,
            kind: 'capture',
            theaterId: unit.theaterId,
            fromLon: curLon,
            fromLat: curLat,
            toLon: clampedLon,
            toLat: clampedLat,
            color: FACTIONS[unit.factionId].accentColor,
            startedAt: performance.now(),
            durationMs: 900,
            label: `${capturedName.toUpperCase()} SECURED`,
          }
        : undefined),
  };
}

export function attackUnitFree(
  state: GameState,
  attackerId: string,
  defenderId: string
): { state: GameState; ok: boolean; fx: VisualEffect[]; summary?: string; rollCheck?: RollCheckResult } {
  const attacker = state.units.find((u) => u.id === attackerId);
  const defender = state.units.find((u) => u.id === defenderId);
  if (!attacker || !defender) return { state, ok: false, fx: [] };
  if (!canUnitFireAt(state, attacker, defender)) return { state, ok: false, fx: [] };

  const aw = WEAPONS[attacker.weaponId];
  const dw = WEAPONS[defender.weaponId];
  const aDef = FACTIONS[attacker.factionId];
  const dDef = FACTIONS[defender.factionId];
  if (!aw || !dw) return { state, ok: false, fx: [] };

  const [alon, alat] = getUnitLonLat(state, attacker);
  const [dlon, dlat] = getUnitLonLat(state, defender);
  attacker.heading = Math.atan2(dlat - alat, dlon - alon);

  // Full deep tactical analysis BEFORE rolling the 1..100 lucky number!
  const analysis = analyzeTacticalCombat(state, attacker, defender);
  const now = performance.now();
  const fx: VisualEffect[] = [];

  attacker.hasAttacked = true;
  attacker.ammo = Math.max(0, attacker.ammo - aw.munitionsUse);

  // Firing briefly exposes concealed cells (unless they shoot & scoot cleanly later)
  const firedFromAmbush = analysis.isAmbush;
  attacker.concealed = false;

  // Step 1: Roll APS / Iron Dome / SAM Intercept if applicable
  let intercepted = false;
  if (analysis.apsInterceptChance > 0) {
    const intRoll = 1 + Math.floor(Math.random() * 100);
    if (intRoll <= analysis.apsInterceptChance) {
      intercepted = true;
    }
  }

  // Step 2: Roll 1..100 Lucky Number Combat Resolution
  const rolled = intercepted
    ? { roll: 99, tier: 'failure' as const, tierLabel: 'APS INTERCEPTED' }
    : rollLuckyCheck(analysis.hitChance, analysis.critThreshold, analysis.backfireThreshold);

  let defLoss = 0;
  let atkLoss = 0;
  let outcomeText = '';
  let labelText = '';
  const suppInf = analysis.suppressionInflicted;

  if (intercepted) {
    // Active protection / SAM intercepted the round mid-air!
    defLoss = Math.round(analysis.defenderDamageMin * 0.15);
    defender.suppression = Math.min(100, (defender.suppression ?? 0) + 12);
    labelText = 'INTERCEPTED';
    outcomeText = `Enemy APS / Air Defense intercepted the incoming ${aw.shortName}!`;
  } else if (rolled.tier === 'critical_success') {
    defLoss = Math.min(82, Math.round(analysis.defenderDamageMax * 1.38));
    atkLoss = Math.max(0, Math.round(analysis.attackerDamageMin * 0.35));
    defender.suppression = Math.min(100, (defender.suppression ?? 0) + suppInf + 18);
    defender.morale = Math.max(10, defender.morale - analysis.moraleDamage - 12);
    attacker.experience = Math.min(100, attacker.experience + 6);
    labelText = `CRIT -${defLoss}%`;
    outcomeText = `${analysis.tacticTag} — devastating breakthrough! Target hit -${defLoss}% HP & severely pinned.`;
  } else if (rolled.tier === 'success') {
    defLoss = Math.round(
      analysis.defenderDamageMin + Math.random() * (analysis.defenderDamageMax - analysis.defenderDamageMin)
    );
    atkLoss = Math.round(
      analysis.attackerDamageMin + Math.random() * (analysis.attackerDamageMax - analysis.attackerDamageMin)
    );
    defender.suppression = Math.min(100, (defender.suppression ?? 0) + suppInf);
    defender.morale = Math.max(10, defender.morale - analysis.moraleDamage);
    attacker.experience = Math.min(100, attacker.experience + 3);
    labelText = `HIT -${defLoss}%`;
    outcomeText = `Clean strike! Dealt -${defLoss}% HP${atkLoss > 0 ? `, took -${atkLoss}% return fire` : ''}. Target suppressed +${suppInf}%.`;
  } else if (rolled.tier === 'partial') {
    defLoss = Math.max(3, Math.round(analysis.defenderDamageMin * 0.6));
    atkLoss = Math.round(analysis.attackerDamageMin * 0.9);
    defender.suppression = Math.min(100, (defender.suppression ?? 0) + Math.round(suppInf * 0.65));
    defender.morale = Math.max(15, defender.morale - Math.round(analysis.moraleDamage * 0.5));
    labelText = `GRAZE -${defLoss}%`;
    outcomeText = `Glancing exchange — minor damage (-${defLoss}%), but defender partially pinned.`;
  } else if (rolled.tier === 'backfire') {
    defLoss = 2;
    atkLoss = Math.max(6, Math.round(analysis.attackerDamageMax * 1.25));
    attacker.suppression = Math.min(100, (attacker.suppression ?? 0) + 28);
    attacker.morale = Math.max(15, attacker.morale - 14);
    labelText = `BACKFIRE!`;
    outcomeText = `Walked straight into prepared kill-zone! Took -${atkLoss}% losses & pinned.`;
  } else {
    defLoss = 2;
    atkLoss = Math.round(analysis.attackerDamageMin * 0.8);
    defender.suppression = Math.min(100, (defender.suppression ?? 0) + 10);
    labelText = `DEFLECTED`;
    outcomeText = analysis.armorOvermatch
      ? `Rounds bounced off heavy armor! Use ATGMs, drones, or flanking.`
      : `Attack stalled against cover and defensive fire.`;
  }

  defender.strength = Math.max(0, defender.strength - defLoss);
  attacker.strength = Math.max(0, attacker.strength - atkLoss);

  // Heavy urban bombing blowback: fuels insurgent resolve if conventional bombs hit urban guerrillas recklessly
  if (aw.indirect && !aDef.isNonState && dDef.isNonState && analysis.terrain === 'urban' && !rolled.tier.includes('crit')) {
    defender.morale = Math.min(100, defender.morale + 5);
  }

  // Shoot-and-Scoot doctrine for Armed Groups / Insurgents / ATGM teams firing from cover!
  const th = THEATERS[attacker.theaterId];
  const span = th.maxLon - th.minLon;
  let scooted = false;
  if (
    attacker.strength > 0 &&
    (aDef.isNonState || aw.id.includes('atgm')) &&
    !aw.naval &&
    !aw.airborne &&
    rolled.tier !== 'backfire'
  ) {
    const backAng = Math.atan2(alat - dlat, alon - dlon);
    const scootDist = span * 0.032;
    attacker.lon = Math.max(th.minLon + 0.03, Math.min(th.maxLon - 0.03, alon + Math.cos(backAng) * scootDist));
    attacker.lat = Math.max(th.minLat + 0.03, Math.min(th.maxLat - 0.03, alat + Math.sin(backAng) * scootDist));
    if (isUnitConcealmentTerrain(getUnitTerrain(state, attacker))) {
      attacker.concealed = true;
      attacker.spotted = false;
    }
    scooted = true;
  }

  // Forced Tactical Retreat if defender breaks (morale < 28 or suppression >= 82)!
  let retreated = false;
  const destroyed = defender.strength <= 0;
  if (!destroyed && (defender.morale < 28 || (defender.suppression ?? 0) >= 82) && !dw.naval && !dw.airborne) {
    const awayAng = Math.atan2(dlat - alat, dlon - alon);
    const retreatDist = span * 0.055;
    defender.lon = Math.max(th.minLon + 0.03, Math.min(th.maxLon - 0.03, dlon + Math.cos(awayAng) * retreatDist));
    defender.lat = Math.max(th.minLat + 0.03, Math.min(th.maxLat - 0.03, dlat + Math.sin(awayAng) * retreatDist));
    defender.entrenchment = 0;
    retreated = true;
  }

  if (destroyed) {
    state.units = state.units.filter((u) => u.id !== defender.id);
    state.factions[attacker.factionId].score += 22;
  }
  if (attacker.strength <= 0) {
    state.units = state.units.filter((u) => u.id !== attacker.id);
  }

  const kind: VisualEffect['kind'] =
    aw.category === 'missile'
      ? 'missile'
      : aw.category === 'drone'
        ? 'drone'
        : aw.category === 'air'
          ? 'airstrike'
          : 'tracer';

  fx.push(
    {
      id: `fx_atk_${now}_${Math.random()}`,
      kind,
      theaterId: attacker.theaterId,
      fromLon: alon,
      fromLat: alat,
      toLon: dlon,
      toLat: dlat,
      color: intercepted ? '#8CC8F5' : aw.indirect ? '#FFC466' : firedFromAmbush ? '#FF9838' : '#FF725C',
      startedAt: now,
      durationMs: aw.indirect ? 820 : 420,
    },
    {
      id: `fx_exp_${now}_${Math.random()}`,
      kind: intercepted ? 'capture' : 'explosion',
      theaterId: attacker.theaterId,
      fromLon: dlon,
      fromLat: dlat,
      toLon: dlon,
      toLat: dlat,
      color: intercepted ? '#8CC8F5' : destroyed ? '#FF473A' : '#FFA64D',
      startedAt: now + (aw.indirect ? 280 : 120),
      durationMs: 900,
      label: destroyed ? 'DESTROYED' : retreated ? `${labelText} · ROUT!` : labelText,
    }
  );

  const extraTag = scooted ? ' (hit & faded into cover)' : retreated ? ' (defender broke & retreated!)' : '';
  const summary = destroyed
    ? `${attacker.name} destroyed ${defender.name} [${rolled.roll}/${analysis.hitChance}%]`
    : `${attacker.name} vs ${defender.name}: ${rolled.tierLabel}${extraTag}`;

  const rollCheck: RollCheckResult = {
    id: `combat_${now}_${Math.random()}`,
    title: `${attacker.name} → ${defender.name}`,
    subtitle: `${analysis.tacticTag} · ${analysis.terrain.toUpperCase()}`,
    chance: analysis.hitChance,
    critThreshold: analysis.critThreshold,
    backfireThreshold: analysis.backfireThreshold,
    roll: rolled.roll,
    tier: rolled.tier,
    tierLabel: destroyed ? 'DESTROYED' : retreated ? 'ROUTED!' : rolled.tierLabel,
    outcomeText: `${outcomeText}${extraTag}`,
    factors: analysis.factors,
    timestamp: now,
  };

  state.logs.unshift({
    id: `atk_${now}_${Math.random()}`,
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: aw.indirect ? 'strike' : 'combat',
    theaterId: attacker.theaterId,
    factionId: attacker.factionId,
    title: `[${rolled.roll}/${analysis.hitChance}%] ${summary}`,
    detail: outcomeText,
  });

  return { state: { ...state }, ok: true, fx, summary, rollCheck };
}

// End Turn continuous AI movement so all enemy/allied forces visibly march, drive & fight across the open map!
export function advanceTurnContinuous(state: GameState): {
  state: GameState;
  fx: VisualEffect[];
  incomingEngagement?: { attackerId: string; defenderId: string; theaterId: GameState['units'][number]['theaterId'] };
} {
  const fx: VisualEffect[] = [];
  let incomingEngagement: { attackerId: string; defenderId: string; theaterId: GameState['units'][number]['theaterId'] } | undefined;

  // Advance calendar based on selected pacing mode
  if (state.cadence === 'daily_rt') {
    state.currentDay += 1;
  } else if (state.cadence === 'weekly') {
    state.currentDay += 7;
  } else if (state.cadence === 'biweekly') {
    state.currentDay += 14;
  } else {
    state.currentMonth += 1;
    state.currentDay = 1;
  }
  while (state.currentDay > 30) {
    state.currentDay -= 30;
    state.currentMonth += 1;
  }
  if (state.currentMonth > 12) {
    state.currentMonth = 1;
    state.currentYear += 1;
  }
  state.turn += 1;

  // Step day/night + weather clock smoothly on turn advance
  stepWorldClock(state, state.cadence === 'daily_rt' ? 6 : 8);
  recomputeLogisticsSupply(state);
  tickOfficerLoyaltyTurn(state);

  // Refresh income & units
  for (const fid in state.factions) {
    const f = state.factions[fid as keyof typeof state.factions];
    f.treasury += Math.max(8, f.incomePerTurn);
    f.munitions = Math.min(1500, f.munitions + 30);
    f.fuel = Math.min(1500, f.fuel + 26);
  }
  for (const u of state.units) {
    const w = WEAPONS[u.weaponId];
    const fDef = FACTIONS[u.factionId];
    if (!w || !fDef) continue;
    u.moveLeft = w.move;
    u.hasAttacked = false;
    u.ammo = Math.min(100, u.ammo + 26);
    u.fuel = Math.min(100, u.fuel + 24);
    u.suppression = Math.max(0, (u.suppression ?? 0) - 24);
    u.jammedTurns = Math.max(0, (u.jammedTurns ?? 0) - 1);
    u.spotted = false; // recon must refresh targets each turn
    if ((fDef.isNonState || w.category === 'sof') && isUnitConcealmentTerrain(getUnitTerrain(state, u))) {
      u.concealed = true;
    }
    if (u.supply >= 55) {
      u.morale = Math.min(100, u.morale + 7);
      if (u.strength < 100) u.strength = Math.min(100, u.strength + 4);
    }
  }

  // Active AI continuous movement & firing ONLY inside active theater
  const aiUnits = [...state.units].filter(
    (u) => u.factionId !== state.playerFactionId && (!state.activeTheaterId || u.theaterId === state.activeTheaterId)
  );

  for (const u of aiUnits) {
    if (!state.units.some((x) => x.id === u.id)) continue;
    const w = WEAPONS[u.weaponId];
    if (!w) continue;

    // 1. Fire if favorable target in weapon range
    const targets = state.units.filter((e) => canUnitFireAt(state, u, e));
    if (targets.length > 0) {
      targets.sort((a, b) => {
        const aa = analyzeTacticalCombat(state, u, a).hitChance;
        const ab = analyzeTacticalCombat(state, u, b).hitChance;
        return ab - aa;
      });
      const best = targets[0];
      const odds = analyzeTacticalCombat(state, u, best).hitChance;
      if (odds >= 34 || w.indirect) {
        // If AI attacks the PLAYER, pause & let the player choose Live Defense vs Quick Resolve!
        if (best.factionId === state.playerFactionId && !incomingEngagement) {
          incomingEngagement = {
            attackerId: u.id,
            defenderId: best.id,
            theaterId: u.theaterId,
          };
          continue;
        }
        const res = attackUnitFree(state, u.id, best.id);
        fx.push(...res.fx);
        continue;
      }
    }

    // 2. Freely maneuver toward closest enemy in same theater
    const enemies = state.units.filter((e) => e.theaterId === u.theaterId && areAtWar(state, u.factionId, e.factionId));
    if (enemies.length > 0) {
      const [ulon, ulat] = getUnitLonLat(state, u);
      let nearest = enemies[0];
      let bestD = Infinity;
      for (const e of enemies) {
        const [elon, elat] = getUnitLonLat(state, e);
        const d = geoDist(u.theaterId, ulon, ulat, elon, elat);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }
      const [nlon, nlat] = getUnitLonLat(state, nearest);
      const moveR = getUnitMoveRadiusDeg(u) * 0.72;
      const desiredStop = w.indirect ? getUnitFireRangeDeg(u) * 0.65 : moveR * 0.4;
      if (bestD > desiredStop && moveR > 0.01) {
        const step = Math.min(moveR, bestD - desiredStop * 0.5);
        const frac = step / Math.max(0.001, bestD);
        moveUnitFree(state, u.id, ulon + (nlon - ulon) * frac, ulat + (nlat - ulat) * frac);
      }
    }
  }

  state.lastTurnSummary = {
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    hexesCaptured: 0,
    hexesLost: 0,
    enemyCasualties: 0,
    ownCasualties: 0,
    strikesConducted: fx.filter((e) => e.kind === 'explosion').length,
    treasuryDelta: state.factions[state.playerFactionId].incomePerTurn,
    oilPrice: state.oilPrice,
    keyEvents: state.logs.slice(0, 4),
  };

  return { state: { ...state }, fx, incomingEngagement };
}
