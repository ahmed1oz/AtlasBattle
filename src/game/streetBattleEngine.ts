import { FactionId, GameState, TerrainType, TheaterId, TimeOfDay, WeatherState } from './types';
import { FACTIONS } from './factions';
import { WEAPONS } from './weapons';
import { areAtWar } from './engine';
import { tacticalAudio } from './audio';
import {
  BattleDoctrine,
  SupportActionId,
  SupportOption,
  getDoctrineSupportOptions,
  getFactionDoctrine,
} from './doctrineSupport';
import { getCommander } from './commanders';
import { getTimeOfDay, getWeatherVisionFactor } from './logistics';

export const WORLD_W = 1440;
export const WORLD_H = 880;
export const NAV_CELL = 20;
export const NAV_W = WORLD_W / NAV_CELL; // 72
export const NAV_H = WORLD_H / NAV_CELL; // 44

export type ObstacleKind = 'building' | 'wall' | 'barrier' | 'mountain' | 'rubble' | 'wreck';
export type GoCodeChannel = 'A' | 'B' | 'C';

export interface GoCodeStep {
  id: string;
  channel: GoCodeChannel;
  kind: 'move' | 'smoke' | 'breach' | 'ied';
  x: number;
  y: number;
}

export interface BattleBridge {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  status: 'intact' | 'damaged' | 'destroyed';
}

export interface HighGroundZone {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  elevMeters: number;
}

export interface RoofProp {
  kind: 'ac' | 'tank' | 'solar' | 'skylight' | 'hatch' | 'sandbag';
  rx: number; // relative 0..1 inside obstacle
  ry: number;
  rw: number;
  rh: number;
}

export interface ObstacleRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: ObstacleKind;
  style?: 'apartment' | 'compound' | 'warehouse' | 'bazaar';
  height: number; // shadow/extrusion depth
  roofColor: string;
  wallColor: string;
  hp: number;
  maxHp: number;
  destructible: boolean;
  blocksLos: boolean;
  coverValue: 'heavy' | 'light' | 'none';
  props: RoofProp[];
  cracks: number; // 0..3 visual damage stages
}

export interface SmokeCloud {
  id: string;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface CaptureZone {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  owner: 'player' | 'enemy' | 'neutral';
  progress: number; // -100 (enemy) .. +100 (player)
}

export type FighterRole =
  | 'rifle'
  | 'mg'
  | 'rpg'
  | 'sniper'
  | 'sapper'
  | 'tank'
  | 'ifv'
  | 'technical'
  | 'rocket_truck'
  | 'drone'
  | 'heli'
  | 'jet';

export interface PlacedIed {
  id: string;
  x: number;
  y: number;
  radius: number;
  armed: boolean;
  detonated: boolean;
  side: 'player' | 'enemy';
}

export interface TunnelHatch {
  id: string;
  label: string;
  x: number;
  y: number;
  side: 'player' | 'enemy';
}

export interface BattleQuip {
  side: 'player' | 'enemy';
  text: string;
  timer: number;
}

export interface BattleEngagementInfo {
  areaName: string;
  theaterId: TheaterId;
  terrain: TerrainType;
  playerUnitIds: string[];
  enemyUnitIds: string[];
  playerFactionId: FactionId;
  enemyFactionId: FactionId;
  initiatedBy: 'player' | 'enemy';
}

export interface BattleUnit {
  id: string;
  sourceUnitId?: string;
  name: string;
  role: FighterRole;
  strengthWeight: number;
  groupNum: 1 | 2 | 3 | 4 | null;
  side: 'player' | 'enemy';
  factionId: FactionId;
  isNonState: boolean;
  kind: 'infantry' | 'militia' | 'tank' | 'ifv' | 'technical' | 'rocket_truck' | 'drone' | 'heli' | 'jet';
  x: number;
  y: number;
  heading: number;
  desiredHeading: number | null;
  hp: number;
  maxHp: number;
  suppression: number; // 0..100
  speed: number;
  range: number;
  visionRange: number;
  fireRate: number;
  fireCooldown: number;
  damage: number;
  armored: boolean;
  coverState: 'none' | 'light' | 'heavy';
  coverNormalX: number;
  coverNormalY: number;
  garrisonedInId: string | null;
  concealed: boolean;
  ambushReady: boolean;
  spotted: boolean;
  lastSeenX: number;
  lastSeenY: number;
  lastSeenAge: number;
  path: Array<{ x: number; y: number }>;
  targetEnemyId: string | null;
  forcedTargetId: string | null;
  stance: 'advance' | 'hold';
  aiTimer: number;
  muzzleFlashTimer: number;
  recoil: number;
  trackTimer: number;
  queuedSteps: GoCodeStep[];
  sapperTargetId: string | null;
  sapperProgress: number; // 0..1
}

export interface BattleProjectile {
  id: string;
  kind: 'bullet' | 'shell' | 'rocket' | 'bomb' | 'smoke_can';
  side: 'player' | 'enemy';
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  damage: number;
  splashRadius: number;
  age: number;
  maxAge: number;
  armoredPen: boolean;
}

export interface BattleFx {
  id: string;
  kind: 'muzzle' | 'explosion' | 'smoke' | 'debris' | 'ring' | 'jet_pass' | 'casing' | 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  maxAge: number;
  color: string;
  angle?: number;
  spin?: number;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  maxAge: number;
}

export interface BattleCrater {
  x: number;
  y: number;
  r: number;
  dark: boolean;
}

export interface TreadMark {
  x: number;
  y: number;
  heading: number;
  alpha: number;
  wide: boolean;
}

export interface StreetBattleState {
  areaName: string;
  theaterId: TheaterId;
  terrain: TerrainType;
  isArid: boolean;
  playerFactionId: FactionId;
  enemyFactionId: FactionId;
  playerUnitIds: string[];
  enemyUnitIds: string[];
  initiatedBy: 'player' | 'enemy';
  doctrine: BattleDoctrine;
  playerIsGuerrilla: boolean;
  phase: 'prep' | 'combat';
  prepIedsLeft: number;
  ieds: PlacedIed[];
  tunnels: TunnelHatch[];
  ambushHold: boolean;
  playerMorale: number;
  enemyMorale: number;
  playerStartCount: number;
  enemyStartCount: number;
  ambushKills: number;
  iedHits: number;
  lastQuip: BattleQuip | null;
  outcomeReason: string;
  supportOptions: SupportOption[];
  supportCooldowns: Record<string, number>;
  elapsed: number;
  paused: boolean;
  speed: 1 | 2;
  obstacles: ObstacleRect[];
  roads: Array<{ x: number; y: number; w: number; h: number; vertical: boolean; main?: boolean }>;
  sidewalks: Array<{ x: number; y: number; w: number; h: number }>;
  crosswalks: Array<{ x: number; y: number; w: number; h: number; vertical: boolean }>;
  trees: Array<{ x: number; y: number; r: number; shade: number }>;
  smokes: SmokeCloud[];
  zones: CaptureZone[];
  units: BattleUnit[];
  selectedUnitIds: string[];
  projectiles: BattleProjectile[];
  fx: BattleFx[];
  floatingTexts: FloatingText[];
  craters: BattleCrater[];
  treads: TreadMark[];
  navBlocked: Uint8Array;
  armorNavBlocked: Uint8Array;
  enemyKills: number;
  playerLosses: number;
  buildingsBreached: number;
  shake: number; // camera trauma 0..1
  killFeed: Array<{ id: string; text: string; color: string; age: number }>;
  outcome: 'ongoing' | 'victory' | 'defeat';
  // Expansion: environment, destructible bridges, high ground & Go-Code planning
  timeOfDay: TimeOfDay;
  weather: WeatherState;
  canalX?: number;
  canalW?: number;
  bridges: BattleBridge[];
  highGrounds: HighGroundZone[];
  goCodeCounts: Record<GoCodeChannel, number>;
  lastGoCodeFlash: { channel: GoCodeChannel; timer: number } | null;
}

export type SupportMode = SupportActionId | 'none' | 'place_ied' | 'go_a' | 'go_b' | 'go_c' | 'sapper';

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makeRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function mapWeaponKind(cat: string, isNonState: boolean, natoSymbol?: string): BattleUnit['kind'] {
  if (isNonState) {
    if (cat === 'infantry' || cat === 'sof' || cat === 'air_defense' || natoSymbol === 'insurgent') return 'militia';
    if (cat === 'artillery' || cat === 'missile' || cat === 'ifv') return 'technical';
    if (cat === 'drone') return 'drone';
    if (cat === 'helicopter') return 'heli';
    if (cat === 'air') return 'jet';
    if (cat === 'armor') return 'tank';
    return 'militia';
  }
  if (natoSymbol === 'insurgent') return 'militia';
  if (cat === 'armor') return 'tank';
  if (cat === 'ifv') return 'ifv';
  if (cat === 'artillery' || cat === 'missile' || cat === 'air_defense' || cat === 'ew') return 'rocket_truck';
  if (cat === 'drone') return 'drone';
  if (cat === 'helicopter') return 'heli';
  if (cat === 'air') return 'jet';
  return 'infantry';
}

export function rebuildNavGrid(battle: StreetBattleState): void {
  const blocked = battle.navBlocked;
  const armorBlocked = battle.armorNavBlocked;
  blocked.fill(0);
  armorBlocked.fill(0);

  // Canal water blocks both foot and armor EXCEPT across intact bridges!
  if (battle.canalX !== undefined && battle.canalW !== undefined) {
    const gx0 = Math.max(0, Math.floor(battle.canalX / NAV_CELL));
    const gx1 = Math.min(NAV_W - 1, Math.floor((battle.canalX + battle.canalW) / NAV_CELL));
    for (let gy = 0; gy < NAV_H; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        blocked[gy * NAV_W + gx] = 1;
        armorBlocked[gy * NAV_W + gx] = 1;
      }
    }
    for (const br of battle.bridges) {
      if (br.status === 'destroyed') continue;
      const bx0 = Math.max(0, Math.floor((br.x - 4) / NAV_CELL));
      const bx1 = Math.min(NAV_W - 1, Math.floor((br.x + br.w + 4) / NAV_CELL));
      const by0 = Math.max(0, Math.floor((br.y + 4) / NAV_CELL));
      const by1 = Math.min(NAV_H - 1, Math.floor((br.y + br.h - 4) / NAV_CELL));
      for (let gy = by0; gy <= by1; gy++) {
        for (let gx = bx0; gx <= bx1; gx++) {
          blocked[gy * NAV_W + gx] = 0;
          armorBlocked[gy * NAV_W + gx] = 0;
        }
      }
    }
  }

  for (const ob of battle.obstacles) {
    if (ob.kind === 'wreck') continue;
    const pad = 4;
    const gx0 = Math.max(0, Math.floor((ob.x - pad) / NAV_CELL));
    const gx1 = Math.min(NAV_W - 1, Math.floor((ob.x + ob.w + pad) / NAV_CELL));
    const gy0 = Math.max(0, Math.floor((ob.y - pad) / NAV_CELL));
    const gy1 = Math.min(NAV_H - 1, Math.floor((ob.y + ob.h + pad) / NAV_CELL));
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        // Rubble blocks ARMOR/VEHICLES physically while infantry can still scramble over it!
        if (ob.kind === 'rubble') {
          armorBlocked[gy * NAV_W + gx] = 1;
        } else {
          blocked[gy * NAV_W + gx] = 1;
          armorBlocked[gy * NAV_W + gx] = 1;
        }
      }
    }
  }
}

function buildNavGrid(obstacles: ObstacleRect[]): Uint8Array {
  const blocked = new Uint8Array(NAV_W * NAV_H);
  for (const ob of obstacles) {
    if (ob.kind === 'rubble' || ob.kind === 'wreck') continue;
    const pad = 4;
    const gx0 = Math.max(0, Math.floor((ob.x - pad) / NAV_CELL));
    const gx1 = Math.min(NAV_W - 1, Math.floor((ob.x + ob.w + pad) / NAV_CELL));
    const gy0 = Math.max(0, Math.floor((ob.y - pad) / NAV_CELL));
    const gy1 = Math.min(NAV_H - 1, Math.floor((ob.y + ob.h + pad) / NAV_CELL));
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        blocked[gy * NAV_W + gx] = 1;
      }
    }
  }
  return blocked;
}

