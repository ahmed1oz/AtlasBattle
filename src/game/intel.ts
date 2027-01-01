// Fog of war & detection — single source of truth for "who can see whom".
// Long-range fires require the target to be visible to the attacker's side (see-it-then-strike-it).
import { FactionId, GameState, Unit } from './types';
import { WEAPONS } from './weapons';
import { THEATERS } from './theaters';
import { areAtWar, getRelation } from './engine';

function lonLat(state: GameState, u: Unit): [number, number] {
  if (u.lon !== undefined && u.lat !== undefined) return [u.lon, u.lat];
  const th = THEATERS[u.theaterId];
  return [th.centerLon, th.centerLat];
}

function dist(state: GameState, a: Unit, b: Unit): number {
  const th = THEATERS[a.theaterId];
  const cosLat = Math.max(0.35, Math.cos((th.centerLat * Math.PI) / 180));
  const [alon, alat] = lonLat(state, a);
  const [blon, blat] = lonLat(state, b);
  return Math.hypot((blon - alon) * cosLat, blat - alat);
}

/** Detection radius (theater-normalized degrees) of an observer unit. */
export function getDetectionRangeDeg(u: Unit): number {
  const th = THEATERS[u.theaterId];
  const w = WEAPONS[u.weaponId];
  const span = th.maxLon - th.minLon;
  if (!w) return span * 0.08;
  let frac = 0.09;
  switch (w.category) {
    case 'drone':
      frac = 0.2;
      break;
    case 'ew':
      frac = 0.17;
      break;
    case 'air':
      frac = 0.15;
      break;
    case 'air_defense':
      frac = 0.16; // radar
      break;
    case 'helicopter':
      frac = 0.12;
      break;
    case 'naval':
      frac = 0.14;
      break;
    case 'sof':
      frac = 0.12;
      break;
    default:
      frac = 0.09;
  }
  if ((u.jammedTurns ?? 0) > 0) frac *= 0.55;
  return span * frac * (0.6 + 0.4 * (u.strength / 100));
}

/** True if `observerSide` (a faction) or any non-hostile partner present in theater can currently see `target`. */
export function isUnitVisibleTo(state: GameState, target: Unit, observerSide: FactionId): boolean {
  if (target.factionId === observerSide) return true;
  if (!areAtWar(state, observerSide, target.factionId)) return true; // neutrals/allies are not hidden
  if (target.spotted) return true;
  const w = WEAPONS[target.weaponId];
  const big = w?.naval || w?.category === 'air';
  const concealMul = target.concealed ? 0.38 : big ? 1.25 : 1;
  for (const o of state.units) {
    if (o.theaterId !== target.theaterId || o.strength <= 0) continue;
    if (o.factionId !== observerSide && areAtWar(state, observerSide, o.factionId)) continue;
    if (o.factionId !== observerSide && !isFriendlyTo(state, observerSide, o.factionId)) continue;
    if (dist(state, o, target) <= getDetectionRangeDeg(o) * concealMul) return true;
  }
  return false;
}

function isFriendlyTo(state: GameState, a: FactionId, b: FactionId): boolean {
  if (a === b) return true;
  const st = getRelation(state, a, b).status;
  return st === 'allied' || st === 'partner';
}

export function isUnitVisibleToPlayer(state: GameState, target: Unit): boolean {
  return isUnitVisibleTo(state, target, state.playerFactionId);
}
