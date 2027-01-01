import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  FastForward,
  Plane,
  Crosshair,
  Users,
  ArrowLeft,
  Wind,
  Shield,
  Target,
  Flame,
  Zap,
  EyeOff,
  Eye,
  Bomb,
  LogOut,
  Home,
} from 'lucide-react';
import { getGameAssets, SpriteKey } from '../game/assets';
import { tacticalAudio } from '../game/audio';
import { SupportOption, getDoctrineBadgeLabel } from '../game/doctrineSupport';
import { getCommander } from '../game/commanders';
import {
  BattleUnit,
  ObstacleRect,
  StreetBattleState,
  SupportMode,
  WORLD_H,
  WORLD_W,
  assignControlGroup,
  callBattleSupport,
  computeStreetPath,
  detonateClosestIed,
  evaluateCoverAt,
  exfiltrateBattle,
  garrisonSelectedInBuilding,
  placeBattleIed,
  relocateSelectedViaTunnel,
  selectControlGroup,
  startAmbushCombat,
  stepStreetBattle,
  toggleAmbushHoldFire,
  ungarrisonSelected,
} from '../game/streetBattleEngine';

interface StreetBattleCanvasProps {
  initialBattle: StreetBattleState;
  onExit: (finalBattle: StreetBattleState) => void;
}

function spriteForKind(kind: BattleUnit['kind']): SpriteKey {
  if (kind === 'militia') return 'militia';
  if (kind === 'technical') return 'technical';
  if (kind === 'rocket_truck') return 'artillery';
  if (kind === 'tank' || kind === 'ifv') return 'mbt';
  if (kind === 'jet' || kind === 'drone') return 'jet';
  if (kind === 'heli') return 'heli';
  return 'infantry';
}

function renderSupportIcon(opt: SupportOption) {
  if (opt.slot === 'smoke') return <Wind className="w-3.5 h-3.5" style={{ color: opt.accent }} />;
  if (opt.slot === 'backup') return <Users className="w-3.5 h-3.5" style={{ color: opt.accent }} />;
  if (opt.slot === 'salvo') return <Crosshair className="w-3.5 h-3.5" style={{ color: opt.accent }} />;
  if (opt.id === 'ied_ambush') return <Flame className="w-3.5 h-3.5" style={{ color: opt.accent }} />;
  if (opt.id === 'drone_strike') return <Zap className="w-3.5 h-3.5" style={{ color: opt.accent }} />;
  return <Plane className="w-3.5 h-3.5" style={{ color: opt.accent }} />;
}