export function pointBlocked(battle: StreetBattleState, x: number, y: number, isArmor = false): boolean {
  if (x < 12 || y < 12 || x > WORLD_W - 12 || y > WORLD_H - 12) return true;
  const gx = Math.max(0, Math.min(NAV_W - 1, Math.floor(x / NAV_CELL)));
  const gy = Math.max(0, Math.min(NAV_H - 1, Math.floor(y / NAV_CELL)));
  return (isArmor ? battle.armorNavBlocked : battle.navBlocked)[gy * NAV_W + gx] === 1;
}

function findNearestFreeCell(blocked: Uint8Array, sx: number, sy: number): [number, number] {
  const startX = Math.max(0, Math.min(NAV_W - 1, Math.floor(sx / NAV_CELL)));
  const startY = Math.max(0, Math.min(NAV_H - 1, Math.floor(sy / NAV_CELL)));
  if (!blocked[startY * NAV_W + startX]) return [startX, startY];
  for (let r = 1; r <= 9; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = startX + dx;
        const ny = startY + dy;
        if (nx >= 0 && ny >= 0 && nx < NAV_W && ny < NAV_H && !blocked[ny * NAV_W + nx]) {
          return [nx, ny];
        }
      }
    }
  }
  return [startX, startY];
}

// A* pathfinding down streets, alleys, and intact bridges (armor routes around rubble!)
export function computeStreetPath(
  battle: StreetBattleState,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  isArmor = false
): Array<{ x: number; y: number }> {
  const grid = isArmor ? battle.armorNavBlocked : battle.navBlocked;
  const [sx, sy] = findNearestFreeCell(grid, fromX, fromY);
  const [tx, ty] = findNearestFreeCell(grid, toX, toY);
  if (sx === tx && sy === ty) return [{ x: tx * NAV_CELL + 10, y: ty * NAV_CELL + 10 }];

  const total = NAV_W * NAV_H;
  const gScore = new Float32Array(total).fill(1e9);
  const fScore = new Float32Array(total).fill(1e9);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const open: number[] = [sy * NAV_W + sx];
  gScore[sy * NAV_W + sx] = 0;
  fScore[sy * NAV_W + sx] = Math.hypot(tx - sx, ty - sy);

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
  ];

  let iters = 0;
  while (open.length > 0 && iters++ < 1200) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestIdx]]) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const cx = cur % NAV_W;
    const cy = Math.floor(cur / NAV_W);
    if (cx === tx && cy === ty) {
      const path: Array<{ x: number; y: number }> = [];
      let p = cur;
      let step = 0;
      while (p !== -1 && step++ < 190) {
        const px = (p % NAV_W) * NAV_CELL + 10;
        const py = Math.floor(p / NAV_W) * NAV_CELL + 10;
        if (step % 2 === 1 || p === ty * NAV_W + tx) path.unshift({ x: px, y: py });
        p = cameFrom[p];
      }
      return path;
    }
    closed[cur] = 1;

    for (const [dx, dy, cost] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= NAV_W || ny >= NAV_H) continue;
      const nIdx = ny * NAV_W + nx;
      if (closed[nIdx] || grid[nIdx]) continue;
      if (dx !== 0 && dy !== 0) {
        if (grid[cy * NAV_W + nx] || grid[ny * NAV_W + cx]) continue;
      }
      const tent = gScore[cur] + cost;
      if (tent < gScore[nIdx]) {
        cameFrom[nIdx] = cur;
        gScore[nIdx] = tent;
        fScore[nIdx] = tent + Math.hypot(tx - nx, ty - ny);
        if (!open.includes(nIdx)) open.push(nIdx);
      }
    }
  }
  return [{ x: tx * NAV_CELL + 10, y: ty * NAV_CELL + 10 }];
}

// Segment vs Smoke cloud check (blocks LOS!)
function segmentHitsSmoke(battle: StreetBattleState, x1: number, y1: number, x2: number, y2: number): boolean {
  if (battle.smokes.length === 0) return false;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return false;
  for (const s of battle.smokes) {
    const t = Math.max(0, Math.min(1, ((s.x - x1) * dx + (s.y - y1) * dy) / lenSq));
    const px = x1 + t * dx;
    const py = y1 + t * dy;
    if (Math.hypot(px - s.x, py - s.y) < s.radius * 0.85) return true;
  }
  return false;
}

// Raycast Line-of-Sight against tall buildings, walls, mountain ridges, AND smoke screens!
export function hasLineOfSight(
  battle: StreetBattleState,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): boolean {
  if (segmentHitsSmoke(battle, x1, y1, x2, y2)) return false;
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(4, Math.ceil(dist / 14));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    for (const ob of battle.obstacles) {
      if (!ob.blocksLos) continue;
      if (px >= ob.x && px <= ob.x + ob.w && py >= ob.y && py <= ob.y + ob.h) {
        return false;
      }
    }
  }
  return true;
}

// Check directional cover near a coordinate (used for CoH-style shield previews & unit defense!)
export function evaluateCoverAt(
  battle: StreetBattleState,
  x: number,
  y: number
): { state: 'none' | 'light' | 'heavy'; nx: number; ny: number } {
  let bestState: 'none' | 'light' | 'heavy' = 'none';
  let bestDist = 30;
  let nx = 0;
  let ny = 0;

  for (const ob of battle.obstacles) {
    if (ob.coverValue === 'none') continue;
    const cx = Math.max(ob.x, Math.min(x, ob.x + ob.w));
    const cy = Math.max(ob.y, Math.min(y, ob.y + ob.h));
    const d = Math.hypot(x - cx, y - cy);
    if (d <= 28) {
      const better =
        (ob.coverValue === 'heavy' && bestState !== 'heavy') ||
        (ob.coverValue === bestState && d < bestDist);
      if (better) {
        bestState = ob.coverValue;
        bestDist = d;
        if (d > 0.5) {
          nx = (cx - x) / d; // points TOWARD the wall/cover obstacle!
          ny = (cy - y) / d;
        }
      }
    }
  }
  return { state: bestState, nx, ny };
}

function getDirectionalDamageMult(
  defender: BattleUnit,
  shooterX: number,
  shooterY: number
): { mult: number; label: 'HEAVY COVER' | 'LIGHT COVER' | 'FLANKED' | null } {
  if (defender.coverState === 'none') return { mult: 1, label: null };
  const dx = shooterX - defender.x;
  const dy = shooterY - defender.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return { mult: 1, label: null };
  const dot = (dx / d) * defender.coverNormalX + (dy / d) * defender.coverNormalY;
  // Shot hits THROUGH the cover wall -> strong protection!
  if (dot > 0.25) {
    return defender.coverState === 'heavy'
      ? { mult: 0.42, label: 'HEAVY COVER' }
      : { mult: 0.65, label: 'LIGHT COVER' };
  }
  // Shot came from the open side / behind cover -> FLANKED!
  if (dot < -0.35) {
    return { mult: 1.28, label: 'FLANKED' };
  }
  return { mult: defender.coverState === 'heavy' ? 0.72 : 0.86, label: null };
}

function pushFloatingText(battle: StreetBattleState, x: number, y: number, text: string, color: string): void {
  battle.floatingTexts.push({
    id: `ft_${Math.random()}`,
    x: x + (Math.random() - 0.5) * 14,
    y: y - 16,
    text,
    color,
    age: 0,
    maxAge: 1.15,
  });
  if (battle.floatingTexts.length > 40) battle.floatingTexts.shift();
}

function pushKillFeed(battle: StreetBattleState, text: string, color: string): void {
  battle.killFeed.unshift({ id: `kf_${Math.random()}`, text, color, age: 0 });
  if (battle.killFeed.length > 4) battle.killFeed.pop();
}

function makeRoofProps(
  rng: () => number,
  w: number,
  h: number,
  style: 'apartment' | 'compound' | 'warehouse' | 'bazaar'
): RoofProp[] {
  const props: RoofProp[] = [];
  if (w < 38 || h < 34) return props;
  if (style === 'warehouse') {
    props.push({ kind: 'skylight', rx: 0.14, ry: 0.2, rw: 0.3, rh: 0.22 });
    props.push({ kind: 'skylight', rx: 0.56, ry: 0.2, rw: 0.3, rh: 0.22 });
    props.push({ kind: 'ac', rx: 0.22, ry: 0.64, rw: 0.14, rh: 0.16 });
  } else if (style === 'apartment') {
    props.push({ kind: 'ac', rx: 0.16, ry: 0.18, rw: 0.15, rh: 0.18 });
    props.push({ kind: 'ac', rx: 0.36, ry: 0.18, rw: 0.13, rh: 0.16 });
    props.push({ kind: 'tank', rx: 0.68, ry: 0.2, rw: 0.16, rh: 0.18 });
    if (rng() < 0.6) props.push({ kind: 'solar', rx: 0.18, ry: 0.56, rw: 0.38, rh: 0.24 });
    props.push({ kind: 'hatch', rx: 0.68, ry: 0.58, rw: 0.14, rh: 0.18 });
  } else {
    props.push({ kind: 'tank', rx: 0.18, ry: 0.22, rw: 0.16, rh: 0.2 });
    props.push({ kind: 'hatch', rx: 0.58, ry: 0.52, rw: 0.2, rh: 0.22 });
    if (rng() < 0.5) props.push({ kind: 'ac', rx: 0.62, ry: 0.18, rw: 0.18, rh: 0.18 });
  }
  return props;
}

function damageObstaclesInBlast(
  battle: StreetBattleState,
  x: number,
  y: number,
  radius: number,
  dmg: number
): void {
  let navDirty = false;
  for (const ob of battle.obstacles) {
    if (!ob.destructible || ob.kind === 'rubble') continue;
    const cx = Math.max(ob.x, Math.min(x, ob.x + ob.w));
    const cy = Math.max(ob.y, Math.min(y, ob.y + ob.h));
    const d = Math.hypot(x - cx, y - cy);
    if (d <= radius + 14) {
      const falloff = Math.max(0.35, 1 - d / (radius + 26));
      ob.hp -= dmg * falloff;
      const pct = ob.hp / ob.maxHp;
      ob.cracks = pct < 0.35 ? 3 : pct < 0.65 ? 2 : pct < 0.9 ? 1 : 0;

      // Spawn concrete debris chunks!
      for (let i = 0; i < 6; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 120;
        battle.fx.push({
          id: `db_${Math.random()}`,
          kind: 'debris',
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          radius: 2.5 + Math.random() * 3.5,
          age: 0,
          maxAge: 0.65 + Math.random() * 0.4,
          color: battle.isArid ? '#B5A184' : '#7E827B',
          angle: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 9,
        });
      }

      if (ob.hp <= 0) {
        // BREACHED! Convert building/wall into passable rubble cover!
        ob.kind = 'rubble';
        ob.blocksLos = false;
        ob.coverValue = 'light';
        ob.height = 3;
        ob.props = [];
        ob.destructible = false;
        ob.roofColor = battle.isArid ? '#766A56' : '#53564F';
        battle.buildingsBreached += 1;
        navDirty = true;
        pushFloatingText(battle, ob.x + ob.w / 2, ob.y + ob.h / 2, 'BREACHED!', '#FFE08E');
        pushKillFeed(battle, 'Structure breached into rubble cover', '#EBA346');
      }
    }
  }
  // Damage destructible bridges inside blast!
  for (const br of battle.bridges) {
    if (br.status === 'destroyed') continue;
    const cx = Math.max(br.x, Math.min(x, br.x + br.w));
    const cy = Math.max(br.y, Math.min(y, br.y + br.h));
    if (Math.hypot(x - cx, y - cy) <= radius + 16) {
      br.hp -= dmg * 1.1;
      br.status = br.hp <= 0 ? 'destroyed' : br.hp < br.maxHp * 0.65 ? 'damaged' : 'intact';
      if (br.hp <= 0) {
        br.hp = 0;
        navDirty = true;
        pushFloatingText(battle, br.x + br.w / 2, br.y + br.h / 2, 'BRIDGE DOWN!', '#FF8A5C');
        pushKillFeed(battle, `${br.label} collapsed — armor blocked!`, '#FF8A5C');
      }
    }
  }

  if (navDirty) {
    rebuildNavGrid(battle);
  }
}

