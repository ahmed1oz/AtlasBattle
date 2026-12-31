import {
  FactionId,
  GameState,
  RoadEdge,
  SupplyHub,
  TheaterId,
  TimeOfDay,
  WeatherState,
} from './types';
import { THEATERS, THEATER_LIST } from './theaters';
import { FACTIONS } from './factions';
import { formatDateLabel } from './scenarios';

export function getTimeOfDay(simTimeHours: number): TimeOfDay {
  const h = ((simTimeHours % 24) + 24) % 24;
  if (h >= 5 && h < 7.5) return 'dawn';
  if (h >= 7.5 && h < 17.5) return 'day';
  if (h >= 17.5 && h < 20) return 'dusk';
  return 'night';
}

export function formatClockTime(simTimeHours: number): string {
  const totalMin = Math.floor((((simTimeHours % 24) + 24) % 24) * 60);
  const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getWeatherLabel(weather: WeatherState): string {
  if (weather === 'rain_mud') return 'RAIN · MUD';
  if (weather === 'dust_fog') return 'DUST · FOG';
  return 'CLEAR';
}

export function getTimeOfDayLabel(tod: TimeOfDay): string {
  if (tod === 'dawn') return 'DAWN';
  if (tod === 'dusk') return 'DUSK';
  if (tod === 'night') return 'NIGHT';
  return 'DAY';
}

export function getWeatherVisionFactor(weather: WeatherState, tod: TimeOfDay, hasNvg: boolean): number {
  let factor = 1.0;
  if (tod === 'night') factor *= hasNvg ? 0.88 : 0.6;
  else if (tod === 'dawn' || tod === 'dusk') factor *= hasNvg ? 0.96 : 0.85;
  if (weather === 'dust_fog') factor *= hasNvg ? 0.84 : 0.68;
  else if (weather === 'rain_mud') factor *= 0.86;
  return Math.max(0.45, factor);
}

export function getNearestController(state: GameState, theaterId: TheaterId, lon: number, lat: number): FactionId {
  let best: FactionId = state.playerFactionId;
  let bestD = Infinity;
  for (const k in state.hexes) {
    const h = state.hexes[k];
    if (h.theaterId !== theaterId || !h.controller) continue;
    const d = Math.hypot(h.lon - lon, h.lat - lat);
    if (d < bestD) {
      bestD = d;
      best = h.controller;
    }
  }
  return best;
}

export function seedTheaterLogistics(state: GameState): void {
  if (state.simTimeHours === undefined) state.simTimeHours = 6.5; // Dawn start
  if (!state.weather) state.weather = 'clear';
  if (state.weatherHoursLeft === undefined) state.weatherHoursLeft = 18;
  if (!state.districtStability) state.districtStability = {};

  if (state.roads && state.roads.length > 0 && state.supplyHubs && state.supplyHubs.length > 0) {
    return;
  }

  const roads: RoadEdge[] = [];
  const supplyHubs: SupplyHub[] = [];

  for (const th of THEATER_LIST) {
    const land = th.landmarks.filter((l) => l.terrain !== 'water');
    if (land.length < 2) continue;

    // Seed civilian stability per district
    for (const lm of land) {
      const key = `${th.id}:${lm.name}`;
      if (state.districtStability[key] === undefined) {
        state.districtStability[key] =
          lm.terrain === 'urban' ? 58 : lm.terrain === 'mountain' ? 48 : 72;
      }
    }

    // Seed Supply Hubs & Fuel Depots at strategic landmarks
    const hubCandidates = land
      .filter((l) => l.facility === 'capital' || l.facility === 'supply_hub' || l.facility === 'port' || l.facility === 'refinery' || l.facility === 'airbase')
      .slice(0, 4);
    const chosenHubs = hubCandidates.length > 0 ? hubCandidates : land.slice(0, 2);

    chosenHubs.forEach((lm, idx) => {
      const ctrl = getNearestController(state, th.id, lm.lon, lm.lat);
      const isNonState = FACTIONS[ctrl]?.isNonState;
      const kind: SupplyHub['kind'] = isNonState
        ? 'tunnel_cache'
        : lm.facility === 'refinery' || idx === 1
          ? 'fuel_depot'
          : lm.facility === 'supply_hub'
            ? 'rail_hub'
            : 'depot';
      supplyHubs.push({
        id: `hub_${th.id}_${idx}`,
        theaterId: th.id,
        name: lm.name,
        lon: lm.lon,
        lat: lm.lat,
        controller: ctrl,
        kind,
        motorization: isNonState ? 0 : idx === 0 ? 2 : 1,
        stockpile: 82 + ((idx * 5) % 16),
        disrupted: false,
      });
    });

    // Connect landmarks into a spanning road + strategic bridge network
    const connected = new Set<number>([0]);
    let edgeSeq = 0;
    while (connected.size < land.length && edgeSeq < land.length * 2) {
      let bestA = -1;
      let bestB = -1;
      let bestDist = Infinity;
      for (const a of connected) {
        for (let b = 0; b < land.length; b++) {
          if (connected.has(b)) continue;
          const d = Math.hypot(land[a].lon - land[b].lon, land[a].lat - land[b].lat);
          if (d < bestDist) {
            bestDist = d;
            bestA = a;
            bestB = b;
          }
        }
      }
      if (bestA === -1 || bestB === -1) break;
      connected.add(bestB);
      const la = land[bestA];
      const lb = land[bestB];
      // Make ~30% of key crossings destructible bridges!
      const isBridge =
        edgeSeq % 3 === 1 ||
        la.terrain === 'coastal' ||
        lb.terrain === 'coastal' ||
        la.terrain === 'marsh' ||
        lb.terrain === 'marsh';
      roads.push({
        id: `rd_${th.id}_${edgeSeq++}`,
        theaterId: th.id,
        fromName: la.name,
        toName: lb.name,
        fromLon: la.lon,
        fromLat: la.lat,
        toLon: lb.lon,
        toLat: lb.lat,
        kind: isBridge ? 'bridge' : edgeSeq <= 2 ? 'highway' : 'secondary',
        status: 'intact',
        integrity: 100,
      });
    }
  }

  state.roads = roads;
  state.supplyHubs = supplyHubs;
}

// Recompute unit supply & fuel efficiency based on distance to friendly motorized hubs + intact bridges
export function recomputeLogisticsSupply(state: GameState): void {
  seedTheaterLogistics(state);
  const hubs = state.supplyHubs ?? [];
  const roads = state.roads ?? [];

  for (const u of state.units) {
    const th = THEATERS[u.theaterId];
    if (!th) continue;
    const span = Math.max(0.2, th.maxLon - th.minLon);
    const ulon = u.lon ?? th.centerLon;
    const ulat = u.lat ?? th.centerLat;
    const isNonState = Boolean(FACTIONS[u.factionId]?.isNonState);

    // Check intact hubs belonging to this faction
    const friendlyHubs = hubs.filter(
      (h) => h.theaterId === u.theaterId && h.controller === u.factionId && !h.disrupted
    );

    if (friendlyHubs.length === 0) {
      u.supply = isNonState ? Math.max(54, Math.min(82, u.supply)) : Math.max(24, u.supply - 4);
      continue;
    }

    let bestSupply = 28;
    for (const h of friendlyHubs) {
      const dist = Math.hypot(h.lon - ulon, h.lat - ulat);
      const reach = span * (0.28 + h.motorization * 0.14);
      const falloff = Math.max(0, 1 - dist / Math.max(0.05, reach));
      let hubLvl = 32 + falloff * (h.stockpile * 0.72);
      if (isNonState) hubLvl = Math.max(hubLvl, 60);
      if (hubLvl > bestSupply) bestSupply = hubLvl;
    }

    // Destroyed bridges near a unit reduce supply delivery!
    const blownBridgeNearby = roads.some((r) => {
      if (r.theaterId !== u.theaterId || r.kind !== 'bridge' || r.status !== 'destroyed') return false;
      const mx = (r.fromLon + r.toLon) / 2;
      const my = (r.fromLat + r.toLat) / 2;
      return Math.hypot(mx - ulon, my - ulat) < span * 0.24;
    });
    if (blownBridgeNearby && !isNonState) {
      bestSupply -= 22;
    }

    u.supply = Math.max(18, Math.min(100, Math.round(bestSupply)));
  }
}

export function motorizeSupplyHub(
  state: GameState,
  hubId: string
): { ok: boolean; message: string } {
  const hubs = state.supplyHubs ?? [];
  const hub = hubs.find((h) => h.id === hubId);
  if (!hub) return { ok: false, message: 'Supply hub not found.' };
  const f = state.factions[state.playerFactionId];
  const cost = 35 + hub.motorization * 25;
  if (hub.motorization >= 3) return { ok: false, message: `${hub.name} is already fully motorized (Tier 3).` };
  if (f.treasury < cost) return { ok: false, message: `Requires $${cost}M to expand truck convoy fleet.` };

  f.treasury -= cost;
  hub.motorization += 1;
  hub.stockpile = Math.min(100, hub.stockpile + 18);
  hub.disrupted = false;
  recomputeLogisticsSupply(state);

  state.logs.unshift({
    id: `log_hub_${Date.now()}`,
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: 'economy',
    theaterId: hub.theaterId,
    factionId: state.playerFactionId,
    title: `Motorized ${hub.name} (Tier ${hub.motorization})`,
    detail: `Truck convoys extended supply reach and raised depot stockpile to ${hub.stockpile}%.`,
  });
  return { ok: true, message: `${hub.name} upgraded to Tier ${hub.motorization} convoy reach.` };
}

export function toggleBridgeSabotage(
  state: GameState,
  roadId: string,
  action: 'sabotage' | 'repair'
): { ok: boolean; message: string } {
  const road = (state.roads ?? []).find((r) => r.id === roadId);
  if (!road) return { ok: false, message: 'Road segment not found.' };
  const f = state.factions[state.playerFactionId];

  if (action === 'sabotage') {
    if (road.status === 'destroyed') return { ok: false, message: 'Bridge is already demolished.' };
    if (f.munitions < 14) return { ok: false, message: 'Requires 14 Ammo for demolition charges.' };
    f.munitions -= 14;
    road.status = 'destroyed';
    road.integrity = 0;
    recomputeLogisticsSupply(state);
    state.logs.unshift({
      id: `log_br_${Date.now()}`,
      turn: state.turn,
      dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
      category: 'combat',
      theaterId: road.theaterId,
      factionId: state.playerFactionId,
      title: `Destroyed ${road.fromName}–${road.toName} bridge`,
      detail: `Downstream armor supply cut until enemy sappers rebuild the crossing.`,
    });
    return { ok: true, message: `Bridge between ${road.fromName} and ${road.toName} demolished!` };
  }

  if (road.status === 'intact') return { ok: false, message: 'Crossing is already intact.' };
  const cost = 25;
  if (f.treasury < cost) return { ok: false, message: `Requires $${cost}M for engineer bridging kit.` };
  f.treasury -= cost;
  road.status = 'intact';
  road.integrity = 100;
  recomputeLogisticsSupply(state);
  return { ok: true, message: `Repaired crossing between ${road.fromName} and ${road.toName}.` };
}

export function stabilizeDistrict(
  state: GameState,
  theaterId: TheaterId,
  name: string
): { ok: boolean; message: string } {
  const f = state.factions[state.playerFactionId];
  const key = `${theaterId}:${name}`;
  if (!state.districtStability) state.districtStability = {};
  const cur = state.districtStability[key] ?? 55;
  if (cur >= 95) return { ok: false, message: `${name} is already stabilized.` };
  if (f.treasury < 20) return { ok: false, message: 'Requires $20M for civil stabilization.' };
  f.treasury -= 20;
  state.districtStability[key] = Math.min(100, cur + 18);
  return { ok: true, message: `${name} stability raised to ${state.districtStability[key]}%.` };
}

// Advance continuous clock hours (day/night cycle, weather shifts, hub stockpile ticks)
export function stepWorldClock(state: GameState, hoursDelta: number): { dayRolled: boolean; weatherChanged: boolean } {
  const prevHours = state.simTimeHours ?? 6.5;
  const nextHours = prevHours + hoursDelta;
  state.simTimeHours = nextHours % 24;
  let dayRolled = false;

  if (nextHours >= 24) {
    dayRolled = true;
    state.currentDay += 1;
    if (state.currentDay > 30) {
      state.currentDay = 1;
      state.currentMonth += 1;
      if (state.currentMonth > 12) {
        state.currentMonth = 1;
        state.currentYear += 1;
      }
    }
  }

  let weatherChanged = false;
  state.weatherHoursLeft = (state.weatherHoursLeft ?? 16) - hoursDelta;
  if (state.weatherHoursLeft <= 0) {
    const roll = Math.random();
    const isArid =
      state.activeTheaterId === 'gaza' ||
      state.activeTheaterId === 'levant' ||
      state.activeTheaterId === 'sahel' ||
      state.activeTheaterId === 'iran_gulf' ||
      state.activeTheaterId === 'syria_iraq';
    const nextWeather: WeatherState =
      roll < 0.56 ? 'clear' : isArid ? 'dust_fog' : 'rain_mud';
    if (nextWeather !== state.weather) {
      state.weather = nextWeather;
      weatherChanged = true;
    }
    state.weatherHoursLeft = 10 + Math.floor(Math.random() * 14);
  }

  // Gently trickle fuel & ammo from depots each day rollover
  if (dayRolled && state.supplyHubs) {
    for (const h of state.supplyHubs) {
      if (!h.disrupted) {
        h.stockpile = Math.min(100, h.stockpile + 2 + h.motorization);
      }
    }
    recomputeLogisticsSupply(state);
  }

  return { dayRolled, weatherChanged };
}