// Bake gritty procedural asphalt & concrete grain once offscreen so roads/roofs feel photographic
function makeNoiseTile(base: string, spread: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 96, 96);
  const img = ctx.getImageData(0, 0, 96, 96);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * spread;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function drawDetailedObstacle(
  ctx: CanvasRenderingContext2D,
  ob: ObstacleRect,
  isArid: boolean,
  concretePat: CanvasPattern | null
) {
  ctx.save();

  if (ob.kind === 'rubble') {
    ctx.fillStyle = isArid ? '#574C3D' : '#3C3F3B';
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.fillStyle = isArid ? '#7F715B' : '#5E625B';
    const seed = Math.floor(ob.x * 7 + ob.y * 13);
    for (let i = 0; i < 14; i++) {
      const px = ob.x + ((seed + i * 29) % Math.max(8, ob.w - 8));
      const py = ob.y + ((seed + i * 19) % Math.max(8, ob.h - 6));
      ctx.fillRect(px, py, 5 + (i % 6), 4 + (i % 4));
    }
    ctx.fillStyle = 'rgba(22, 18, 14, 0.45)';
    ctx.fillRect(ob.x + ob.w * 0.25, ob.y + ob.h * 0.35, ob.w * 0.32, ob.h * 0.26);
    ctx.restore();
    return;
  }

  if (ob.kind === 'wreck') {
    // Burned-out civilian vehicle chassis with shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fillRect(ob.x + 3, ob.y + 4, ob.w, ob.h);
    ctx.fillStyle = '#383633';
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.fillStyle = '#53514C';
    ctx.fillRect(ob.x + 7, ob.y + 2, ob.w - 16, ob.h - 4);
    ctx.fillStyle = '#181A1B';
    ctx.fillRect(ob.x + 9, ob.y + 3, 7, ob.h - 6);
    ctx.fillRect(ob.x + ob.w - 18, ob.y + 3, 5, ob.h - 6);
    ctx.strokeStyle = 'rgba(180, 140, 95, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
    ctx.restore();
    return;
  }

  if (ob.kind === 'barrier') {
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(ob.x + 3, ob.y + 4, ob.w, ob.h);
    ctx.fillStyle = '#9D9A90';
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.fillStyle = '#7A776E';
    ctx.fillRect(ob.x, ob.y + ob.h * 0.55, ob.w, ob.h * 0.45);
    // Hazard stripes
    ctx.fillStyle = 'rgba(218, 152, 52, 0.65)';
    for (let sx = ob.x + 4; sx < ob.x + ob.w - 6; sx += 12) {
      ctx.fillRect(sx, ob.y + 1, 5, 3);
    }
    ctx.restore();
    return;
  }

  if (ob.kind === 'mountain') {
    // Deep sunlit rocky ridge formation
    ctx.fillStyle = 'rgba(0,0,0,0.46)';
    ctx.beginPath();
    ctx.moveTo(ob.x + 12, ob.y + ob.h + 10);
    ctx.lineTo(ob.x + ob.w * 0.25 + 12, ob.y + 14);
    ctx.lineTo(ob.x + ob.w * 0.62 + 14, ob.y + 6);
    ctx.lineTo(ob.x + ob.w + 14, ob.y + ob.h + 12);
    ctx.closePath();
    ctx.fill();

    // Sunlit west/north slope
    ctx.fillStyle = isArid ? '#8E7D63' : '#5F6959';
    ctx.beginPath();
    ctx.moveTo(ob.x, ob.y + ob.h);
    ctx.lineTo(ob.x + ob.w * 0.22, ob.y + ob.h * 0.12);
    ctx.lineTo(ob.x + ob.w * 0.56, ob.y);
    ctx.lineTo(ob.x + ob.w * 0.48, ob.y + ob.h);
    ctx.closePath();
    ctx.fill();

    // Shaded east/south slope
    ctx.fillStyle = isArid ? '#524738' : '#353C33';
    ctx.beginPath();
    ctx.moveTo(ob.x + ob.w * 0.56, ob.y);
    ctx.lineTo(ob.x + ob.w * 0.88, ob.y + ob.h * 0.22);
    ctx.lineTo(ob.x + ob.w, ob.y + ob.h);
    ctx.lineTo(ob.x + ob.w * 0.48, ob.y + ob.h);
    ctx.closePath();
    ctx.fill();

    // Ridge highlight line
    ctx.strokeStyle = isArid ? 'rgba(228, 212, 180, 0.45)' : 'rgba(210, 220, 205, 0.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ob.x + ob.w * 0.22, ob.y + ob.h * 0.12);
    ctx.lineTo(ob.x + ob.w * 0.56, ob.y);
    ctx.lineTo(ob.x + ob.w * 0.48, ob.y + ob.h * 0.92);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Extruded Building / Concrete Blast Wall with directional shadow & realistic rooftop props!
  const ex = ob.height * 0.72;
  const ey = ob.height * 0.88;

  // 1. Long cast ambient shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.moveTo(ob.x + ob.w, ob.y);
  ctx.lineTo(ob.x + ob.w + ex, ob.y + ey);
  ctx.lineTo(ob.x + ob.w + ex, ob.y + ob.h + ey);
  ctx.lineTo(ob.x + ex, ob.y + ob.h + ey);
  ctx.lineTo(ob.x, ob.y + ob.h);
  ctx.closePath();
  ctx.fill();

  // 2. Subtle vertical south/east wall facets (3D orthographic feel!)
  const wallD = Math.min(8, ob.height * 0.45);
  ctx.fillStyle = ob.wallColor;
  ctx.fillRect(ob.x, ob.y + ob.h - wallD, ob.w, wallD);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(ob.x + ob.w - wallD * 0.7, ob.y, wallD * 0.7, ob.h);

  // 3. Textured Rooftop slab
  ctx.fillStyle = ob.roofColor;
  ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
  if (concretePat) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = concretePat;
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.restore();
  }

  // 4. Inner recessed roof terrace + raised parapet wall lip
  if (ob.kind === 'building' && ob.w > 28 && ob.h > 26) {
    ctx.fillStyle = 'rgba(18, 20, 18, 0.2)';
    ctx.fillRect(ob.x + 5, ob.y + 5, ob.w - 10, ob.h - 10);
    // Sunlit top/left parapet highlight
    ctx.strokeStyle = 'rgba(242, 232, 208, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ob.x + 1, ob.y + ob.h - 1);
    ctx.lineTo(ob.x + 1, ob.y + 1);
    ctx.lineTo(ob.x + ob.w - 1, ob.y + 1);
    ctx.stroke();
    // Shaded bottom/right parapet lip
    ctx.strokeStyle = 'rgba(20, 18, 15, 0.48)';
    ctx.beginPath();
    ctx.moveTo(ob.x + ob.w - 1, ob.y + 1);
    ctx.lineTo(ob.x + ob.w - 1, ob.y + ob.h - 1);
    ctx.lineTo(ob.x + 1, ob.y + ob.h - 1);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(235, 228, 210, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(ob.x + 1, ob.y + 1, ob.w - 2, ob.h - 2);
  }

  // 5. Authentic rooftop details (AC units, water tanks, solar panels, skylights, stair hatches)
  for (const pr of ob.props) {
    const px = ob.x + pr.rx * ob.w;
    const py = ob.y + pr.ry * ob.h;
    const pw = Math.max(6, pr.rw * ob.w);
    const ph = Math.max(6, pr.rh * ob.h);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(px + 2, py + 2, pw, ph);
    if (pr.kind === 'ac') {
      ctx.fillStyle = '#B8B7AE';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#474A48';
      ctx.beginPath();
      ctx.arc(px + pw / 2, py + ph / 2, Math.min(pw, ph) * 0.32, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'tank') {
      ctx.fillStyle = '#2E3A40';
      ctx.beginPath();
      ctx.arc(px + pw / 2, py + ph / 2, Math.min(pw, ph) * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#758A96';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (pr.kind === 'solar') {
      ctx.fillStyle = '#1D334A';
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = 'rgba(130, 178, 218, 0.45)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(px, py, pw, ph);
      ctx.beginPath();
      ctx.moveTo(px + pw / 2, py);
      ctx.lineTo(px + pw / 2, py + ph);
      ctx.stroke();
    } else if (pr.kind === 'skylight') {
      ctx.fillStyle = 'rgba(92, 128, 146, 0.65)';
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = 'rgba(220, 232, 240, 0.45)';
      ctx.strokeRect(px, py, pw, ph);
    } else {
      ctx.fillStyle = isArid ? '#7A6D5A' : '#4C514C';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = 'rgba(16,18,16,0.55)';
      ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
    }
  }

  // 6. Progressive shell damage cracks & scorch marks!
  if (ob.cracks > 0) {
    ctx.strokeStyle = 'rgba(18, 14, 10, 0.78)';
    ctx.lineWidth = 1.6;
    for (let c = 0; c < ob.cracks; c++) {
      const cx = ob.x + ((c + 1) / (ob.cracks + 1)) * ob.w;
      const cy = ob.y + (c % 2 === 0 ? 6 : ob.h - 10);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + (c % 2 === 0 ? 8 : -9), cy + (c % 2 === 0 ? 12 : -11));
      ctx.lineTo(cx + 3, cy + (c % 2 === 0 ? 22 : -20));
      ctx.stroke();
    }
    if (ob.cracks >= 2) {
      ctx.fillStyle = 'rgba(20, 16, 12, 0.34)';
      ctx.beginPath();
      ctx.arc(ob.x + ob.w * 0.5, ob.y + ob.h * 0.5, Math.min(ob.w, ob.h) * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export const StreetBattleCanvas: React.FC<StreetBattleCanvasProps> = ({ initialBattle, onExit }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const battleRef = useRef<StreetBattleState>(initialBattle);
  const supportModeRef = useRef<SupportMode>('none');
  const [supportMode, setSupportMode] = useState<SupportMode>('none');

  // Camera pan/zoom state (world center coordinates + zoom multiplier)
  const camRef = useRef({
    cx: WORLD_W * 0.44,
    cy: WORLD_H * 0.48,
    zoom: 1.0,
    targetZoom: 1.0,
    keys: new Set<string>(),
    panning: false,
    panStartX: 0,
    panStartY: 0,
    panCx: 0,
    panCy: 0,
    boxActive: false,
    boxStartX: 0,
    boxStartY: 0,
    boxCurX: 0,
    boxCurY: 0,
    mouseWorldX: WORLD_W * 0.5,
    mouseWorldY: WORLD_H * 0.5,
  });

  const pCmdr = getCommander(initialBattle.playerFactionId);
  const eCmdr = getCommander(initialBattle.enemyFactionId);

  const [hud, setHud] = useState<{
    paused: boolean;
    speed: 1 | 2;
    phase: StreetBattleState['phase'];
    prepIedsLeft: number;
    armedIeds: number;
    ambushHold: boolean;
    playerMorale: number;
    enemyMorale: number;
    lastQuip: StreetBattleState['lastQuip'];
    outcomeReason: string;
    ambushKills: number;
    iedHits: number;
    hasGarrisonedSelected: boolean;
    pAlive: number;
    eAlive: number;
    pZones: number;
    breached: number;
    cooldowns: Record<string, number>;
    outcome: StreetBattleState['outcome'];
    kills: number;
    killFeed: StreetBattleState['killFeed'];
    squads: Array<{
      id: string;
      name: string;
      kind: BattleUnit['kind'];
      role: BattleUnit['role'];
      groupNum: BattleUnit['groupNum'];
      garrisoned: boolean;
      concealed: boolean;
      hp: number;
      suppression: number;
      cover: BattleUnit['coverState'];
      selected: boolean;
      moving: boolean;
      firing: boolean;
    }>;
  }>({
    paused: initialBattle.paused,
    speed: initialBattle.speed,
    phase: initialBattle.phase,
    prepIedsLeft: initialBattle.prepIedsLeft,
    armedIeds: 0,
    ambushHold: initialBattle.ambushHold,
    playerMorale: initialBattle.playerMorale,
    enemyMorale: initialBattle.enemyMorale,
    lastQuip: initialBattle.lastQuip,
    outcomeReason: initialBattle.outcomeReason,
    ambushKills: 0,
    iedHits: 0,
    hasGarrisonedSelected: false,
    pAlive: initialBattle.units.filter((u) => u.side === 'player' && u.hp > 0).length,
    eAlive: initialBattle.units.filter((u) => u.side === 'enemy' && u.hp > 0).length,
    pZones: initialBattle.zones.filter((z) => z.owner === 'player').length,
    breached: 0,
    cooldowns: {},
    outcome: initialBattle.outcome,
    kills: 0,
    killFeed: [],
    squads: [],
  });

  const setMode = (m: SupportMode) => {
    supportModeRef.current = m;
    setSupportMode(m);
  };

  const screenToWorld = (sx: number, sy: number, cw: number, ch: number) => {
    const cam = camRef.current;
    const baseScale = Math.max(cw / WORLD_W, ch / WORLD_H) * 0.92;
    const s = baseScale * cam.zoom;
    return {
      wx: (sx - cw / 2) / s + cam.cx,
      wy: (sy - ch / 2) / s + cam.cy,
      scale: s,
    };
  };

  const selectSquad = (id: string) => {
    const b = battleRef.current;
    const u = b.units.find((x) => x.id === id && x.hp > 0);
    if (!u) return;
    b.selectedUnitIds = [id];
    camRef.current.cx = u.x;
    camRef.current.cy = u.y;
    tacticalAudio.playClick();
  };

  const selectAllFriendly = () => {
    const b = battleRef.current;
    b.selectedUnitIds = b.units.filter((u) => u.side === 'player' && u.hp > 0).map((u) => u.id);
    tacticalAudio.playClick();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        battleRef.current.paused = !battleRef.current.paused;
        tacticalAudio.playClick();
        return;
      }
      if (e.key === 'Escape') {
        setMode('none');
        return;
      }
      if (e.key.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey || e.shiftKey)) {
        e.preventDefault();
        selectAllFriendly();
        return;
      }
      if (e.key.toLowerCase() === 'c') {
        camRef.current.cx = WORLD_W * 0.5;
        camRef.current.cy = WORLD_H * 0.5;
        return;
      }
      if (e.key >= '1' && e.key <= '4') {
        const gNum = parseInt(e.key, 10) as 1 | 2 | 3 | 4;
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          e.preventDefault();
          assignControlGroup(battleRef.current, gNum);
        } else {
          if (!selectControlGroup(battleRef.current, gNum)) {
            const alive = battleRef.current.units.filter((u) => u.side === 'player' && u.hp > 0);
            if (alive[gNum - 1]) selectSquad(alive[gNum - 1].id);
          }
        }
        return;
      }
      camRef.current.keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      camRef.current.keys.delete(e.key.toLowerCase());
    };

    const onDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const { wx, wy } = screenToWorld(sx, sy, rect.width, rect.height);
      const b = battleRef.current;
      const cam = camRef.current;

      // Right click cancels targeting OR issues move/attack order OR drags camera if held
      if (e.button === 1) {
        cam.panning = true;
        cam.panStartX = e.clientX;
        cam.panStartY = e.clientY;
        cam.panCx = cam.cx;
        cam.panCy = cam.cy;
        return;
      }

      if (e.button === 2) {
        if (supportModeRef.current !== 'none') {
          setMode('none');
          return;
        }
        // Issue attack or move order on right click
        const enemyHit = b.units.find(
          (u) => u.side === 'enemy' && u.hp > 0 && u.spotted && Math.hypot(u.x - wx, u.y - wy) < 28
        );
        const sel = b.units.filter((u) => b.selectedUnitIds.includes(u.id) && u.hp > 0);
        if (enemyHit && sel.length > 0) {
          sel.forEach((u) => {
            u.forcedTargetId = enemyHit.id;
          });
          tacticalAudio.playClick();
          return;
        }
        if (sel.length > 0) {
          sel.forEach((u, idx) => {
            const ox = ((idx % 3) - 1) * 34;
            const oy = Math.floor(idx / 3) * 34 - (sel.length > 3 ? 17 : 0);
            u.forcedTargetId = null;
            u.path = computeStreetPath(b, u.x, u.y, wx + ox, wy + oy);
          });
          tacticalAudio.playMove();
        }
        return;
      }

      // Left-click when in Targeting Mode (IED placement / Airstrike / Artillery / Smoke)!
      if (supportModeRef.current === 'place_ied') {
        if (placeBattleIed(b, wx, wy) && b.prepIedsLeft <= 0) {
          setMode('none');
        }
        return;
      }
      if (supportModeRef.current !== 'none') {
        const ok = callBattleSupport(b, supportModeRef.current as Parameters<typeof callBattleSupport>[1], wx, wy);
        if (ok) setMode('none');
        return;
      }

      // Start potential drag-select box
      cam.boxActive = true;
      cam.boxStartX = sx;
      cam.boxStartY = sy;
      cam.boxCurX = sx;
      cam.boxCurY = sy;
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cam = camRef.current;

      if (cam.panning) {
        const baseScale = Math.max(rect.width / WORLD_W, rect.height / WORLD_H) * 0.92 * cam.zoom;
        cam.cx = cam.panCx - (e.clientX - cam.panStartX) / baseScale;
        cam.cy = cam.panCy - (e.clientY - cam.panStartY) / baseScale;
        return;
      }

      const { wx, wy } = screenToWorld(sx, sy, rect.width, rect.height);
      cam.mouseWorldX = wx;
      cam.mouseWorldY = wy;

      if (cam.boxActive) {
        cam.boxCurX = sx;
        cam.boxCurY = sy;
      }
    };

    const onUp = (e: PointerEvent) => {
      const cam = camRef.current;
      if (cam.panning) {
        cam.panning = false;
        return;
      }
      if (!cam.boxActive) return;
      cam.boxActive = false;

      const rect = canvas.getBoundingClientRect();
      const dx = cam.boxCurX - cam.boxStartX;
      const dy = cam.boxCurY - cam.boxStartY;
      const b = battleRef.current;

      if (Math.hypot(dx, dy) > 12) {
        // Box multi-select friendly squads!
        const p1 = screenToWorld(Math.min(cam.boxStartX, cam.boxCurX), Math.min(cam.boxStartY, cam.boxCurY), rect.width, rect.height);
        const p2 = screenToWorld(Math.max(cam.boxStartX, cam.boxCurX), Math.max(cam.boxStartY, cam.boxCurY), rect.width, rect.height);
        const picked = b.units.filter(
          (u) => u.side === 'player' && u.hp > 0 && u.x >= p1.wx && u.x <= p2.wx && u.y >= p1.wy && u.y <= p2.wy
        );
        if (picked.length > 0) {
          b.selectedUnitIds = picked.map((u) => u.id);
          tacticalAudio.playClick();
        }
        return;
      }

      // Single left-click
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const { wx, wy } = screenToWorld(sx, sy, rect.width, rect.height);

      const clickedFriendly = b.units.find(
        (u) => u.side === 'player' && u.hp > 0 && Math.hypot(u.x - wx, u.y - wy) < 28
      );
      if (clickedFriendly) {
        if (e.shiftKey) {
          if (!b.selectedUnitIds.includes(clickedFriendly.id)) {
            b.selectedUnitIds = [...b.selectedUnitIds, clickedFriendly.id];
          }
        } else {
          b.selectedUnitIds = [clickedFriendly.id];
        }
        tacticalAudio.playClick();
        return;
      }

      // Check if clicking a linked Tunnel Hatch to stealthily relocate selected fighters underground!
      const sel = b.units.filter((u) => b.selectedUnitIds.includes(u.id) && u.hp > 0);
      const clickedTunnel = b.tunnels.find((t) => Math.hypot(t.x - wx, t.y - wy) < 26);
      if (clickedTunnel && sel.length > 0) {
        relocateSelectedViaTunnel(b, clickedTunnel.id);
        return;
      }

      // Check if clicking an intact Building to hide / garrison selected foot fighters inside!
      const clickedBuilding = b.obstacles.find(
        (ob) => ob.kind === 'building' && ob.hp > 0 && wx >= ob.x && wx <= ob.x + ob.w && wy >= ob.y && wy <= ob.y + ob.h
      );
      if (clickedBuilding && sel.some((u) => u.kind === 'militia' || u.kind === 'infantry')) {
        garrisonSelectedInBuilding(b, clickedBuilding.id);
        return;
      }

      const enemyHit = b.units.find(
        (u) => u.side === 'enemy' && u.hp > 0 && u.spotted && Math.hypot(u.x - wx, u.y - wy) < 26
      );
      if (enemyHit && sel.length > 0) {
        sel.forEach((u) => {
          u.forcedTargetId = enemyHit.id;
        });
        tacticalAudio.playClick();
        return;
      }

      // Move order down streets (auto-exits buildings cleanly!)
      if (sel.length > 0 && wx >= 10 && wy >= 10 && wx <= WORLD_W - 10 && wy <= WORLD_H - 10) {
        sel.forEach((u, idx) => {
          u.garrisonedInId = null;
          const ox = ((idx % 4) - 1.5) * 24;
          const oy = Math.floor(idx / 4) * 24 - (sel.length > 4 ? 12 : 0);
          u.forcedTargetId = null;
          u.path = computeStreetPath(b, u.x, u.y, wx + ox, wy + oy);
        });
        tacticalAudio.playMove();
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cam = camRef.current;
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      cam.targetZoom = Math.max(0.76, Math.min(2.35, cam.targetZoom * factor));
    };

    const onContext = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContext);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContext);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const asphaltCanvas = makeNoiseTile('#26292B', 20);
    const concreteCanvas = makeNoiseTile('#8A8982', 26);
    const asphaltPat = ctx.createPattern(asphaltCanvas, 'repeat');
    const concretePat = ctx.createPattern(concreteCanvas, 'repeat');

    let rafId = 0;
    let last = performance.now();
    let hudTimer = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) * 0.001);
      last = now;
      const timeSec = now * 0.001;
      const b = battleRef.current;
      const cam = camRef.current;

      // Smooth keyboard panning & zoom
      const panSpd = 460 / cam.zoom;
      if (cam.keys.has('w') || cam.keys.has('arrowup')) cam.cy -= panSpd * dt;
      if (cam.keys.has('s') || cam.keys.has('arrowdown')) cam.cy += panSpd * dt;
      if (cam.keys.has('a') || cam.keys.has('arrowleft')) cam.cx -= panSpd * dt;
      if (cam.keys.has('d') || cam.keys.has('arrowright')) cam.cx += panSpd * dt;
      cam.zoom += (cam.targetZoom - cam.zoom) * 0.16;
      cam.cx = Math.max(120, Math.min(WORLD_W - 120, cam.cx));
      cam.cy = Math.max(100, Math.min(WORLD_H - 100, cam.cy));

      stepStreetBattle(b, dt);

      hudTimer += dt;
      if (hudTimer >= 0.14) {
        hudTimer = 0;
        const pUnits = b.units.filter((u) => u.side === 'player');
        setHud({
          paused: b.paused,
          speed: b.speed,
          phase: b.phase,
          prepIedsLeft: b.prepIedsLeft,
          armedIeds: b.ieds.filter((i) => i.armed && !i.detonated).length,
          ambushHold: b.ambushHold,
          playerMorale: Math.round(b.playerMorale),
          enemyMorale: Math.round(b.enemyMorale),
          lastQuip: b.lastQuip,
          outcomeReason: b.outcomeReason,
          ambushKills: b.ambushKills,
          iedHits: b.iedHits,
          hasGarrisonedSelected: pUnits.some((u) => b.selectedUnitIds.includes(u.id) && u.garrisonedInId && u.hp > 0),
          pAlive: pUnits.filter((u) => u.hp > 0).length,
          eAlive: b.units.filter((u) => u.side === 'enemy' && u.hp > 0).length,
          pZones: b.zones.filter((z) => z.owner === 'player').length,
          breached: b.buildingsBreached,
          cooldowns: Object.fromEntries(
            b.supportOptions.map((o) => [o.id, Math.ceil(b.supportCooldowns[o.id] ?? 0)])
          ),
          outcome: b.outcome,
          kills: b.enemyKills,
          killFeed: b.killFeed.slice(0, 4),
          squads: pUnits.map((u) => ({
            id: u.id,
            name: u.name,
            kind: u.kind,
            role: u.role,
            groupNum: u.groupNum,
            garrisoned: Boolean(u.garrisonedInId),
            concealed: u.concealed,
            hp: Math.round(u.hp),
            suppression: Math.round(u.suppression),
            cover: u.coverState,
            selected: b.selectedUnitIds.includes(u.id),
            moving: u.path.length > 0,
            firing: Boolean(u.targetEnemyId),
          })),
        });
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#121614';
      ctx.fillRect(0, 0, cw, ch);

      const baseScale = Math.max(cw / WORLD_W, ch / WORLD_H) * 0.92;
      const scale = baseScale * cam.zoom;
      const shakeAmp = b.shake * b.shake * 14;
      const sxOff = (Math.random() - 0.5) * shakeAmp;
      const syOff = (Math.random() - 0.5) * shakeAmp;

      ctx.save();
      ctx.translate(cw / 2 + sxOff, ch / 2 + syOff);
      ctx.scale(scale, scale);
      ctx.translate(-cam.cx, -cam.cy);

      // 1. Satellite Ground Texture
      const assets = getGameAssets();
      const groundImg = b.isArid ? assets.aridImg : assets.temperateImg;
      if (groundImg && groundImg.complete && groundImg.naturalWidth > 0) {
        const pat = ctx.createPattern(groundImg, 'repeat');
        if (pat) {
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);
          ctx.fillStyle = b.isArid ? 'rgba(34, 28, 20, 0.22)' : 'rgba(20, 26, 18, 0.25)';
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);
        }
      } else {
        ctx.fillStyle = b.isArid ? '#5C503C' : '#394534';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      // 2. Concrete Sidewalks & Curbs
      for (const sw of b.sidewalks) {
        ctx.fillStyle = b.isArid ? '#8E8473' : '#6A6C67';
        ctx.fillRect(sw.x, sw.y, sw.w, sw.h);
        if (concretePat) {
          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.fillStyle = concretePat;
          ctx.fillRect(sw.x, sw.y, sw.w, sw.h);
          ctx.restore();
        }
      }

      // 3. Textured Asphalt Roads, Lane Markings & Crosswalks
      for (const r of b.roads) {
        ctx.fillStyle = asphaltPat ?? '#26292B';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        // Subtle road shoulder wear
        ctx.strokeStyle = 'rgba(220, 206, 162, 0.34)';
        ctx.lineWidth = r.main ? 2.4 : 1.8;
        ctx.setLineDash([14, 14]);
        ctx.beginPath();
        if (r.vertical) {
          ctx.moveTo(r.x + r.w / 2, r.y);
          ctx.lineTo(r.x + r.w / 2, r.y + r.h);
        } else {
          ctx.moveTo(r.x, r.y + r.h / 2);
          ctx.lineTo(r.x + r.w, r.y + r.h / 2);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const cwRect of b.crosswalks) {
        ctx.fillStyle = 'rgba(228, 224, 210, 0.44)';
        if (cwRect.vertical) {
          for (let x = cwRect.x + 2; x < cwRect.x + cwRect.w - 4; x += 9) {
            ctx.fillRect(x, cwRect.y, 4.5, cwRect.h);
          }
        } else {
          for (let y = cwRect.y + 2; y < cwRect.y + cwRect.h - 4; y += 9) {
            ctx.fillRect(cwRect.x, y, cwRect.w, 4.5);
          }
        }
      }

      // 4. Tank Tread Decals
      for (const tr of b.treads) {
        ctx.save();
        ctx.translate(tr.x, tr.y);
        ctx.rotate(tr.heading);
        ctx.fillStyle = `rgba(14, 14, 12, ${tr.alpha})`;
        const off = tr.wide ? 8 : 6;
        ctx.fillRect(-5, -off, 10, 3);
        ctx.fillRect(-5, off - 3, 10, 3);
        ctx.restore();
      }

      // 5. Blast Craters
      for (const c of b.craters) {
        ctx.save();
        const g = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, c.r * 1.4);
        g.addColorStop(0, c.dark ? 'rgba(12, 10, 8, 0.85)' : 'rgba(22, 18, 14, 0.72)');
        g.addColorStop(0.65, 'rgba(62, 52, 40, 0.45)');
        g.addColorStop(1, 'rgba(62, 52, 40, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Tactical Capture Zones with Animated Radial Progress Arc
      for (const z of b.zones) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fillStyle =
          z.owner === 'player'
            ? 'rgba(72, 156, 224, 0.16)'
            : z.owner === 'enemy'
              ? 'rgba(218, 82, 70, 0.16)'
              : 'rgba(228, 198, 118, 0.10)';
        ctx.fill();
        ctx.strokeStyle =
          z.owner === 'player'
            ? 'rgba(115, 194, 251, 0.65)'
            : z.owner === 'enemy'
              ? 'rgba(240, 117, 104, 0.65)'
              : 'rgba(235, 163, 70, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 6]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Live capture progress ring
        if (Math.abs(z.progress) > 2) {
          const frac = Math.min(1, Math.abs(z.progress) / 100);
          ctx.beginPath();
          ctx.arc(z.x, z.y, z.radius - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
          ctx.strokeStyle = z.progress > 0 ? '#73C2FB' : '#F07568';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        ctx.font = '700 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(8, 12, 11, 0.9)';
        ctx.fillText(z.label, z.x + 1, z.y + z.radius + 16);
        ctx.fillStyle = '#EEF2EA';
        ctx.fillText(z.label, z.x, z.y + z.radius + 15);
        ctx.restore();
      }

      // 7. Destructible Buildings, Walls, Barriers, Wrecks & Mountains
      for (const ob of b.obstacles) {
        drawDetailedObstacle(ctx, ob, b.isArid, concretePat);
        // Subtle green roof outline when player fighters are hidden inside!
        const hasHidden = b.units.some((u) => u.hp > 0 && u.side === 'player' && u.garrisonedInId === ob.id);
        if (hasHidden) {
          ctx.save();
          ctx.strokeStyle = 'rgba(135, 209, 148, 0.85)';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(ob.x + 2, ob.y + 2, ob.w - 4, ob.h - 4);
          ctx.restore();
        }
      }

      // 7b. Linked Subterranean Tunnel Hatches & Buried IEDs (Guerrilla Network!)
      if (b.tunnels.length >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 176, 92, 0.34)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        b.tunnels.forEach((t, idx) => {
          if (idx === 0) ctx.moveTo(t.x, t.y);
          else ctx.lineTo(t.x, t.y);
        });
        ctx.stroke();
        ctx.restore();
      }
      for (const t of b.tunnels) {
        ctx.save();
        ctx.fillStyle = '#1E1A14';
        ctx.beginPath();
        ctx.arc(t.x, t.y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#EBA346';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = '#0A0806';
        ctx.fillRect(t.x - 6, t.y - 6, 12, 12);
        ctx.strokeStyle = 'rgba(235, 163, 70, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(t.x - 6, t.y - 6, 12, 12);
        ctx.font = '700 8.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFE0A6';
        ctx.fillText(t.label, t.x, t.y + 25);
        ctx.restore();
      }
      for (const ied of b.ieds) {
        if (ied.detonated) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 158, 68, 0.52)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(ied.x, ied.y, ied.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#FF9E44';
        ctx.beginPath();
        ctx.arc(ied.x, ied.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0E1211';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.font = '700 8px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFCC80';
        ctx.fillText('IED', ied.x, ied.y - 10);
        ctx.restore();
      }

      // 8. Olive / Pine Trees with Soft Ground Shadows
      for (const tr of b.trees) {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.arc(tr.x + 5, tr.y + 6, tr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.isArid
          ? tr.shade > 0.5 ? '#555C3B' : '#464C31'
          : tr.shade > 0.5 ? '#2F4829' : '#243920';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(130, 150, 92, 0.2)';
        ctx.beginPath();
        ctx.arc(tr.x - tr.r * 0.28, tr.y - tr.r * 0.28, tr.r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }

      // 9. Cover Shield Preview & LOS Cones for Selected Squads!
      const selUnits = b.units.filter((u) => b.selectedUnitIds.includes(u.id) && u.hp > 0);
      if (selUnits.length > 0 && supportModeRef.current === 'none') {
        const cov = evaluateCoverAt(b, cam.mouseWorldX, cam.mouseWorldY);
        if (cov.state !== 'none') {
          ctx.save();
          ctx.fillStyle = cov.state === 'heavy' ? '#4ADE80' : '#F2A33C';
          ctx.beginPath();
          ctx.arc(cam.mouseWorldX, cam.mouseWorldY, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0C1211';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.font = '700 9px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = cov.state === 'heavy' ? '#87E8A8' : '#FFCE6B';
          ctx.fillText(cov.state === 'heavy' ? 'HEAVY COVER' : 'LIGHT COVER', cam.mouseWorldX, cam.mouseWorldY - 12);
          ctx.restore();
        }
      }

      for (const u of selUnits) {
        // Subtle weapon range ring
        ctx.save();
        ctx.strokeStyle = 'rgba(115, 194, 251, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.arc(u.x, u.y, u.range, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Soft directional vision cone (Door Kickers 2 style!)
        ctx.fillStyle = 'rgba(140, 210, 255, 0.055)';
        ctx.beginPath();
        ctx.moveTo(u.x, u.y);
        ctx.arc(u.x, u.y, u.visionRange * 0.78, u.heading - 0.55, u.heading + 0.55);
        ctx.closePath();
        ctx.fill();

        // A* Street Path
        if (u.path.length > 0) {
          ctx.strokeStyle = 'rgba(115, 206, 255, 0.8)';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.moveTo(u.x, u.y);
          u.path.forEach((wp) => ctx.lineTo(wp.x, wp.y));
          ctx.stroke();
          ctx.setLineDash([]);
          const end = u.path[u.path.length - 1];
          ctx.fillStyle = '#9CD6FF';
          ctx.beginPath();
          ctx.arc(end.x, end.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 10. Units + Last-Known Enemy Intel Diamonds
      for (const u of b.units) {
        if (u.hp <= 0) continue;

        // If enemy is hidden behind a building/smoke -> draw amber Last-Known marker instead of revealing exact position!
        if (u.side === 'enemy' && !u.spotted) {
          if (u.lastSeenAge < 12) {
            ctx.save();
            ctx.globalAlpha = Math.max(0.22, 0.75 - u.lastSeenAge / 15);
            ctx.translate(u.lastSeenX, u.lastSeenY);
            ctx.rotate(Math.PI / 4);
            ctx.strokeStyle = '#F2B84B';
            ctx.lineWidth = 2;
            ctx.strokeRect(-7, -7, 14, 14);
            ctx.restore();
            ctx.save();
            ctx.font = '700 8px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(242, 184, 75, 0.78)';
            ctx.fillText('LAST SEEN', u.lastSeenX, u.lastSeenY - 12);
            ctx.restore();
          }
          continue;
        }

        const isSel = b.selectedUnitIds.includes(u.id);
        const key = spriteForKind(u.kind);
        const spr = assets.sprites[key];

        // Ground ring + Cover direction arc!
        ctx.save();
        const isFoot = u.kind === 'infantry' || u.kind === 'militia';
        const ringR =
          u.kind === 'tank'
            ? 24
            : u.kind === 'rocket_truck' || u.kind === 'technical'
              ? 22
              : u.kind === 'drone'
                ? 15
                : isFoot
                  ? 14
                  : 19;
        ctx.beginPath();
        ctx.arc(u.x, u.y, ringR, 0, Math.PI * 2);
        if (isSel) {
          ctx.fillStyle = 'rgba(255, 206, 107, 0.16)';
          ctx.fill();
          ctx.strokeStyle = '#FFCE6B';
          ctx.lineWidth = 2.2;
        } else if (u.concealed && u.side === 'player') {
          ctx.strokeStyle = 'rgba(135, 209, 148, 0.85)';
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1.8;
        } else {
          ctx.strokeStyle =
            u.side === 'player'
              ? u.isNonState
                ? 'rgba(224, 176, 92, 0.85)'
                : 'rgba(98, 178, 240, 0.72)'
              : 'rgba(232, 92, 80, 0.75)';
          ctx.lineWidth = 1.6;
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Directional cover shield arc facing the wall!
        if (u.coverState !== 'none') {
          const ang = Math.atan2(u.coverNormalY, u.coverNormalX);
          ctx.strokeStyle = u.coverState === 'heavy' ? '#4ADE80' : '#F2B84B';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(u.x, u.y, ringR + 3, ang - 0.65, ang + 0.65);
          ctx.stroke();
        }
        ctx.restore();

        // Detached drop shadow & photorealistic sprite with recoil kickback!
        const rx = u.x - Math.cos(u.heading) * u.recoil;
        const ry = u.y - Math.sin(u.heading) * u.recoil;
        const isAir = u.kind === 'jet' || u.kind === 'heli' || u.kind === 'drone';
        const sz =
          u.kind === 'tank'
            ? 46
            : u.kind === 'jet'
              ? 54
              : u.kind === 'heli'
                ? 50
                : u.kind === 'drone'
                  ? 28
                  : u.kind === 'rocket_truck' || u.kind === 'technical'
                    ? 42
                    : isFoot
                      ? 28
                      : 36;

        ctx.save();
        ctx.translate(rx + (isAir ? 14 : 2.5), ry + (isAir ? 18 : 3.5));
        ctx.rotate(u.heading);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * 0.4, sz * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(u.heading);
        if (u.concealed && u.side === 'player') ctx.globalAlpha = 0.78;
        if (spr) {
          ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz);
        } else {
          ctx.fillStyle = u.side === 'player' ? '#4B96D4' : '#C7524A';
          ctx.fillRect(-10, -7, 20, 14);
        }
        if (u.kind === 'heli') {
          ctx.rotate(timeSec * 24);
          ctx.strokeStyle = 'rgba(235, 240, 235, 0.58)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-24, 0);
          ctx.lineTo(24, 0);
          ctx.moveTo(0, -24);
          ctx.lineTo(0, 24);
          ctx.stroke();
        }
        ctx.restore();

        // Compact fighter HP bar + crisp Role / Group pill
        const bw = isFoot ? 26 : 36;
        ctx.fillStyle = 'rgba(8,12,11,0.9)';
        ctx.fillRect(u.x - bw / 2 - 1, u.y + ringR + 2, bw + 2, 4);
        ctx.fillStyle = u.side === 'player' ? (u.isNonState ? '#E0B05C' : '#6FB8F0') : '#E86153';
        ctx.fillRect(u.x - bw / 2, u.y + ringR + 2.5, bw * Math.max(0, u.hp / u.maxHp), 3);

        if (u.side === 'player' && (u.groupNum || u.role === 'rpg' || u.role === 'sniper' || u.role === 'mg')) {
          const roleTag = u.role === 'rpg' ? 'RPG' : u.role === 'sniper' ? 'SNP' : u.role === 'mg' ? 'MG' : '';
          const tag = `${u.groupNum ? `G${u.groupNum} ` : ''}${roleTag}`.trim();
          if (tag) {
            ctx.font = '700 7.5px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = u.concealed ? '#87D194' : '#FFE0A6';
            ctx.fillText(tag, u.x, u.y - ringR - 4);
          }
        }
        if (u.suppression >= 55) {
          ctx.font = '700 7.5px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#F2A33C';
          ctx.fillText('PINNED', u.x, u.y - ringR - 13);
        }
      }

      // 11. Volumetric Smoke Screens (blocks LOS!)
      for (const sm of b.smokes) {
        const fade = sm.life > sm.maxLife - 2.5 ? (sm.maxLife - sm.life) / 2.5 : 1;
        const g = ctx.createRadialGradient(sm.x, sm.y, 4, sm.x, sm.y, sm.radius);
        g.addColorStop(0, `rgba(214, 218, 212, ${0.82 * fade})`);
        g.addColorStop(0.6, `rgba(176, 182, 176, ${0.58 * fade})`);
        g.addColorStop(1, 'rgba(150, 156, 150, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 12. Projectiles & Tracers
      for (const p of b.projectiles) {
        ctx.save();
        if (p.kind === 'bullet') {
          ctx.strokeStyle = '#FFE8A0';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        } else if (p.kind === 'smoke_can') {
          ctx.fillStyle = '#DCE3DE';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = '#FF9547';
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 13. Explosions, Shockwave Rings, Debris, Smoke Plumes, Jet Flybys
      for (const f of b.fx) {
        const prog = f.age / f.maxAge;
        ctx.save();
        if (f.kind === 'jet_pass') {
          ctx.translate(f.x, f.y);
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          const js = assets.sprites.jet;
          if (js) {
            ctx.save();
            ctx.translate(42, 62);
            ctx.globalAlpha = 0.25;
            ctx.drawImage(js, -44, -44, 88, 88);
            ctx.restore();
            ctx.drawImage(js, -54, -54, 108, 108);
          }
        } else if (f.kind === 'explosion') {
          const rad = f.radius * (0.4 + prog * 0.9);
          const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, rad);
          g.addColorStop(0, `rgba(255, 240, 180, ${(1 - prog) * 0.95})`);
          g.addColorStop(0.5, `rgba(255, 130, 38, ${(1 - prog) * 0.72})`);
          g.addColorStop(1, 'rgba(90, 30, 10, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
          ctx.fill();
        } else if (f.kind === 'ring') {
          ctx.strokeStyle = f.color;
          ctx.globalAlpha = (1 - prog) * 0.75;
          ctx.lineWidth = 3 * (1 - prog);
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius * prog, 0, Math.PI * 2);
          ctx.stroke();
        } else if (f.kind === 'debris') {
          ctx.translate(f.x, f.y);
          ctx.rotate(f.angle ?? 0);
          ctx.fillStyle = f.color;
          ctx.globalAlpha = 1 - prog;
          ctx.fillRect(-f.radius, -f.radius * 0.7, f.radius * 2, f.radius * 1.4);
        } else if (f.kind === 'smoke') {
          ctx.fillStyle = f.color;
          ctx.globalAlpha = (1 - prog) * 0.65;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius * (0.7 + prog * 1.1), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = f.color;
          ctx.globalAlpha = 1 - prog;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 14. Floating Combat Numbers
      for (const ft of b.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - ft.age / ft.maxAge);
        ctx.font = '700 10.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.85)';
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 15. Support Call-in / Buried IED Targeting Reticle
      const mode = supportModeRef.current;
      if (mode === 'place_ied') {
        ctx.save();
        ctx.strokeStyle = '#FF9E44';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(cam.mouseWorldX, cam.mouseWorldY, 78, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,158,68,0.12)';
        ctx.fill();
        ctx.font = '700 11px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFCE6B';
        ctx.fillText(
          `CLICK STREET TO BURY IED (${b.prepIedsLeft} LEFT · ESC DONE)`,
          cam.mouseWorldX,
          cam.mouseWorldY - 88
        );
        ctx.restore();
      } else if (mode !== 'none') {
        const activeOpt = b.supportOptions.find((o) => o.id === mode);
        if (activeOpt) {
          const rad = activeOpt.radius > 0 ? activeOpt.radius : 70;
          const col = activeOpt.accent;
          ctx.save();
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(cam.mouseWorldX, cam.mouseWorldY, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = activeOpt.slot === 'smoke' ? 'rgba(214,223,218,0.12)' : 'rgba(255,140,60,0.12)';
          ctx.fill();
          ctx.font = '700 11px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = col;
          ctx.fillText(
            `CLICK TO DEPLOY ${activeOpt.label.toUpperCase()} (ESC CANCEL)`,
            cam.mouseWorldX,
            cam.mouseWorldY - rad - 10
          );
          ctx.restore();
        }
      }

      ctx.restore();

      // Screen-space drag-select box
      if (cam.boxActive && Math.hypot(cam.boxCurX - cam.boxStartX, cam.boxCurY - cam.boxStartY) > 10) {
        ctx.save();
        ctx.strokeStyle = '#87D194';
        ctx.fillStyle = 'rgba(135, 209, 148, 0.14)';
        ctx.lineWidth = 1.5;
        const bx = Math.min(cam.boxStartX, cam.boxCurX);
        const by = Math.min(cam.boxStartY, cam.boxCurY);
        const bw = Math.abs(cam.boxCurX - cam.boxStartX);
        const bh = Math.abs(cam.boxCurY - cam.boxStartY);
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);
        ctx.restore();
      }

      // Pause & Plan subtle amber perimeter frame
      if (b.paused) {
        ctx.save();
        ctx.strokeStyle = 'rgba(235, 163, 70, 0.65)';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 50, cw - 4, ch - 118);
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-[#121614] overflow-hidden select-none">
      <canvas ref={canvasRef} className="w-full h-full cursor-crosshair block" />

      {/* Top Tactical Command Bar */}
      <header className="fixed top-0 left-0 right-0 h-12 bg-[#0F1412]/95 border-b border-[#2E3830] px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onExit(battleRef.current)}
            className="flex items-center gap-1.5 px-3 py-1 bg-[#1A231C] border border-[#3B473D] text-xs text-[#E8EDE5] hover:border-[#D98A2B] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Map
          </button>
          <span className="font-display text-lg font-bold text-[#E8EDE5] truncate">
            {initialBattle.areaName} — Live CQB Battle
          </span>
          <span className="hidden lg:inline px-2 py-0.5 border border-[#3B473D] bg-[#161E19] font-mono text-[9.5px] tracking-wider text-[#D9BE84] whitespace-nowrap">
            {getDoctrineBadgeLabel(initialBattle.doctrine)}
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[#6FB8F0]">You {hud.pAlive}</span>
            <div className="w-14 h-2 bg-[#0A0E0C] border border-[#2E3830]">
              <div className="h-full bg-[#6FB8F0]" style={{ width: `${hud.playerMorale}%` }} />
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#E86153]">Enemy {hud.eAlive}</span>
            <div className="w-14 h-2 bg-[#0A0E0C] border border-[#2E3830]">
              <div className="h-full bg-[#E86153]" style={{ width: `${hud.enemyMorale}%` }} />
            </div>
          </div>
          {!initialBattle.playerIsGuerrilla && (
            <span className="text-[#EBA346]">Zones {hud.pZones}/3</span>
          )}
          {hud.phase === 'prep' && (
            <span className="px-2 py-0.5 bg-[#3B2A14] border border-[#EBA346] text-[#FFE0A6] text-[10px]">
              AMBUSH PREP
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              battleRef.current.paused = !battleRef.current.paused;
              tacticalAudio.playClick();
            }}
            className={`px-2.5 py-1 text-xs font-mono border cursor-pointer flex items-center gap-1.5 ${
              hud.paused
                ? 'bg-[#3B2A14] border-[#EBA346] text-[#FFE0A6]'
                : 'bg-[#1A231C] border-[#2E3830] text-[#E8EDE5] hover:border-[#D98A2B]'
            }`}
            title="Pause & Plan (Space)"
          >
            {hud.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {hud.paused ? 'PAUSED (PLAN)' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={() => {
              battleRef.current.speed = battleRef.current.speed === 1 ? 2 : 1;
              tacticalAudio.playClick();
            }}
            className={`px-2 py-1 text-xs font-mono border cursor-pointer flex items-center gap-1 ${
              hud.speed === 2
                ? 'bg-[#263028] border-[#D98A2B] text-[#EBA346]'
                : 'bg-[#1A231C] border-[#2E3830] text-[#C9CFC6]'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            {hud.speed}x
          </button>
        </div>
      </header>

      {/* Total War-Style Commander Portrait + Live Battle Quip */}
      <div className="fixed top-14 left-3 z-20 flex items-start gap-2.5 pointer-events-none max-w-md">
        <img
          src={pCmdr.portraitUrl}
          alt={pCmdr.name}
          className="w-14 h-14 object-cover border-2 border-[#D98A2B] shadow-xl shrink-0"
        />
        <div className="bg-[#0F1412]/90 border border-[#2E3830] px-2.5 py-1.5 shadow-lg">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold text-[#E8EDE5] leading-none">{pCmdr.name}</span>
            <span className="font-mono text-[9px] text-[#EBA346]">{pCmdr.trait}</span>
          </div>
          {hud.lastQuip && (
            <p className="text-[11px] italic text-[#D4DAD1] mt-1 leading-snug">
              “{hud.lastQuip.text}”
            </p>
          )}
        </div>
      </div>

      {/* Guerrilla Asymmetric Toolkit Strip (Prep IEDs, Hold Fire, Exit House, Exfiltrate!) */}
      {initialBattle.playerIsGuerrilla && (
        <div className="fixed top-[72px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-[#111714]/95 border border-[#D98A2B]/80 px-2.5 py-1 shadow-xl">
          {hud.phase === 'prep' ? (
            <>
              <button
                type="button"
                disabled={hud.prepIedsLeft <= 0}
                onClick={() => setMode(supportMode === 'place_ied' ? 'none' : 'place_ied')}
                className={`flex items-center gap-1 px-2.5 py-1 text-xs font-mono border cursor-pointer disabled:opacity-40 ${
                  supportMode === 'place_ied'
                    ? 'bg-[#402814] border-[#FF9E44] text-[#FFCC80]'
                    : 'bg-[#18211B] border-[#3B473D] text-[#E8EDE5] hover:border-[#FF9E44]'
                }`}
              >
                <Bomb className="w-3.5 h-3.5 text-[#FF9E44]" />
                Place IED ({hud.prepIedsLeft})
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('none');
                  startAmbushCombat(battleRef.current);
                }}
                className="flex items-center gap-1 px-3 py-1 bg-[#D98A2B] text-[#0C1211] font-bold text-xs hover:bg-[#EBA346] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Start Enemy Advance
              </button>
            </>
          ) : (
            <>
              {hud.armedIeds > 0 && (
                <button
                  type="button"
                  onClick={() => detonateClosestIed(battleRef.current)}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-mono bg-[#4A2014] border border-[#FF784E] text-[#FFD0B8] hover:bg-[#61291A] cursor-pointer"
                >
                  <Bomb className="w-3.5 h-3.5" />
                  Detonate ({hud.armedIeds})
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleAmbushHoldFire(battleRef.current)}
                className={`flex items-center gap-1 px-2.5 py-1 text-xs font-mono border cursor-pointer ${
                  hud.ambushHold
                    ? 'bg-[#203324] border-[#87D194] text-[#B3F0BE]'
                    : 'bg-[#3B2614] border-[#EBA346] text-[#FFE0A6]'
                }`}
              >
                {hud.ambushHold ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {hud.ambushHold ? 'Hold Fire (Stealth)' : 'Weapons Free'}
              </button>
              {hud.hasGarrisonedSelected && (
                <button
                  type="button"
                  onClick={() => ungarrisonSelected(battleRef.current)}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-mono bg-[#18211B] border border-[#3B473D] text-[#E8EDE5] hover:border-[#87D194] cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  Exit House
                </button>
              )}
              <button
                type="button"
                onClick={() => exfiltrateBattle(battleRef.current)}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-mono bg-[#243228] border border-[#87D194] text-[#C6F2CE] hover:bg-[#2F4435] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Exfiltrate
              </button>
            </>
          )}
        </div>
      )}

      {/* Top-right Live Kill-Feed & Controls Hint */}
      <div className="fixed top-14 right-3 flex flex-col items-end gap-1 pointer-events-none">
        <div className="bg-[#0F1412]/80 border border-[#2A332C] px-2.5 py-1 font-mono text-[10px] text-[#9BA599]">
          Click Building=Hide · Click Shaft=Tunnel · Ctrl+1–4=Group · Drag-Box Select
        </div>
        {hud.killFeed.map((kf) => (
          <div
            key={kf.id}
            className="bg-[#0F1412]/88 border-r-2 px-2.5 py-1 text-[11px] font-medium"
            style={{ borderColor: kf.color, color: kf.color }}
          >
            {kf.text}
          </div>
        ))}
      </div>

      {/* Bottom CoH-Style Fighter Roster + Control Groups + Targeted Support Strip */}
      <footer className="fixed bottom-0 left-0 right-0 h-[68px] bg-[#0F1412]/96 border-t border-[#2E3830] px-3 flex items-center justify-between gap-3">
        {/* Control Groups + Selectable Individual Fighters */}
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
          <div className="flex flex-col gap-0.5 shrink-0">
            <button
              type="button"
              onClick={selectAllFriendly}
              className="px-2 py-0.5 text-[9.5px] font-mono bg-[#18211B] border border-[#2E3830] text-[#E8EDE5] hover:border-[#D98A2B] cursor-pointer"
            >
              ALL ({hud.pAlive})
            </button>
            <div className="flex gap-0.5">
              {([1, 2, 3, 4] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  title={`Click to select Group ${g} (Ctrl+${g} to assign selected)`}
                  onClick={(e) => {
                    if (e.shiftKey || e.ctrlKey) assignControlGroup(battleRef.current, g);
                    else selectControlGroup(battleRef.current, g);
                  }}
                  className="px-1.5 py-0.5 text-[9px] font-mono bg-[#141C17] border border-[#2C352E] text-[#EBA346] hover:border-[#EBA346] cursor-pointer"
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
          {hud.squads.map((sq, idx) => {
            const dead = sq.hp <= 0;
            return (
              <button
                key={sq.id}
                type="button"
                disabled={dead}
                onClick={() => selectSquad(sq.id)}
                className={`w-[116px] h-[50px] px-2 py-1 text-left border shrink-0 transition-colors cursor-pointer disabled:opacity-35 ${
                  sq.selected
                    ? 'bg-[#253027] border-[#FFCE6B]'
                    : 'bg-[#151C18] border-[#2C352E] hover:border-[#49574C]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold text-[#E8EDE5] truncate">
                    {idx + 1}. {sq.name}
                  </span>
                  {sq.cover !== 'none' && (
                    <Shield
                      className={`w-3 h-3 shrink-0 ${
                        sq.cover === 'heavy' ? 'text-[#4ADE80]' : 'text-[#F2B84B]'
                      }`}
                    />
                  )}
                </div>
                <div className="w-full h-1.5 bg-[#0A0E0C] mt-1">
                  <div
                    className="h-full bg-[#6FB8F0]"
                    style={{ width: `${Math.max(0, sq.hp)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-[8.5px] mt-0.5">
                  <span className={sq.suppression >= 55 ? 'text-[#F2A33C]' : 'text-[#8B9689]'}>
                    {dead ? 'LOST' : sq.suppression >= 55 ? 'PINNED' : sq.firing ? 'ENGAGING' : sq.moving ? 'MOVING' : 'READY'}
                  </span>
                  <span className="text-[#C9CFC6]">{sq.hp}%</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Faction-Doctrine Support Call-Ins */}
        <div className="flex items-center gap-1.5 shrink-0">
          {initialBattle.supportOptions.map((opt) => {
            const cd = hud.cooldowns[opt.id] ?? 0;
            const active = supportMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={cd > 0}
                title={opt.shortDesc}
                onClick={() => {
                  if (opt.targeted) {
                    setMode(active ? 'none' : opt.id);
                  } else {
                    callBattleSupport(battleRef.current, opt.id);
                  }
                }}
                className={`flex items-center gap-1.5 px-2.5 h-[44px] text-xs border cursor-pointer disabled:opacity-40 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#3C2B16] text-[#FFE08E]'
                    : 'bg-[#18221B] border-[#3B473D] text-[#E8EDE5] hover:border-[#D98A2B]'
                }`}
                style={active ? { borderColor: opt.accent } : undefined}
              >
                {renderSupportIcon(opt)}
                {active ? (
                  <span className="flex items-center gap-1">
                    <Target className="w-3.5 h-3.5" /> Aim
                  </span>
                ) : (
                  `${opt.label} ${cd > 0 ? `(${cd}s)` : ''}`
                )}
              </button>
            );
          })}
        </div>
      </footer>

      {/* Victory / Defeat Overlay */}
      {hud.outcome !== 'ongoing' && (
        <div className="fixed inset-0 z-50 bg-black/72 flex items-center justify-center p-4">
          <div className="bg-[#121815] border border-[#D98A2B] p-6 max-w-md w-full text-center shadow-2xl">
            <img
              src={hud.outcome === 'victory' ? pCmdr.portraitUrl : eCmdr.portraitUrl}
              alt="Commander"
              className="w-20 h-20 object-cover mx-auto border-2 border-[#D98A2B]"
            />
            <div className="font-mono text-xs text-[#EBA346] tracking-widest mt-3">
              {hud.outcome === 'victory' ? 'TACTICAL VICTORY' : 'FORCE WITHDRAWN'}
            </div>
            <h2 className="font-display text-4xl font-bold text-[#E8EDE5] mt-0.5">
              {hud.outcome === 'victory' ? 'Victory' : 'Defeat'}
            </h2>
            <p className="text-xs text-[#D4DAD1] mt-2">
              {hud.outcomeReason || `Battle concluded in ${initialBattle.areaName}.`}
            </p>
            <div className="mt-3 pt-3 border-t border-[#2A332C] grid grid-cols-3 gap-2 font-mono text-[11px]">
              <div>
                <div className="text-[#7D887C] text-[9px]">ELIMINATED</div>
                <div className="text-[#87D194] font-bold">{hud.kills}</div>
              </div>
              <div>
                <div className="text-[#7D887C] text-[9px]">IED / AMBUSH</div>
                <div className="text-[#FF9E44] font-bold">{hud.iedHits} / {hud.ambushKills}</div>
              </div>
              <div>
                <div className="text-[#7D887C] text-[9px]">BREACHED</div>
                <div className="text-[#EBA346] font-bold">{hud.breached}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onExit(battleRef.current)}
              className="mt-5 px-5 py-2 bg-[#D98A2B] text-[#0C1211] font-semibold text-sm hover:bg-[#EBA346] cursor-pointer"
            >
              Return to Campaign Map
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