export function previewUnitParticipants(
  strength: number,
  category: string,
  isNonState: boolean
): { total: number; label: string } {
  const frac = Math.max(0.2, Math.min(1, strength / 100));
  if (category === 'armor' || category === 'ifv') {
    const vehicles = Math.max(1, Math.round(2 * frac));
    const escorts = Math.max(2, Math.round(4 * frac));
    return {
      total: vehicles + escorts,
      label: `${vehicles} ${category === 'armor' ? 'Tank' : 'IFV'}${vehicles > 1 ? 's' : ''} + ${escorts} escort fighters`,
    };
  }
  if (category === 'artillery' || category === 'missile') {
    const launchers = Math.max(1, Math.round(2 * frac));
    const crew = Math.max(2, Math.round(3 * frac));
    return {
      total: launchers + crew,
      label: `${launchers} ${isNonState ? 'Rocket Pickup' : 'MLRS Truck'}${launchers > 1 ? 's' : ''} + ${crew} guards`,
    };
  }
  if (category === 'air' || category === 'helicopter' || category === 'drone') {
    const craft = Math.max(1, Math.round(2 * frac));
    const escorts = Math.max(2, Math.round(4 * frac));
    return {
      total: craft + escorts,
      label: `${craft} ${category === 'helicopter' ? 'Heli' : category === 'drone' ? 'Drone' : 'Aircraft'} + ${escorts} ground team`,
    };
  }
  const fighters = Math.max(4, Math.round(10 * frac));
  return {
    total: fighters,
    label: `${fighters} individual ${isNonState ? 'guerrilla fighters' : 'soldiers'}`,
  };
}

export function pushBattleQuip(battle: StreetBattleState, side: 'player' | 'enemy', kind: 'engage' | 'prep' | 'ambush' | 'ied' | 'moraleBreak' | 'victory' | 'retreat'): void {
  const fid = side === 'player' ? battle.playerFactionId : battle.enemyFactionId;
  const cmdr = getCommander(fid);
  battle.lastQuip = {
    side,
    text: cmdr.quips[kind],
    timer: 5.5,
  };
}

export function createStreetBattle(
  state: GameState,
  engagement: BattleEngagementInfo
): StreetBattleState {
  const { areaName, theaterId, terrain, playerUnitIds, enemyUnitIds, playerFactionId, enemyFactionId, initiatedBy } = engagement;
  const rng = makeRng(hashSeed(`${areaName}_${theaterId}_${state.turn}_${playerUnitIds.join(',')}_${enemyUnitIds.join(',')}`));
  const isArid =
    theaterId === 'gaza' ||
    theaterId === 'levant' ||
    theaterId === 'iran_gulf' ||
    theaterId === 'sahel' ||
    theaterId === 'syria_iraq' ||
    theaterId === 'red_sea_sudan';

  const obstacles: ObstacleRect[] = [];
  const roads: StreetBattleState['roads'] = [];
  const sidewalks: StreetBattleState['sidewalks'] = [];
  const crosswalks: StreetBattleState['crosswalks'] = [];
  const trees: StreetBattleState['trees'] = [];
  let obCounter = 0;

  if (terrain === 'mountain') {
    // Mountain ridge valley highway with tactical choke points & boulder cover
    roads.push({ x: 0, y: 392, w: WORLD_W, h: 96, vertical: false, main: true });
    roads.push({ x: 676, y: 0, w: 82, h: WORLD_H, vertical: true });
    for (let i = 0; i < 16; i++) {
      const mx = 180 + rng() * (WORLD_W - 360);
      const my = rng() < 0.5 ? 28 + rng() * 255 : 530 + rng() * 230;
      const w = 100 + rng() * 110;
      const h = 76 + rng() * 82;
      obstacles.push({
        id: `ob_${obCounter++}`,
        x: mx,
        y: my,
        w,
        h,
        kind: 'mountain',
        height: 20,
        roofColor: isArid ? '#7B6D57' : '#535C4D',
        wallColor: isArid ? '#524738' : '#333930',
        hp: 9999,
        maxHp: 9999,
        destructible: false,
        blocksLos: true,
        coverValue: 'heavy',
        props: [],
        cracks: 0,
      });
    }
    // Concrete highway barriers in the pass
    [
      [420, 408], [590, 456], [850, 412], [1040, 454],
    ].forEach(([bx, by]) => {
      obstacles.push({
        id: `ob_${obCounter++}`,
        x: bx,
        y: by,
        w: 44,
        h: 12,
        kind: 'barrier',
        height: 5,
        roofColor: '#9C9A90',
        wallColor: '#66645E',
        hp: 90,
        maxHp: 90,
        destructible: true,
        blocksLos: false,
        coverValue: 'light',
        props: [],
        cracks: 0,
      });
    });
  } else {
    // Rich city avenue + cross-street urban grid (Door Kickers 2 / CoH readability!)
    const hStreets = [180, 404, 646];
    const vStreets = [265, 588, 902, 1180];

    hStreets.forEach((sy, idx) => {
      const h = idx === 1 ? 74 : 62;
      roads.push({ x: 0, y: sy, w: WORLD_W, h, vertical: false, main: idx === 1 });
      sidewalks.push({ x: 0, y: sy - 10, w: WORLD_W, h: 10 });
      sidewalks.push({ x: 0, y: sy + h, w: WORLD_W, h: 10 });
    });
    vStreets.forEach((sx, idx) => {
      const w = idx === 1 || idx === 2 ? 68 : 58;
      roads.push({ x: sx, y: 0, w, h: WORLD_H, vertical: true, main: idx === 1 });
      sidewalks.push({ x: sx - 10, y: 0, w: 10, h: WORLD_H });
      sidewalks.push({ x: sx + w, y: 0, w: 10, h: WORLD_H });
    });

    // Crosswalk zebra stripes at major intersections
    hStreets.forEach((sy, hi) => {
      const rh = hi === 1 ? 74 : 62;
      vStreets.forEach((sx, vi) => {
        const rw = vi === 1 || vi === 2 ? 68 : 58;
        crosswalks.push({ x: sx - 18, y: sy + 6, w: 14, h: rh - 12, vertical: false });
        crosswalks.push({ x: sx + rw + 4, y: sy + 6, w: 14, h: rh - 12, vertical: false });
        crosswalks.push({ x: sx + 6, y: sy - 18, w: rw - 12, h: 14, vertical: true });
        crosswalks.push({ x: sx + 6, y: sy + rh + 4, w: rw - 12, h: 14, vertical: true });
      });
    });

    // City blocks inside sidewalks
    const yRanges: Array<[number, number]> = [
      [26, 162],
      [260, 386],
      [496, 628],
      [726, 856],
    ];
    const xRanges: Array<[number, number]> = [
      [152, 248],
      [340, 570],
      [672, 884],
      [986, 1162],
      [1254, 1408],
    ];

    for (let ri = 0; ri < yRanges.length; ri++) {
      for (let ci = 0; ci < xRanges.length; ci++) {
        const [y0, y1] = yRanges[ri];
        const [x0, x1] = xRanges[ci];
        const bw = x1 - x0;
        const bh = y1 - y0;
        // Leave central square open as tactical plaza!
        if (ri === 1 && ci === 2) continue;

        const style: 'apartment' | 'compound' | 'warehouse' | 'bazaar' =
          rng() < 0.42 ? 'apartment' : rng() < 0.72 ? 'compound' : 'warehouse';
        const palette = isArid
          ? [
              ['#A8977D', '#6E614E'],
              ['#9A886D', '#625542'],
              ['#B09E82', '#70624D'],
            ]
          : [
              ['#6E736D', '#434742'],
              ['#636863', '#3A3E39'],
              ['#797D75', '#4B4E49'],
            ];

        if (bw > 150 && rng() < 0.8) {
          // Two separated multi-story buildings with a tight flanking alleyway!
          const split = Math.floor(bw * (0.44 + rng() * 0.14));
          const [rc1, wc1] = palette[Math.floor(rng() * palette.length)];
          const [rc2, wc2] = palette[Math.floor(rng() * palette.length)];
          const w1 = split - 14;
          const h1 = bh - (rng() < 0.35 ? 18 : 0);
          obstacles.push({
            id: `ob_${obCounter++}`,
            x: x0,
            y: y0,
            w: w1,
            h: h1,
            kind: 'building',
            style,
            height: 12 + Math.floor(rng() * 12),
            roofColor: rc1,
            wallColor: wc1,
            hp: 165,
            maxHp: 165,
            destructible: true,
            blocksLos: true,
            coverValue: 'heavy',
            props: makeRoofProps(rng, w1, h1, style),
            cracks: 0,
          });
          const x2 = x0 + split + 14;
          const w2 = bw - split - 14;
          const h2 = bh - 12;
          const isRubble = rng() < 0.16;
          obstacles.push({
            id: `ob_${obCounter++}`,
            x: x2,
            y: y0 + (rng() < 0.35 ? 12 : 0),
            w: w2,
            h: h2,
            kind: isRubble ? 'rubble' : 'building',
            style,
            height: isRubble ? 3 : 10 + Math.floor(rng() * 14),
            roofColor: isRubble ? (isArid ? '#736652' : '#52564F') : rc2,
            wallColor: wc2,
            hp: isRubble ? 9999 : 145,
            maxHp: isRubble ? 9999 : 145,
            destructible: !isRubble,
            blocksLos: !isRubble,
            coverValue: isRubble ? 'light' : 'heavy',
            props: isRubble ? [] : makeRoofProps(rng, w2, h2, style),
            cracks: 0,
          });
        } else if (rng() < 0.72) {
          const [rc, wc] = palette[Math.floor(rng() * palette.length)];
          obstacles.push({
            id: `ob_${obCounter++}`,
            x: x0 + 6,
            y: y0 + 6,
            w: bw - 12,
            h: bh - 12,
            kind: 'building',
            style,
            height: 11 + Math.floor(rng() * 11),
            roofColor: rc,
            wallColor: wc,
            hp: 150,
            maxHp: 150,
            destructible: true,
            blocksLos: true,
            coverValue: 'heavy',
            props: makeRoofProps(rng, bw - 12, bh - 12, style),
            cracks: 0,
          });
        } else {
          // Fortified courtyard with concrete blast wall + rubble!
          obstacles.push({
            id: `ob_${obCounter++}`,
            x: x0 + 10,
            y: y0 + bh * 0.44,
            w: bw - 20,
            h: 14,
            kind: 'wall',
            height: 6,
            roofColor: isArid ? '#AC9E84' : '#7A8079',
            wallColor: isArid ? '#6D624F' : '#4C504B',
            hp: 85,
            maxHp: 85,
            destructible: true,
            blocksLos: false,
            coverValue: 'heavy',
            props: [],
            cracks: 0,
          });
          obstacles.push({
            id: `ob_${obCounter++}`,
            x: x0 + 22,
            y: y0 + 14,
            w: Math.min(54, bw * 0.45),
            h: 30,
            kind: 'rubble',
            height: 3,
            roofColor: isArid ? '#736752' : '#535750',
            wallColor: '#3E3A33',
            hp: 9999,
            maxHp: 9999,
            destructible: false,
            blocksLos: false,
            coverValue: 'light',
            props: [],
            cracks: 0,
          });
        }
      }
    }

    // Street-level Jersey barriers, sandbags & wrecked vehicles for exciting urban firefights!
    const streetProps: Array<{ x: number; y: number; w: number; h: number; kind: 'barrier' | 'wreck' }> = [
      { x: 420, y: 416, w: 46, h: 12, kind: 'barrier' },
      { x: 525, y: 454, w: 42, h: 12, kind: 'barrier' },
      { x: 745, y: 315, w: 46, h: 14, kind: 'barrier' },
      { x: 745, y: 355, w: 38, h: 18, kind: 'wreck' },
      { x: 842, y: 446, w: 46, h: 12, kind: 'barrier' },
      { x: 448, y: 196, w: 38, h: 18, kind: 'wreck' },
      { x: 948, y: 662, w: 38, h: 18, kind: 'wreck' },
      { x: 646, y: 658, w: 46, h: 12, kind: 'barrier' },
    ];
    streetProps.forEach((p) => {
      obstacles.push({
        id: `ob_${obCounter++}`,
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        kind: p.kind,
        height: 5,
        roofColor: p.kind === 'wreck' ? '#4C4A46' : '#A4A096',
        wallColor: '#363532',
        hp: p.kind === 'wreck' ? 120 : 80,
        maxHp: p.kind === 'wreck' ? 120 : 80,
        destructible: true,
        blocksLos: false,
        coverValue: 'light',
        props: [],
        cracks: 0,
      });
    });
  }

  // Olive/pine trees in courtyards & road margins
  for (let i = 0; i < 36; i++) {
    const tx = 40 + rng() * (WORLD_W - 80);
    const ty = 26 + rng() * (WORLD_H - 52);
    const onRoad = roads.some((r) => tx >= r.x - 6 && tx <= r.x + r.w + 6 && ty >= r.y - 6 && ty <= r.y + r.h + 6);
    const onOb = obstacles.some((o) => tx >= o.x - 10 && tx <= o.x + o.w + 10 && ty >= o.y - 10 && ty <= o.y + o.h + 10);
    if (!onRoad && !onOb) {
      trees.push({ x: tx, y: ty, r: 9 + rng() * 10, shade: rng() });
    }
  }

  const navBlocked = buildNavGrid(obstacles);

  const zones: CaptureZone[] = [
    { id: 'z_north', label: 'NORTH AVENUE', x: 622, y: 211, radius: 56, owner: 'neutral', progress: 0 },
    { id: 'z_center', label: `${areaName.toUpperCase()} PLAZA`, x: 778, y: 345, radius: 64, owner: 'enemy', progress: -45 },
    { id: 'z_south', label: 'SOUTH CROSSING', x: 622, y: 677, radius: 56, owner: 'neutral', progress: 0 },
  ];

  // Spawn ONLY the units concerned in this specific engagement — NEVER pull units from other nodes!
  const playerUnits = state.units.filter((u) => playerUnitIds.includes(u.id) && u.strength > 0);
  const enemyUnits = state.units.filter((u) => enemyUnitIds.includes(u.id) && u.strength > 0);

  const doctrine = getFactionDoctrine(playerFactionId);
  const playerIsGuerrilla = doctrine === 'resistance_guerrilla' || doctrine === 'hybrid_proxy';

  const units: BattleUnit[] = [];
  let seq = 0;

  const pushFighter = (
    name: string,
    role: FighterRole,
    side: 'player' | 'enemy',
    factionId: FactionId,
    kind: BattleUnit['kind'],
    sx: number,
    sy: number,
    hp: number,
    armored: boolean,
    sourceUnitId: string | undefined,
    strengthWeight: number,
    groupNum: 1 | 2 | 3 | 4 | null,
    concealed: boolean
  ) => {
    const [gx, gy] = findNearestFreeCell(navBlocked, sx, sy);
    const x = gx * NAV_CELL + 10 + (rng() - 0.5) * 6;
    const y = gy * NAV_CELL + 10 + (rng() - 0.5) * 6;
    const fDef = FACTIONS[factionId];
    const isNonState = Boolean(fDef?.isNonState);
    const isLight = kind === 'infantry' || kind === 'militia';
    const isAir = kind === 'jet' || kind === 'heli' || kind === 'drone';
    const isRanged = kind === 'rocket_truck' || kind === 'drone';

    let range = isLight ? 185 : kind === 'technical' ? 245 : kind === 'tank' || kind === 'ifv' ? 275 : isRanged ? 405 : 300;
    let damage = kind === 'tank' ? 21 : kind === 'rocket_truck' || kind === 'jet' ? 22 : kind === 'heli' || kind === 'drone' ? 12 : kind === 'ifv' || kind === 'technical' ? 11 : 6;
    let fireRate = isLight ? 0.62 : kind === 'ifv' || kind === 'technical' ? 0.68 : kind === 'tank' ? 2.0 : kind === 'heli' ? 0.78 : 2.35;
    let speed = kind === 'jet' ? 145 : kind === 'drone' ? 118 : kind === 'heli' ? 105 : kind === 'technical' ? 88 : kind === 'tank' || kind === 'ifv' ? 68 : kind === 'rocket_truck' ? 58 : isNonState ? 64 : 56;

    // Distinct individual fighter roles (RPG anti-armor, sniper, MG suppression, rifleman, sapper!)
    if (role === 'rpg') {
      range = 220;
      damage = 24;
      fireRate = 2.15;
    } else if (role === 'sniper') {
      range = 335;
      damage = 16;
      fireRate = 1.65;
    } else if (role === 'mg') {
      range = 235;
      damage = 5;
      fireRate = 0.34;
    } else if (role === 'sapper') {
      range = 170;
      damage = 12;
      fireRate = 0.9;
    }

    units.push({
      id: `bu_${side[0]}_${seq++}`,
      sourceUnitId,
      name,
      role,
      strengthWeight,
      groupNum,
      side,
      factionId,
      isNonState,
      kind,
      x,
      y,
      heading: side === 'player' ? 0 : Math.PI,
      desiredHeading: null,
      hp: Math.max(25, Math.min(100, hp)),
      maxHp: 100,
      suppression: 0,
      speed,
      range,
      visionRange: isAir ? 440 : kind === 'tank' || kind === 'ifv' || kind === 'technical' ? 305 : role === 'sniper' ? 360 : 280,
      fireRate,
      fireCooldown: rng() * 0.45,
      damage,
      armored,
      coverState: 'none',
      coverNormalX: 0,
      coverNormalY: 0,
      garrisonedInId: null,
      concealed,
      ambushReady: concealed,
      spotted: side === 'player',
      lastSeenX: x,
      lastSeenY: y,
      lastSeenAge: 0,
      path: [],
      targetEnemyId: null,
      forcedTargetId: null,
      stance: 'advance',
      aiTimer: 0.6 + rng() * 1.1,
      muzzleFlashTimer: 0,
      recoil: 0,
      trackTimer: 0,
      queuedSteps: [],
      sapperTargetId: null,
      sapperProgress: 0,
    });
  };

  // Helper: unpack one campaign unit into realistic individual fighters / vehicles
  const spawnSquadFromCampaignUnit = (
    u: GameState['units'][number],
    side: 'player' | 'enemy',
    baseX: number,
    baseY: number,
    unitIdx: number
  ) => {
    const w = WEAPONS[u.weaponId];
    if (!w) return;
    const isNonState = Boolean(FACTIONS[u.factionId]?.isNonState);
    const frac = Math.max(0.25, Math.min(1, u.strength / 100));
    const concealedStart = side === 'player' && playerIsGuerrilla;
    const grp = ((unitIdx % 4) + 1) as 1 | 2 | 3 | 4;

    if (w.category === 'armor' || w.category === 'ifv') {
      const vehicles = Math.max(1, Math.round(2 * frac));
      const escorts = Math.max(2, Math.round(4 * frac));
      const total = vehicles + escorts;
      const wt = 1 / total;
      for (let v = 0; v < vehicles; v++) {
        pushFighter(
          `${w.shortName} #${v + 1}`,
          w.category === 'armor' ? 'tank' : 'ifv',
          side,
          u.factionId,
          isNonState && w.category === 'ifv' ? 'technical' : w.category === 'armor' ? 'tank' : 'ifv',
          baseX,
          baseY + (v - (vehicles - 1) / 2) * 56,
          u.strength,
          w.armored,
          u.id,
          wt * 1.6,
          grp,
          false
        );
      }
      for (let i = 0; i < escorts; i++) {
        const role: FighterRole = i === 0 ? 'rpg' : i === 1 ? 'mg' : 'rifle';
        pushFighter(
          isNonState ? `Escort ${role.toUpperCase()}` : `Trooper ${role.toUpperCase()}`,
          role,
          side,
          u.factionId,
          isNonState ? 'militia' : 'infantry',
          baseX + (side === 'player' ? 38 : -38),
          baseY + (i - (escorts - 1) / 2) * 32,
          u.strength,
          false,
          u.id,
          wt * 0.65,
          grp,
          concealedStart
        );
      }
      return;
    }

    if (w.category === 'artillery' || w.category === 'missile') {
      const launchers = Math.max(1, Math.round(2 * frac));
      const crew = Math.max(2, Math.round(3 * frac));
      const total = launchers + crew;
      const wt = 1 / total;
      for (let v = 0; v < launchers; v++) {
        pushFighter(
          isNonState ? `Rocket Pickup #${v + 1}` : `MLRS Truck #${v + 1}`,
          isNonState ? 'technical' : 'rocket_truck',
          side,
          u.factionId,
          isNonState ? 'technical' : 'rocket_truck',
          baseX,
          baseY + (v - (launchers - 1) / 2) * 56,
          u.strength,
          false,
          u.id,
          wt * 1.4,
          grp,
          false
        );
      }
      for (let i = 0; i < crew; i++) {
        const role: FighterRole = i === 0 ? 'rpg' : 'rifle';
        pushFighter(
          isNonState ? `Guard ${i + 1}` : `Crew ${i + 1}`,
          role,
          side,
          u.factionId,
          isNonState ? 'militia' : 'infantry',
          baseX + (side === 'player' ? 34 : -34),
          baseY + (i - (crew - 1) / 2) * 30,
          u.strength,
          false,
          u.id,
          wt * 0.7,
          grp,
          concealedStart
        );
      }
      return;
    }

    // Infantry / SOF / Militia -> unpack into 6 to 10 REAL individual fighters!
    const count = Math.max(5, Math.round(10 * frac));
    const roleCycle: FighterRole[] = isNonState
      ? ['rpg', 'rifle', 'mg', 'sniper', 'sapper', 'rpg', 'rifle', 'rifle', 'mg', 'sniper']
      : ['rifle', 'mg', 'rpg', 'rifle', 'sniper', 'rifle', 'mg', 'sapper', 'rifle', 'rifle'];
    const wt = 1 / count;
    for (let i = 0; i < count; i++) {
      const role = roleCycle[i % roleCycle.length];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ox = (side === 'player' ? 1 : -1) * col * 30;
      const oy = (row - Math.floor(count / 4)) * 28;
      const roleTitle =
        role === 'rpg'
          ? isNonState
            ? 'RPG Hunter'
            : 'AT Specialist'
          : role === 'sniper'
            ? 'Marksman'
            : role === 'mg'
              ? isNonState
                ? 'PKM Gunner'
                : 'MG Gunner'
              : role === 'sapper'
                ? 'Sapper'
                : isNonState
                  ? 'Fighter'
                  : 'Rifleman';
      pushFighter(
        `${roleTitle} ${i + 1}`,
        role,
        side,
        u.factionId,
        isNonState ? 'militia' : 'infantry',
        baseX + ox,
        baseY + oy,
        Math.min(100, 72 + u.strength * 0.28),
        false,
        u.id,
        wt,
        grp,
        concealedStart
      );
    }
  };

  // Guerrillas start closer to the central blocks ready to ambush & garrison houses!
  playerUnits.forEach((u, i) => {
    const sy = [235, 440, 650][i % 3];
    const sx = playerIsGuerrilla ? 465 + (i % 2) * 140 : 120 + (i % 2) * 65;
    spawnSquadFromCampaignUnit(u, 'player', sx, sy, i);
  });

  enemyUnits.forEach((u, i) => {
    const sy = [235, 440, 650][i % 3];
    const sx = playerIsGuerrilla ? WORLD_W - 140 - (i % 2) * 55 : WORLD_W - 190 - (i % 2) * 90;
    spawnSquadFromCampaignUnit(u, 'enemy', sx, sy, i);
  });

  // Safety fallback ONLY if somehow an empty unit id list was passed
  if (!units.some((u) => u.side === 'player')) {
    for (let i = 0; i < 6; i++) {
      pushFighter(
        playerIsGuerrilla ? `Fighter ${i + 1}` : `Rifleman ${i + 1}`,
        i === 0 ? 'rpg' : i === 2 ? 'mg' : i === 4 ? 'sniper' : 'rifle',
        'player',
        playerFactionId,
        playerIsGuerrilla ? 'militia' : 'infantry',
        playerIsGuerrilla ? 520 : 120,
        360 + i * 28,
        100,
        false,
        undefined,
        1 / 6,
        1,
        playerIsGuerrilla
      );
    }
  }
  if (!units.some((u) => u.side === 'enemy')) {
    const eNonState = Boolean(FACTIONS[enemyFactionId]?.isNonState);
    for (let i = 0; i < 6; i++) {
      pushFighter(
        eNonState ? `Defender ${i + 1}` : `Soldiers ${i + 1}`,
        i === 0 ? 'rpg' : i === 2 ? 'mg' : 'rifle',
        'enemy',
        enemyFactionId,
        eNonState ? 'militia' : 'infantry',
        WORLD_W - 160,
        360 + i * 28,
        100,
        false,
        undefined,
        1 / 6,
        1,
        false
      );
    }
  }

  // Linked subterranean tunnel hatches across the city block (guerrillas can duck & teleport stealthily!)
  const tunnelCoords: Array<{ label: string; x: number; y: number }> = [
    { label: 'ALPHA SHAFT', x: 356, y: 315 },
    { label: 'PLAZA SHAFT', x: 760, y: 392 },
    { label: 'SOUTH SHAFT', x: 640, y: 718 },
  ];
  const tunnels: TunnelHatch[] = playerIsGuerrilla
    ? tunnelCoords.map((tc, idx) => {
        const [gx, gy] = findNearestFreeCell(navBlocked, tc.x, tc.y);
        return {
          id: `tun_${idx}`,
          label: tc.label,
          x: gx * NAV_CELL + 10,
          y: gy * NAV_CELL + 10,
          side: 'player',
        };
      })
    : [];

  const supportOptions = getDoctrineSupportOptions(playerFactionId);
  const playerStartCount = units.filter((u) => u.side === 'player').length;
  const enemyStartCount = units.filter((u) => u.side === 'enemy').length;
  const pCmdr = getCommander(playerFactionId);

  // Add tactical canal + 3 destructible bridges across the right-center approach for city maps!
  const isCityMap = terrain !== 'mountain';
  const canalX = isCityMap ? 902 : undefined;
  const canalW = isCityMap ? 68 : undefined;
  const bridges: BattleBridge[] = isCityMap
    ? [
        { id: 'br_north', label: 'NORTH BRIDGE', x: 896, y: 178, w: 80, h: 66, hp: 160, maxHp: 160, status: 'intact' },
        { id: 'br_main', label: 'CENTRAL BRIDGE', x: 896, y: 402, w: 80, h: 78, hp: 180, maxHp: 180, status: 'intact' },
        { id: 'br_south', label: 'SOUTH BRIDGE', x: 896, y: 644, w: 80, h: 66, hp: 160, maxHp: 160, status: 'intact' },
      ]
    : [];

  const highGrounds: HighGroundZone[] =
    terrain === 'mountain'
      ? [
          { id: 'hg_1', label: 'OVERLOOK +34m', x: 520, y: 270, radius: 95, elevMeters: 34 },
          { id: 'hg_2', label: 'RIDGE +42m', x: 930, y: 580, radius: 105, elevMeters: 42 },
        ]
      : [
          { id: 'hg_1', label: 'ROOFTOP +22m', x: 455, y: 325, radius: 74, elevMeters: 22 },
          { id: 'hg_2', label: 'WATER TOWER +28m', x: 1075, y: 560, radius: 76, elevMeters: 28 },
        ];

  const tod = getTimeOfDay(state.simTimeHours ?? 10);
  const weather: WeatherState = state.weather ?? 'clear';

  const battle: StreetBattleState = {
    areaName,
    theaterId,
    terrain,
    isArid,
    playerFactionId,
    enemyFactionId,
    playerUnitIds,
    enemyUnitIds,
    initiatedBy,
    doctrine,
    playerIsGuerrilla,
    phase: playerIsGuerrilla ? 'prep' : 'combat',
    prepIedsLeft: playerIsGuerrilla ? 3 : 0,
    ieds: [],
    tunnels,
    ambushHold: playerIsGuerrilla,
    playerMorale: playerIsGuerrilla ? 100 : 95,
    enemyMorale: 100,
    playerStartCount,
    enemyStartCount,
    ambushKills: 0,
    iedHits: 0,
    lastQuip: {
      side: 'player',
      text: playerIsGuerrilla ? pCmdr.quips.prep : pCmdr.quips.engage,
      timer: 6.5,
    },
    outcomeReason: '',
    supportOptions,
    supportCooldowns: {},
    elapsed: 0,
    paused: false,
    speed: 1,
    obstacles,
    roads,
    sidewalks,
    crosswalks,
    trees,
    smokes: [],
    zones,
    units,
    selectedUnitIds: units.filter((u) => u.side === 'player').map((u) => u.id),
    projectiles: [],
    fx: [],
    floatingTexts: [],
    craters: [],
    treads: [],
    navBlocked,
    armorNavBlocked: new Uint8Array(NAV_W * NAV_H),
    enemyKills: 0,
    playerLosses: 0,
    buildingsBreached: 0,
    shake: 0,
    killFeed: [],
    outcome: 'ongoing',
    timeOfDay: tod,
    weather,
    canalX,
    canalW,
    bridges,
    highGrounds,
    goCodeCounts: { A: 0, B: 0, C: 0 },
    lastGoCodeFlash: null,
  };
  rebuildNavGrid(battle);
  return battle;
}

// ---------- Guerrilla Asymmetric Warfare Actions ----------

export function placeBattleIed(battle: StreetBattleState, x: number, y: number): boolean {
  if (!battle.playerIsGuerrilla || battle.prepIedsLeft <= 0) return false;
  if (x < 60 || y < 50 || x > WORLD_W - 60 || y > WORLD_H - 50) return false;
  battle.ieds.push({
    id: `ied_${Date.now()}_${Math.random()}`,
    x,
    y,
    radius: 78,
    armed: true,
    detonated: false,
    side: 'player',
  });
  battle.prepIedsLeft -= 1;
  tacticalAudio.playClick();
  pushFloatingText(battle, x, y, 'IED ARMED', '#FF9E44');
  pushKillFeed(battle, `Buried IED placed (${battle.prepIedsLeft} left)`, '#FF9E44');
  return true;
}

export function triggerIedBlast(battle: StreetBattleState, ied: PlacedIed): void {
  if (ied.detonated) return;
  ied.detonated = true;
  ied.armed = false;
  battle.iedHits += 1;
  battle.shake = Math.min(1, battle.shake + 0.85);
  tacticalAudio.playExplosion();
  battle.craters.push({ x: ied.x, y: ied.y, r: 24, dark: true });
  battle.fx.push({
    id: `ied_ex_${Math.random()}`,
    kind: 'explosion',
    x: ied.x,
    y: ied.y,
    vx: 0,
    vy: 0,
    radius: ied.radius * 1.1,
    age: 0,
    maxAge: 0.65,
    color: '#FF9838',
  });
  battle.fx.push({
    id: `ied_rn_${Math.random()}`,
    kind: 'ring',
    x: ied.x,
    y: ied.y,
    vx: 0,
    vy: 0,
    radius: ied.radius * 1.65,
    age: 0,
    maxAge: 0.45,
    color: '#FFE09E',
  });
  damageObstaclesInBlast(battle, ied.x, ied.y, ied.radius, 80);

  let hitAny = false;
  for (const u of battle.units) {
    if (u.hp <= 0 || u.side !== 'enemy') continue;
    const d = Math.hypot(u.x - ied.x, u.y - ied.y);
    if (d <= ied.radius + 26) {
      hitAny = true;
      const dmg = Math.round(u.armored ? 64 : 88);
      u.hp = Math.max(0, u.hp - dmg);
      u.suppression = 100;
      battle.enemyMorale = Math.max(0, battle.enemyMorale - (u.armored ? 14 : 9));
      pushFloatingText(battle, u.x, u.y, `-${dmg} IED!`, '#FF9E44');
      if (u.hp <= 0) {
        battle.enemyKills += 1;
        battle.ambushKills += 1;
        pushKillFeed(battle, `IED destroyed ${u.name}!`, '#FF9E44');
      }
    }
  }
  if (hitAny) {
    pushBattleQuip(battle, 'player', 'ied');
  }
}

export function detonateClosestIed(battle: StreetBattleState): boolean {
  const armed = battle.ieds.filter((i) => i.armed && !i.detonated);
  if (armed.length === 0) return false;
  // Pick the armed IED closest to any live enemy
  const enemies = battle.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  let best = armed[0];
  let bestD = Infinity;
  for (const ied of armed) {
    for (const e of enemies) {
      const d = Math.hypot(e.x - ied.x, e.y - ied.y);
      if (d < bestD) {
        bestD = d;
        best = ied;
      }
    }
  }
  triggerIedBlast(battle, best);
  return true;
}

export function startAmbushCombat(battle: StreetBattleState): void {
  if (battle.phase === 'combat') return;
  battle.phase = 'combat';
  tacticalAudio.playRadioSquelch();
  pushKillFeed(battle, 'Enemy column entering sector — hold or spring ambush!', '#EBA346');
  pushBattleQuip(battle, 'player', 'ambush');
}

export function toggleAmbushHoldFire(battle: StreetBattleState): void {
  battle.ambushHold = !battle.ambushHold;
  tacticalAudio.playClick();
  pushKillFeed(
    battle,
    battle.ambushHold ? 'HOLD FIRE: Fighters stay hidden until sprung' : 'WEAPONS FREE: Ambush unleashed!',
    battle.ambushHold ? '#D9BE84' : '#FF9E44'
  );
  if (!battle.ambushHold && battle.phase === 'combat') {
    pushBattleQuip(battle, 'player', 'ambush');
  }
}

export function garrisonSelectedInBuilding(
  battle: StreetBattleState,
  buildingId: string
): boolean {
  const ob = battle.obstacles.find((o) => o.id === buildingId && o.kind === 'building' && o.hp > 0);
  if (!ob) return false;
  const sel = battle.units.filter(
    (u) =>
      battle.selectedUnitIds.includes(u.id) &&
      u.hp > 0 &&
      (u.kind === 'militia' || u.kind === 'infantry')
  );
  if (sel.length === 0) return false;
  sel.forEach((u, idx) => {
    u.garrisonedInId = ob.id;
    u.concealed = true;
    u.ambushReady = true;
    u.path = [];
    u.x = ob.x + 16 + ((idx * 22) % Math.max(20, ob.w - 32));
    u.y = ob.y + 16 + (Math.floor((idx * 22) / Math.max(20, ob.w - 32)) * 20) % Math.max(20, ob.h - 28);
  });
  tacticalAudio.playClick();
  pushFloatingText(battle, ob.x + ob.w / 2, ob.y + ob.h / 2, `HIDDEN (${sel.length})`, '#87D194');
  pushKillFeed(battle, `${sel.length} fighter(s) hidden inside building!`, '#87D194');
  return true;
}

export function ungarrisonSelected(battle: StreetBattleState): boolean {
  const sel = battle.units.filter(
    (u) => battle.selectedUnitIds.includes(u.id) && u.hp > 0 && u.garrisonedInId
  );
  if (sel.length === 0) return false;
  sel.forEach((u) => {
    u.garrisonedInId = null;
    const [gx, gy] = findNearestFreeCell(battle.navBlocked, u.x, u.y);
    u.x = gx * NAV_CELL + 10;
    u.y = gy * NAV_CELL + 10;
  });
  tacticalAudio.playMove();
  return true;
}

export function relocateSelectedViaTunnel(battle: StreetBattleState, hatchId: string): boolean {
  const hatch = battle.tunnels.find((t) => t.id === hatchId);
  if (!hatch) return false;
  const sel = battle.units.filter(
    (u) =>
      battle.selectedUnitIds.includes(u.id) &&
      u.hp > 0 &&
      (u.kind === 'militia' || u.kind === 'infantry')
  );
  if (sel.length === 0) return false;
  sel.forEach((u, idx) => {
    u.garrisonedInId = null;
    u.concealed = true;
    u.ambushReady = true;
    u.path = [];
    u.x = hatch.x + ((idx % 3) - 1) * 18;
    u.y = hatch.y + Math.floor(idx / 3) * 18;
  });
  battle.fx.push({
    id: `trel_${Math.random()}`,
    kind: 'smoke',
    x: hatch.x,
    y: hatch.y,
    vx: 0,
    vy: -10,
    radius: 28,
    age: 0,
    maxAge: 0.9,
    color: 'rgba(182, 166, 134, 0.72)',
  });
  tacticalAudio.playRadioSquelch();
  pushFloatingText(battle, hatch.x, hatch.y, 'TUNNEL SHIFT', '#EBA346');
  pushKillFeed(battle, `${sel.length} fighter(s) emerged at ${hatch.label}`, '#EBA346');
  return true;
}

export function exfiltrateBattle(battle: StreetBattleState): void {
  const enemyDmgRatio = battle.enemyStartCount > 0 ? battle.enemyKills / battle.enemyStartCount : 0;
  const earnedTacticalWin =
    battle.playerIsGuerrilla &&
    (enemyDmgRatio >= 0.25 || battle.enemyMorale <= 55 || battle.iedHits >= 1 || battle.ambushKills >= 2);
  if (earnedTacticalWin) {
    battle.outcome = 'victory';
    battle.outcomeReason = `Hit-and-Fade Success! Inflicted ${battle.enemyKills} loss(es) & melted into the tunnels.`;
    pushBattleQuip(battle, 'player', 'victory');
  } else {
    battle.outcome = 'defeat';
    battle.outcomeReason = battle.playerIsGuerrilla
      ? 'Cells disengaged early via tunnels to preserve strength.'
      : 'Force pulled back from the engagement.';
    pushBattleQuip(battle, 'player', 'retreat');
  }
}

export function assignControlGroup(battle: StreetBattleState, groupNum: 1 | 2 | 3 | 4): void {
  if (battle.selectedUnitIds.length === 0) return;
  for (const u of battle.units) {
    if (battle.selectedUnitIds.includes(u.id)) {
      u.groupNum = groupNum;
    }
  }
  tacticalAudio.playClick();
  pushKillFeed(battle, `Assigned ${battle.selectedUnitIds.length} fighter(s) to Group ${groupNum}`, '#FFCE6B');
}

export function selectControlGroup(battle: StreetBattleState, groupNum: 1 | 2 | 3 | 4): boolean {
  const grp = battle.units.filter((u) => u.side === 'player' && u.hp > 0 && u.groupNum === groupNum);
  if (grp.length === 0) return false;
  battle.selectedUnitIds = grp.map((u) => u.id);
  tacticalAudio.playClick();
  return true;
}

export function callBattleSupport(
  battle: StreetBattleState,
  actionId: SupportActionId,
  targetX?: number,
  targetY?: number
): boolean {
  const opt = battle.supportOptions.find((o) => o.id === actionId);
  if (!opt) return false;
  if ((battle.supportCooldowns[actionId] ?? 0) > 0) return false;

  const enemies = battle.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  const fallback = enemies[0] ?? { x: 778, y: 345 };
  const tx = targetX ?? fallback.x;
  const ty = targetY ?? fallback.y;
  battle.supportCooldowns[actionId] = opt.cooldownSec;

  if (actionId === 'airstrike') {
    tacticalAudio.playJetFlyby();
    battle.fx.push({
      id: `jet_${Date.now()}`,
      kind: 'jet_pass',
      x: -100,
      y: ty - 25,
      vx: 880,
      vy: 16,
      radius: 30,
      age: 0,
      maxAge: 2.0,
      color: '#FFE0A3',
    });
    for (let i = -1; i <= 1; i++) {
      const bx = tx + i * 54;
      const by = ty + (Math.random() - 0.5) * 26;
      battle.projectiles.push({
        id: `bomb_${Date.now()}_${i}`,
        kind: 'bomb',
        side: 'player',
        x: bx - 70,
        y: by - 160,
        sx: bx - 70,
        sy: by - 160,
        tx: bx,
        ty: by,
        vx: 100,
        vy: 230,
        damage: 44,
        splashRadius: 76,
        age: 0,
        maxAge: 0.62 + (i + 1) * 0.14,
        armoredPen: true,
      });
    }
    pushKillFeed(battle, 'Fast jet airstrike inbound!', '#FFE08E');
    return true;
  }

  if (actionId === 'drone_strike') {
    tacticalAudio.playMissileLaunch();
    for (let i = 0; i < 2; i++) {
      const dx = tx + (i === 0 ? -18 : 22);
      const dy = ty + (i === 0 ? -10 : 12);
      const sx = -20;
      const sy = dy - 120 + i * 45;
      const dur = 0.52 + i * 0.22;
      battle.projectiles.push({
        id: `drn_${Date.now()}_${i}`,
        kind: 'bomb',
        side: 'player',
        x: sx,
        y: sy,
        sx,
        sy,
        tx: dx,
        ty: dy,
        vx: (dx - sx) / dur,
        vy: (dy - sy) / dur,
        damage: 36,
        splashRadius: 54,
        age: 0,
        maxAge: dur,
        armoredPen: true,
      });
    }
    pushKillFeed(battle, 'Kamikaze FPV drones diving on target!', '#F5C45E');
    return true;
  }

  if (actionId === 'ied_ambush') {
    // Instant buried shaped-charge IED blast — NO planes, deadly against armor & walls!
    battle.craters.push({ x: tx, y: ty, r: 22, dark: true });
    battle.shake = Math.min(1, battle.shake + 0.65);
    tacticalAudio.playExplosion();
    battle.fx.push({
      id: `ied_${Date.now()}`,
      kind: 'explosion',
      x: tx,
      y: ty,
      vx: 0,
      vy: 0,
      radius: 74,
      age: 0,
      maxAge: 0.55,
      color: '#FF9E44',
    });
    battle.fx.push({
      id: `iedr_${Date.now()}`,
      kind: 'ring',
      x: tx,
      y: ty,
      vx: 0,
      vy: 0,
      radius: 96,
      age: 0,
      maxAge: 0.42,
      color: '#FFE08E',
    });
    damageObstaclesInBlast(battle, tx, ty, 78, 125);
    for (const u of battle.units) {
      if (u.hp <= 0 || u.side === 'player') continue;
      const d = Math.hypot(u.x - tx, u.y - ty);
      if (d <= 88) {
        const dmg = Math.round(48 * Math.max(0.45, 1 - d / 110));
        u.hp = Math.max(0, u.hp - dmg);
        u.suppression = Math.min(100, u.suppression + 46);
        pushFloatingText(battle, u.x, u.y, `-${dmg} IED!`, '#FFCE6B');
        if (u.hp <= 0) {
          battle.enemyKills += 1;
          pushKillFeed(battle, `IED destroyed ${u.name}!`, '#87D194');
        }
      }
    }
    pushFloatingText(battle, tx, ty, 'IED DETONATED!', '#FFE08E');
    pushKillFeed(battle, 'Hidden roadside IED detonated!', '#FF9E44');
    return true;
  }

  if (actionId === 'artillery' || actionId === 'rocket_salvo' || actionId === 'mortar_salvo') {
    const count = actionId === 'rocket_salvo' ? 6 : actionId === 'mortar_salvo' ? 4 : 5;
    if (actionId === 'artillery') tacticalAudio.playShellWhistle();
    else tacticalAudio.playMissileLaunch();
    for (let i = 0; i < count; i++) {
      const sx = tx + (Math.random() - 0.5) * (actionId === 'rocket_salvo' ? 155 : 130);
      const sy = ty + (Math.random() - 0.5) * 115;
      const dur = 0.65 + i * 0.17;
      battle.projectiles.push({
        id: `slv_${Date.now()}_${i}`,
        kind: 'shell',
        side: 'player',
        x: -20,
        y: sy - 70,
        sx: -20,
        sy: sy - 70,
        tx: sx,
        ty: sy,
        vx: (sx + 20) / dur,
        vy: 70 / dur,
        damage: actionId === 'artillery' ? 32 : actionId === 'rocket_salvo' ? 28 : 24,
        splashRadius: actionId === 'mortar_salvo' ? 56 : 68,
        age: 0,
        maxAge: dur,
        armoredPen: actionId !== 'mortar_salvo',
      });
    }
    pushKillFeed(
      battle,
      actionId === 'artillery'
        ? '155mm artillery barrage incoming!'
        : actionId === 'rocket_salvo'
          ? 'Rocket salvo launched on target!'
          : 'Improvised rocket/mortar salvo inbound!',
      '#FF9E66'
    );
    return true;
  }

  if (actionId === 'smoke' || actionId === 'tire_smoke') {
    tacticalAudio.playMissileLaunch();
    for (let i = -1; i <= 1; i++) {
      battle.projectiles.push({
        id: `smk_${Date.now()}_${i}`,
        kind: 'smoke_can',
        side: 'player',
        x: 40,
        y: ty,
        sx: 40,
        sy: ty,
        tx: tx + i * 44,
        ty: ty + (i % 2) * 18,
        vx: (tx + i * 44 - 40) / 0.55,
        vy: (i % 2) * 18 / 0.55,
        damage: 0,
        splashRadius: 68,
        age: 0,
        maxAge: 0.55,
        armoredPen: false,
      });
    }
    pushKillFeed(
      battle,
      actionId === 'tire_smoke' ? 'Smoke pots lit — sightlines blocked' : 'Smoke screen deployed — LOS blocked',
      '#D4DFD7'
    );
    return true;
  }

  // Reinforcements (authentic per army vs armed group!)
  const isTunnel = actionId === 'backup_tunnel';
  const isProxy = actionId === 'backup_proxy';
  const spawnX = isTunnel ? 320 + Math.random() * 140 : 76;
  const spawnY = isTunnel ? 240 + Math.random() * 380 : 440;
  const [gx, gy] = findNearestFreeCell(battle.navBlocked, spawnX, spawnY);
  const ux = gx * NAV_CELL + 10;
  const uy = gy * NAV_CELL + 10;
  const isNonState = isTunnel || isProxy || Boolean(FACTIONS[battle.playerFactionId]?.isNonState);
  tacticalAudio.playRadioSquelch();
  battle.units.push({
    id: `bu_bk_${Date.now()}`,
    name: isTunnel ? 'Tunnel Cell' : isProxy ? 'ATGM Cell' : 'QRF Squad',
    role: isProxy ? 'rpg' : isTunnel ? 'sapper' : 'rifle',
    strengthWeight: 0,
    groupNum: null,
    side: 'player',
    factionId: battle.playerFactionId,
    isNonState,
    kind: isNonState ? 'militia' : 'infantry',
    x: ux,
    y: uy,
    heading: 0,
    desiredHeading: null,
    hp: 100,
    maxHp: 100,
    suppression: 0,
    speed: isNonState ? 62 : 58,
    range: isProxy ? 235 : 190,
    visionRange: 295,
    fireRate: isProxy ? 0.95 : 0.52,
    fireCooldown: 0,
    damage: isProxy ? 20 : 8,
    armored: false,
    coverState: 'none',
    coverNormalX: 0,
    coverNormalY: 0,
    garrisonedInId: null,
    concealed: isTunnel,
    ambushReady: isTunnel,
    spotted: true,
    lastSeenX: ux,
    lastSeenY: uy,
    lastSeenAge: 0,
    path: computeStreetPath(battle, ux, uy, 622, 440),
    targetEnemyId: null,
    forcedTargetId: null,
    stance: 'advance',
    aiTimer: 0,
    muzzleFlashTimer: 0,
    recoil: 0,
    trackTimer: 0,
    queuedSteps: [],
    sapperTargetId: null,
    sapperProgress: 0,
  });
  if (isTunnel) {
    battle.fx.push({
      id: `tun_${Date.now()}`,
      kind: 'smoke',
      x: ux,
      y: uy,
      vx: 0,
      vy: -8,
      radius: 26,
      age: 0,
      maxAge: 0.9,
      color: 'rgba(182, 166, 134, 0.72)',
    });
    pushFloatingText(battle, ux, uy, 'TUNNEL EXIT', '#EBA346');
    pushKillFeed(battle, 'Guerrilla cell emerged from tunnel shaft!', '#EBA346');
  } else {
    pushKillFeed(battle, isProxy ? 'ATGM ambush team joined the flank!' : 'QRF reinforcements entered from west!', '#73C2FB');
  }
  return true;
}

export function stepStreetBattle(battle: StreetBattleState, rawDt: number): void {
  // Always fade shake & UI kill-feed smoothly even if paused
  battle.shake = Math.max(0, battle.shake - rawDt * 2.4);
  battle.killFeed = battle.killFeed
    .map((k) => ({ ...k, age: k.age + rawDt }))
    .filter((k) => k.age < 7);
  if (battle.lastQuip) {
    battle.lastQuip = { ...battle.lastQuip, timer: battle.lastQuip.timer - rawDt };
    if (battle.lastQuip.timer <= 0) battle.lastQuip = null;
  }

  if (battle.lastGoCodeFlash) {
    battle.lastGoCodeFlash = { ...battle.lastGoCodeFlash, timer: battle.lastGoCodeFlash.timer - rawDt };
    if (battle.lastGoCodeFlash.timer <= 0) battle.lastGoCodeFlash = null;
  }

  if (battle.paused || battle.outcome !== 'ongoing') return;
  const dt = Math.min(0.05, rawDt) * battle.speed;
  const inPrep = battle.phase === 'prep';
  if (!inPrep) {
    battle.elapsed += dt;
    for (const key of Object.keys(battle.supportCooldowns)) {
      battle.supportCooldowns[key] = Math.max(0, battle.supportCooldowns[key] - dt);
    }
  }

  // Fade smoke clouds
  battle.smokes = battle.smokes.filter((s) => {
    s.life += dt;
    s.radius = Math.min(82, s.radius + dt * 4);
    return s.life < s.maxLife;
  });

  // Fade treads
  battle.treads = battle.treads.filter((t) => {
    t.alpha -= dt * 0.04;
    return t.alpha > 0.03;
  });

  // Compute spotting & tactical LOS with live Day/Night, Weather, NVG & High-Ground modifiers!
  const friendlies = battle.units.filter((u) => u.side === 'player' && u.hp > 0);
  for (const e of battle.units) {
    if (e.side !== 'enemy' || e.hp <= 0) continue;
    let visible = false;
    for (const f of friendlies) {
      const hasNvg = !f.isNonState;
      const envFactor = getWeatherVisionFactor(battle.weather, battle.timeOfDay, hasNvg);
      const onHighGround = battle.highGrounds.some((hg) => Math.hypot(f.x - hg.x, f.y - hg.y) <= hg.radius);
      const effVision = f.visionRange * envFactor * (onHighGround ? 1.24 : 1.0);
      const d = Math.hypot(e.x - f.x, e.y - f.y);
      if (d <= effVision && (f.kind === 'jet' || f.kind === 'heli' || hasLineOfSight(battle, f.x, f.y, e.x, e.y))) {
        visible = true;
        break;
      }
    }
    e.spotted = visible;
    if (visible) {
      e.lastSeenX = e.x;
      e.lastSeenY = e.y;
      e.lastSeenAge = 0;
    } else {
      e.lastSeenAge += dt;
    }
  }

  // Update Units
  for (const u of battle.units) {
    if (u.hp <= 0) continue;
    u.suppression = Math.max(0, u.suppression - dt * 11);
    u.fireCooldown = Math.max(0, u.fireCooldown - dt);
    u.muzzleFlashTimer = Math.max(0, u.muzzleFlashTimer - dt);
    u.recoil = Math.max(0, u.recoil - dt * 18);

    const cov = evaluateCoverAt(battle, u.x, u.y);
    u.coverState = cov.state;
    u.coverNormalX = cov.nx;
    u.coverNormalY = cov.ny;

    // Gentle separation force so squads don't overlap on the same pixel
    if (u.kind !== 'jet' && u.kind !== 'heli') {
      let sepX = 0;
      let sepY = 0;
      for (const other of battle.units) {
        if (other === u || other.hp <= 0 || other.kind === 'jet' || other.kind === 'heli') continue;
        const dx = u.x - other.x;
        const dy = u.y - other.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.1 && d < 32) {
          const push = (32 - d) * 1.4;
          sepX += (dx / d) * push;
          sepY += (dy / d) * push;
        }
      }
      if (Math.hypot(sepX, sepY) > 0.5) {
        const nx = u.x + sepX * dt;
        const ny = u.y + sepY * dt;
        if (!pointBlocked(battle, nx, ny)) {
          u.x = nx;
          u.y = ny;
        }
      }
    }

    // Move along street A* path
    if (u.path.length > 0) {
      const wp = u.path[0];
      const dx = wp.x - u.x;
      const dy = wp.y - u.y;
      const d = Math.hypot(dx, dy);
      const speedMod =
        (u.suppression >= 55 ? 0.52 : 1) *
        (battle.weather === 'rain_mud' && u.armored ? 0.78 : 1);
      const step = u.speed * speedMod * dt;
      const isVeh = u.armored || u.kind === 'tank' || u.kind === 'ifv' || u.kind === 'rocket_truck' || u.kind === 'technical';
      if (d <= step + 5) {
        u.x = wp.x;
        u.y = wp.y;
        u.path.shift();
      } else {
        const nx = u.x + (dx / d) * step;
        const ny = u.y + (dy / d) * step;
        if (u.kind === 'jet' || u.kind === 'heli' || !pointBlocked(battle, nx, ny, isVeh)) {
          u.x = nx;
          u.y = ny;
          u.heading = Math.atan2(dy, dx);
          if (u.kind === 'tank' || u.kind === 'ifv') {
            u.trackTimer -= dt;
            if (u.trackTimer <= 0) {
              u.trackTimer = 0.24;
              battle.treads.push({ x: u.x, y: u.y, heading: u.heading, alpha: 0.42, wide: u.kind === 'tank' });
              if (battle.treads.length > 140) battle.treads.shift();
            }
          }
        } else {
          // Re-path around newly blocked rubble or blown bridge!
          const end = u.path[u.path.length - 1];
          u.path = computeStreetPath(battle, u.x, u.y, end.x, end.y, isVeh);
        }
      }
    } else if (u.desiredHeading !== null) {
      u.heading = u.desiredHeading;
    }

    // Active Enemy AI: hold during prep phase; in combat advance down streets toward objectives!
    if (u.side === 'enemy' && !inPrep) {
      u.aiTimer -= dt;
      if (u.aiTimer <= 0 && u.path.length === 0) {
        u.aiTimer = 2.6 + Math.random() * 2.2;
        const unheld = battle.zones.filter((z) => z.owner !== 'enemy');
        const zone = (unheld.length > 0 && Math.random() < 0.72)
          ? unheld[Math.floor(Math.random() * unheld.length)]
          : battle.zones[Math.floor(Math.random() * battle.zones.length)];
        const tx = zone.x + (Math.random() - 0.5) * 140;
        const ty = zone.y + (Math.random() - 0.5) * 110;
        u.path = computeStreetPath(battle, u.x, u.y, tx, ty);
      }
    }

    // No firing during Prep Phase!
    if (inPrep) {
      u.targetEnemyId = null;
      continue;
    }

    // Respect Guerrilla HOLD-FIRE ambush stance until player springs ambush (or enemy walks point-blank!)
    const skipAutoFireForAmbush =
      u.side === 'player' && battle.playerIsGuerrilla && battle.ambushHold && u.concealed && !u.forcedTargetId;

    // Auto-target (respect forced target first if valid)
    let target: BattleUnit | null = null;
    if (u.forcedTargetId) {
      const f = battle.units.find((e) => e.id === u.forcedTargetId && e.hp > 0 && e.side !== u.side);
      if (f && Math.hypot(f.x - u.x, f.y - u.y) <= u.range && hasLineOfSight(battle, u.x, u.y, f.x, f.y)) {
        target = f;
      } else if (!f) {
        u.forcedTargetId = null;
      }
    }
    if (!target && !skipAutoFireForAmbush) {
      let bestD = u.range;
      for (const e of battle.units) {
        if (e.side === u.side || e.hp <= 0) continue;
        // Enemies CANNOT see concealed/garrisoned guerrillas until close range!
        if (u.side === 'enemy' && e.concealed && Math.hypot(e.x - u.x, e.y - u.y) > (e.garrisonedInId ? 82 : 108)) continue;
        if (u.side === 'player' && !e.spotted && u.kind !== 'rocket_truck') continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d <= bestD && (u.kind === 'rocket_truck' || u.kind === 'jet' || u.kind === 'heli' || u.kind === 'drone' || u.garrisonedInId || hasLineOfSight(battle, u.x, u.y, e.x, e.y))) {
          bestD = d;
          target = e;
        }
      }
    }
    u.targetEnemyId = target?.id ?? null;

    if (target && u.fireCooldown <= 0) {
      u.heading = Math.atan2(target.y - u.y, target.x - u.x);
      u.fireCooldown = u.fireRate * (u.suppression >= 55 ? 1.48 : 1);
      u.muzzleFlashTimer = 0.14;
      u.recoil = u.kind === 'tank' || u.kind === 'rocket_truck' ? 5.5 : 2.5;

      // Ambush Crit! First volley from stealth/building hits for 1.85x damage & slams enemy morale!
      let shotDamage = u.damage;
      let isAmbushShot = false;
      if (u.ambushReady && u.side === 'player') {
        shotDamage = Math.round(shotDamage * 1.85);
        isAmbushShot = true;
        u.ambushReady = false;
        u.concealed = false;
        battle.enemyMorale = Math.max(0, battle.enemyMorale - 5);
        pushFloatingText(battle, u.x, u.y - 16, 'AMBUSH!', '#FFCE6B');
      } else if (u.concealed && !u.garrisonedInId) {
        u.concealed = false;
      }

      const isHeavy = u.kind === 'tank' || u.kind === 'rocket_truck' || u.role === 'rpg';
      const isRocket = u.kind === 'rocket_truck' || u.kind === 'drone' || u.role === 'rpg' || (u.kind === 'technical' && Math.random() < 0.48);
      const pSpeed = isHeavy ? 330 : 560;
      const dist = Math.max(12, Math.hypot(target.x - u.x, target.y - u.y));
      const mx = u.x + Math.cos(u.heading) * 18;
      const my = u.y + Math.sin(u.heading) * 18;
      const spread = u.suppression >= 45 ? 28 : 12;
      battle.projectiles.push({
        id: `pr_${Math.random()}`,
        kind: isRocket ? 'rocket' : isHeavy ? 'shell' : 'bullet',
        side: u.side,
        x: mx,
        y: my,
        sx: mx,
        sy: my,
        tx: target.x + (Math.random() - 0.5) * spread,
        ty: target.y + (Math.random() - 0.5) * spread,
        vx: ((target.x - mx) / dist) * pSpeed,
        vy: ((target.y - my) / dist) * pSpeed,
        damage: shotDamage,
        splashRadius: isHeavy ? (u.role === 'rpg' ? 28 : 38) : 12,
        age: 0,
        maxAge: Math.max(0.14, dist / pSpeed),
        armoredPen: isHeavy || u.role === 'rpg' || isAmbushShot,
      });

      battle.fx.push({
        id: `mz_${Math.random()}`,
        kind: 'muzzle',
        x: mx,
        y: my,
        vx: 0,
        vy: 0,
        radius: isHeavy ? 14 : 6,
        age: 0,
        maxAge: 0.12,
        color: isAmbushShot ? '#FFCE6B' : '#FFE7A8',
      });
      if (isHeavy) {
        battle.shake = Math.min(1, battle.shake + (u.role === 'rpg' ? 0.14 : 0.18));
        if (u.role === 'rpg') tacticalAudio.playMissileLaunch();
        else tacticalAudio.playTankCannon();
      } else if (Math.random() < 0.36) {
        tacticalAudio.playRifleBurst();
      }
    }
  }

  // Auto-proximity trigger for armed buried IEDs!
  if (!inPrep) {
    for (const ied of battle.ieds) {
      if (!ied.armed || ied.detonated) continue;
      const hitEnemy = battle.units.some(
        (u) => u.side === 'enemy' && u.hp > 0 && Math.hypot(u.x - ied.x, u.y - ied.y) <= 46
      );
      if (hitEnemy) {
        triggerIedBlast(battle, ied);
      }
    }
  }

  // Step projectiles & resolve directional cover + destructible buildings!
  const keepProj: BattleProjectile[] = [];
  for (const p of battle.projectiles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.age >= p.maxAge) {
      if (p.kind === 'smoke_can') {
        battle.smokes.push({
          id: `sc_${Math.random()}`,
          x: p.x,
          y: p.y,
          radius: 56,
          life: 0,
          maxLife: 11,
        });
        continue;
      }

      const isHeavy = p.kind === 'shell' || p.kind === 'bomb';
      if (isHeavy) {
        battle.craters.push({ x: p.x, y: p.y, r: p.kind === 'bomb' ? 20 : 12, dark: p.kind === 'bomb' });
        if (battle.craters.length > 60) battle.craters.shift();
        battle.shake = Math.min(1, battle.shake + (p.kind === 'bomb' ? 0.55 : 0.28));
        tacticalAudio.playExplosion();
        battle.fx.push({
          id: `ex_${Math.random()}`,
          kind: 'explosion',
          x: p.x,
          y: p.y,
          vx: 0,
          vy: 0,
          radius: p.splashRadius,
          age: 0,
          maxAge: 0.48,
          color: '#FF9838',
        });
        battle.fx.push({
          id: `rn_${Math.random()}`,
          kind: 'ring',
          x: p.x,
          y: p.y,
          vx: 0,
          vy: 0,
          radius: p.splashRadius * 1.35,
          age: 0,
          maxAge: 0.36,
          color: '#FFE09E',
        });
        for (let s = 0; s < 3; s++) {
          battle.fx.push({
            id: `smk_${Math.random()}`,
            kind: 'smoke',
            x: p.x + (Math.random() - 0.5) * 18,
            y: p.y + (Math.random() - 0.5) * 18,
            vx: (Math.random() - 0.5) * 18,
            vy: -14 - Math.random() * 14,
            radius: 16 + Math.random() * 14,
            age: 0,
            maxAge: 1.5,
            color: 'rgba(62, 58, 52, 0.65)',
          });
        }
        damageObstaclesInBlast(battle, p.x, p.y, p.splashRadius, p.damage * 2.1);
      } else {
        battle.fx.push({
          id: `sp_${Math.random()}`,
          kind: 'spark',
          x: p.x,
          y: p.y,
          vx: (Math.random() - 0.5) * 60,
          vy: (Math.random() - 0.5) * 60,
          radius: 4,
          age: 0,
          maxAge: 0.16,
          color: '#FFE799',
        });
      }

      for (const u of battle.units) {
        if (u.hp <= 0 || u.side === p.side) continue;
        const d = Math.hypot(u.x - p.x, u.y - p.y);
        if (d <= p.splashRadius + 20) {
          let dmg = p.damage;
          const dirCov = getDirectionalDamageMult(u, p.sx, p.sy);
          dmg *= isHeavy ? Math.max(0.65, dirCov.mult) : dirCov.mult;
          // Garrisoned fighters inside intact houses take 75% less small-arms damage!
          if (u.garrisonedInId && !isHeavy) dmg *= 0.25;
          else if (u.garrisonedInId && isHeavy) dmg *= 0.6;
          if (u.armored && !p.armoredPen) dmg *= 0.3;
          const finalDmg = Math.max(1, Math.round(dmg));
          u.hp = Math.max(0, u.hp - finalDmg);
          u.suppression = Math.min(100, u.suppression + (isHeavy ? 28 : 9));

          if (isHeavy || dirCov.label === 'FLANKED' || Math.random() < 0.28) {
            const label = u.garrisonedInId && !isHeavy
              ? `-${finalDmg} HOUSE`
              : dirCov.label === 'FLANKED'
                ? `-${finalDmg} FLANK`
                : dirCov.label === 'HEAVY COVER'
                  ? `-${finalDmg} CVR`
                  : `-${finalDmg}`;
            pushFloatingText(
              battle,
              u.x,
              u.y,
              label,
              dirCov.label === 'FLANKED' ? '#FFCE6B' : u.side === 'enemy' ? '#F88274' : '#8CC8F5'
            );
          }

          if (u.hp <= 0) {
            if (u.side === 'enemy') {
              battle.enemyKills += 1;
              battle.enemyMorale = Math.max(0, battle.enemyMorale - (u.armored ? 15 : 8));
              pushKillFeed(battle, `Eliminated ${u.name}`, '#87D194');
              if (battle.enemyMorale <= 35 && battle.enemyMorale > 15) {
                pushBattleQuip(battle, 'player', 'moraleBreak');
              }
            } else {
              battle.playerLosses += 1;
              battle.playerMorale = Math.max(0, battle.playerMorale - (u.armored ? 14 : 7));
              pushKillFeed(battle, `Lost ${u.name}!`, '#F07568');
            }
            battle.shake = Math.min(1, battle.shake + (u.armored ? 0.42 : 0.2));
            if (u.armored) tacticalAudio.playExplosion();
            battle.fx.push({
              id: `die_${Math.random()}`,
              kind: 'explosion',
              x: u.x,
              y: u.y,
              vx: 0,
              vy: 0,
              radius: u.armored ? 42 : 20,
              age: 0,
              maxAge: 0.55,
              color: '#FF5B47',
            });
          }
        }
      }
    } else {
      keepProj.push(p);
    }
  }
  battle.projectiles = keepProj;

  // Step FX
  battle.fx = battle.fx.filter((f) => {
    f.age += dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.angle !== undefined && f.spin !== undefined) f.angle += f.spin * dt;
    if (f.kind === 'debris') {
      f.vx *= 0.94;
      f.vy *= 0.94;
    }
    return f.age < f.maxAge;
  });

  battle.floatingTexts = battle.floatingTexts.filter((ft) => {
    ft.age += dt;
    ft.y -= dt * 24;
    return ft.age < ft.maxAge;
  });

  // Update Capture Zones
  for (const z of battle.zones) {
    let pCount = 0;
    let eCount = 0;
    for (const u of battle.units) {
      if (u.hp <= 0) continue;
      if (Math.hypot(u.x - z.x, u.y - z.y) <= z.radius + 16) {
        if (u.side === 'player') pCount += 1;
        else eCount += 1;
      }
    }
    const prevOwner = z.owner;
    if (pCount > eCount) z.progress = Math.min(100, z.progress + dt * 24);
    else if (eCount > pCount) z.progress = Math.max(-100, z.progress - dt * 22);
    if (z.progress >= 65) z.owner = 'player';
    else if (z.progress <= -65) z.owner = 'enemy';
    if (prevOwner !== z.owner) {
      if (z.owner === 'player') {
        tacticalAudio.playRadioSquelch();
        pushKillFeed(battle, `Secured ${z.label}!`, '#73C2FB');
      } else if (z.owner === 'enemy') {
        pushKillFeed(battle, `Enemy took ${z.label}!`, '#F07568');
      }
    }
  }

  // Evaluate Asymmetric Victory / Defeat
  const pAlive = battle.units.filter((u) => u.side === 'player' && u.hp > 0).length;
  const eAlive = battle.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  const pZones = battle.zones.filter((z) => z.owner === 'player').length;

  if (eAlive === 0) {
    battle.outcome = 'victory';
    battle.outcomeReason = 'All enemy fighters in this engagement eliminated.';
    pushBattleQuip(battle, 'player', 'victory');
  } else if (battle.enemyMorale <= 15) {
    battle.outcome = 'victory';
    battle.outcomeReason = 'Enemy morale shattered — their column broke and retreated!';
    pushBattleQuip(battle, 'player', 'victory');
  } else if (!battle.playerIsGuerrilla && pZones === 3) {
    battle.outcome = 'victory';
    battle.outcomeReason = 'All 3 sector control points secured.';
    pushBattleQuip(battle, 'player', 'victory');
  } else if (pAlive === 0) {
    battle.outcome = 'defeat';
    battle.outcomeReason = 'All engaged fighters lost in the sector.';
    pushBattleQuip(battle, 'player', 'retreat');
  } else if (battle.playerMorale <= 12) {
    battle.outcome = 'defeat';
    battle.outcomeReason = 'Morale collapsed under heavy fire — force withdrew.';
    pushBattleQuip(battle, 'player', 'retreat');
  }
}

// ---------- Door Kickers 2 Synchronized Go-Code Timing ----------

function recountGoCodes(battle: StreetBattleState): void {
  const counts: Record<GoCodeChannel, number> = { A: 0, B: 0, C: 0 };
  for (const u of battle.units) {
    if (u.side !== 'player' || u.hp <= 0) continue;
    for (const s of u.queuedSteps) {
      counts[s.channel] += 1;
    }
  }
  battle.goCodeCounts = counts;
}

export function queueGoCodeOrder(
  battle: StreetBattleState,
  channel: GoCodeChannel,
  x: number,
  y: number,
  kind: GoCodeStep['kind'] = 'move'
): boolean {
  const sel = battle.units.filter((u) => battle.selectedUnitIds.includes(u.id) && u.hp > 0 && u.side === 'player');
  if (sel.length === 0) return false;
  sel.forEach((u, idx) => {
    const ox = ((idx % 3) - 1) * 20;
    const oy = Math.floor(idx / 3) * 20;
    u.queuedSteps.push({
      id: `gc_${Date.now()}_${Math.random()}`,
      channel,
      kind,
      x: Math.max(24, Math.min(WORLD_W - 24, x + ox)),
      y: Math.max(24, Math.min(WORLD_H - 24, y + oy)),
    });
  });
  recountGoCodes(battle);
  tacticalAudio.playClick();
  pushFloatingText(battle, x, y, `GO-${channel} SET`, channel === 'A' ? '#4FA3E0' : channel === 'B' ? '#EBA346' : '#87D194');
  pushKillFeed(battle, `Queued ${sel.length} unit(s) on GO-${channel}`, channel === 'A' ? '#4FA3E0' : channel === 'B' ? '#EBA346' : '#87D194');
  return true;
}

export function triggerGoCode(battle: StreetBattleState, channel: GoCodeChannel): number {
  let triggered = 0;
  for (const u of battle.units) {
    if (u.side !== 'player' || u.hp <= 0) continue;
    const steps = u.queuedSteps.filter((s) => s.channel === channel);
    if (steps.length === 0) continue;
    u.queuedSteps = u.queuedSteps.filter((s) => s.channel !== channel);
    const isVeh = u.armored || u.kind === 'tank' || u.kind === 'ifv' || u.kind === 'rocket_truck' || u.kind === 'technical';
    steps.forEach((step) => {
      triggered += 1;
      u.garrisonedInId = null;
      if (step.kind === 'smoke') {
        battle.smokes.push({ id: `gc_smk_${Math.random()}`, x: step.x, y: step.y, radius: 62, life: 0, maxLife: 11 });
      } else if (step.kind === 'breach') {
        damageObstaclesInBlast(battle, step.x, step.y, 44, 180);
      } else {
        u.path = computeStreetPath(battle, u.x, u.y, step.x, step.y, isVeh);
      }
    });
  }
  if (triggered > 0) {
    if (battle.phase === 'prep') startAmbushCombat(battle);
    if (battle.ambushHold) battle.ambushHold = false;
    battle.lastGoCodeFlash = { channel, timer: 1.2 };
    battle.shake = Math.min(1, battle.shake + 0.2);
    tacticalAudio.playRadioSquelch();
    pushKillFeed(battle, `GO-${channel} EXECUTED — ${triggered} synchronized order(s)!`, '#EBA346');
    recountGoCodes(battle);
  }
  return triggered;
}

// ---------- Combat Sappers / Engineers (Clear Rubble, Breach Walls, Wire Bridges) ----------

export function executeSapperActionAt(battle: StreetBattleState, x: number, y: number): boolean {
  // 1. Check destructible bridge demolition
  const br = battle.bridges.find(
    (b) => b.status !== 'destroyed' && x >= b.x - 16 && x <= b.x + b.w + 16 && y >= b.y - 16 && y <= b.y + b.h + 16
  );
  if (br) {
    br.hp = 0;
    br.status = 'destroyed';
    rebuildNavGrid(battle);
    battle.shake = Math.min(1, battle.shake + 0.8);
    tacticalAudio.playExplosion();
    battle.fx.push({
      id: `br_ex_${Math.random()}`,
      kind: 'explosion',
      x: br.x + br.w / 2,
      y: br.y + br.h / 2,
      vx: 0,
      vy: 0,
      radius: 78,
      age: 0,
      maxAge: 0.65,
      color: '#FF9838',
    });
    pushFloatingText(battle, br.x + br.w / 2, br.y + br.h / 2, 'BRIDGE BLOWN!', '#FF8A5C');
    pushKillFeed(battle, `Sappers dropped ${br.label} — enemy armor cut off!`, '#FF8A5C');
    return true;
  }

  // 2. Check rubble clearance (opens lane for tanks & vehicles!)
  const rubIdx = battle.obstacles.findIndex(
    (ob) => ob.kind === 'rubble' && x >= ob.x - 18 && x <= ob.x + ob.w + 18 && y >= ob.y - 18 && y <= ob.y + ob.h + 18
  );
  if (rubIdx !== -1) {
    const ob = battle.obstacles[rubIdx];
    battle.obstacles.splice(rubIdx, 1);
    rebuildNavGrid(battle);
    tacticalAudio.playClick();
    pushFloatingText(battle, ob.x + ob.w / 2, ob.y + ob.h / 2, 'LANE CLEARED!', '#87D194');
    pushKillFeed(battle, 'Sappers cleared rubble — armor lane open!', '#87D194');
    return true;
  }

  // 3. Otherwise breach wall/building with shaped charge!
  const wall = battle.obstacles.find(
    (ob) =>
      ob.destructible &&
      (ob.kind === 'wall' || ob.kind === 'building' || ob.kind === 'barrier') &&
      x >= ob.x - 14 &&
      x <= ob.x + ob.w + 14 &&
      y >= ob.y - 14 &&
      y <= ob.y + ob.h + 14
  );
  if (wall) {
    const cx = wall.x + wall.w / 2;
    const cy = wall.y + wall.h / 2;
    damageObstaclesInBlast(battle, cx, cy, 42, 220);
    tacticalAudio.playExplosion();
    battle.shake = Math.min(1, battle.shake + 0.42);
    battle.fx.push({
      id: `sp_ex_${Math.random()}`,
      kind: 'explosion',
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      radius: 44,
      age: 0,
      maxAge: 0.45,
      color: '#FFAE5C',
    });
    return true;
  }

  return false;
}

