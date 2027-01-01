import React, { useEffect, useRef } from 'react';
import { geoMercator, geoPath, geoGraticule } from 'd3-geo';
import {
  FactionId,
  GameState,
  MapLayer,
  NatoSymbolType,
  TacticalCombatAnalysis,
  TerrainType,
  TheaterId,
  Unit,
  VisualEffect,
} from '../game/types';
import { COUNTRIES_FC } from '../game/worldGeo';
import { FACTION_BY_ISO, FACTIONS } from '../game/factions';
import { WEAPONS } from '../game/weapons';
import { GAZA_STRIP_POLYGON, THEATER_LIST, THEATERS } from '../game/theaters';
import { areAtWar } from '../game/engine';
import {
  canUnitFireAt,
  geoDist,
  getUnitFireRangeDeg,
  getUnitLonLat,
  getUnitMoveRadiusDeg,
} from '../game/continuousEngine';
import { analyzeTacticalCombat } from '../game/tacticsEngine';
import { getGameAssets, getUnitSpriteKey, isAridTheater } from '../game/assets';

export interface WarRoomHoverInfo {
  unit: Unit | null;
  targetableEnemy: boolean;
  combatAnalysis: TacticalCombatAnalysis | null;
  screenX: number;
  screenY: number;
  lon: number;
  lat: number;
}

export interface ZoomAction {
  factor: number;
  nonce: number;
}

interface WarRoomCanvasProps {
  gameState: GameState;
  activeTheaterId: TheaterId | null;
  mapLayer?: MapLayer;
  zoomAction?: ZoomAction | null;
  effectsRef: React.MutableRefObject<VisualEffect[]>;
  isTitleOrSetup?: boolean;
  onMapClick: (lon: number, lat: number, clickedUnit: Unit | null) => void;
  onTheaterSelect: (theaterId: TheaterId) => void;
  onEnterArea?: (areaName: string, terrain: TerrainType) => void;
  onHover?: (info: WarRoomHoverInfo | null) => void;
}

interface MotionTrack {
  lon: number;
  lat: number;
  targetLon: number;
  targetLat: number;
  heading: number;
  isMoving: boolean;
  trail: Array<{ lon: number; lat: number; alpha: number }>;
}

const graticule = geoGraticule().step([10, 10]);

// Lock repeating satellite terrain textures strictly to geographic lon/lat so they pan & zoom pixel-perfectly with borders and mountains
function createWorldLockedPattern(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  proj: ReturnType<typeof geoMercator>,
  anchorLon: number,
  anchorLat: number,
  degPerTile: number
): CanvasPattern | null {
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  const pat = ctx.createPattern(img, 'repeat');
  if (!pat) return null;
  const p0 = proj([anchorLon, anchorLat]);
  const px = proj([anchorLon + degPerTile, anchorLat]);
  const py = proj([anchorLon, anchorLat - degPerTile]);
  if (p0 && px && py && typeof DOMMatrix !== 'undefined' && typeof pat.setTransform === 'function') {
    const tileW = Math.max(8, Math.abs(px[0] - p0[0]));
    const tileH = Math.max(8, Math.abs(py[1] - p0[1]));
    const mat = new DOMMatrix()
      .translate(p0[0], p0[1])
      .scale(tileW / img.naturalWidth, tileH / img.naturalHeight);
    pat.setTransform(mat);
  }
  return pat;
}

// Draw photorealistic top-down military units with chroma-keyed sprites, detached shadows & rotor blur
function drawPhotorealUnit(
  ctx: CanvasRenderingContext2D,
  symbol: NatoSymbolType,
  category: string,
  isNonState: boolean,
  x: number,
  y: number,
  heading: number,
  scale: number,
  hullColor: string,
  accentColor: string,
  timeSec: number,
  isMoving: boolean,
  isPlayer: boolean,
  isEnemy: boolean,
  phase: number
): boolean {
  const assets = getGameAssets();
  const key = getUnitSpriteKey(symbol, isNonState, category);
  const sprite = key ? assets.sprites[key] : undefined;
  if (!sprite || !key) return false;

  const isAir = symbol === 'air' || symbol === 'helicopter' || symbol === 'drone';
  const baseSize =
    symbol === 'air'
      ? 48
      : symbol === 'helicopter'
        ? 44
        : symbol === 'drone'
          ? 28
          : key === 'artillery'
            ? 44
            : key === 'technical'
              ? 42
              : key === 'militia'
                ? 42
                : symbol === 'armor'
                  ? 42
                  : 38;
  const drawW = baseSize * Math.max(0.85, Math.min(1.25, scale));
  const aspect = sprite.width / Math.max(1, sprite.height);
  const drawH = drawW / aspect;

  // Detached ground shadow for realistic depth/altitude
  ctx.save();
  ctx.translate(x + (isAir ? 13 : 3), y + (isAir ? 17 : 5));
  ctx.rotate(heading);
  ctx.fillStyle = isAir ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.44)';
  ctx.beginPath();
  ctx.ellipse(0, 0, drawW * (isAir ? 0.38 : 0.44), drawH * (isAir ? 0.34 : 0.38), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Distinct faction ground halo: amber/sand for armed groups vs cool steel-blue for nation armies!
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = isPlayer
    ? isNonState
      ? 'rgba(218, 166, 72, 0.24)'
      : 'rgba(72, 152, 224, 0.24)'
    : isEnemy
      ? 'rgba(218, 76, 66, 0.24)'
      : 'rgba(200, 208, 190, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 0, drawW * 0.48, drawW * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(heading);
  if (isMoving && (key === 'infantry' || key === 'militia')) {
    ctx.translate(Math.sin(timeSec * 14 + phase) * 1.6, 0);
  }

  // Jet afterburner exhaust flicker
  if (symbol === 'air') {
    const flick = 0.68 + Math.sin(timeSec * 30 + phase) * 0.28;
    ctx.fillStyle = `rgba(255, 178, 72, ${flick})`;
    ctx.beginPath();
    ctx.moveTo(-drawW * 0.38, -3.2);
    ctx.lineTo(-drawW * (0.58 + flick * 0.12), -2.2);
    ctx.lineTo(-drawW * 0.38, -1.2);
    ctx.moveTo(-drawW * 0.38, 1.2);
    ctx.lineTo(-drawW * (0.58 + flick * 0.12), 2.2);
    ctx.lineTo(-drawW * 0.38, 3.2);
    ctx.fill();
  }

  ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);

  // Subtle rotating radar sweep line for air-defense & EW units
  if (symbol === 'air_defense' || symbol === 'ew') {
    ctx.strokeStyle = '#7EC8F5';
    ctx.lineWidth = 1.6;
    ctx.save();
    ctx.rotate(timeSec * 2.5 + phase);
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Fast spinning rotor blur on top of helicopter sprite
  if (symbol === 'helicopter') {
    ctx.fillStyle = 'rgba(220, 232, 228, 0.12)';
    ctx.beginPath();
    ctx.arc(0, 0, drawW * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.rotate(timeSec * 24 + phase);
    ctx.strokeStyle = 'rgba(235, 240, 235, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-drawW * 0.44, 0);
    ctx.lineTo(drawW * 0.44, 0);
    ctx.moveTo(0, -drawW * 0.44);
    ctx.lineTo(0, drawW * 0.44);
    ctx.stroke();
    ctx.restore();
  }

  // Tiny faction pennant accent bar on rear-right corner for instant IFF readability
  ctx.fillStyle = isPlayer ? '#5BB4F5' : isEnemy ? '#E85A4F' : accentColor || hullColor;
  ctx.fillRect(-drawW * 0.34, drawH * 0.24, 5, 2.5);

  ctx.restore();
  return true;
}

// Draw crisp fallback silhouettes (used only while sprite loads or for naval warships)
function drawTopDownUnit(
  ctx: CanvasRenderingContext2D,
  symbol: NatoSymbolType,
  x: number,
  y: number,
  heading: number,
  scale: number,
  hullColor: string,
  accentColor: string,
  timeSec: number,
  isMoving: boolean,
  isPlayer: boolean,
  isEnemy: boolean,
  phase: number
) {
  ctx.save();
  const s = Math.max(0.85, Math.min(1.4, scale));
  const isAir = symbol === 'air' || symbol === 'helicopter' || symbol === 'drone';

  // Detached ground shadow for airborne units (creates realistic altitude feel!)
  if (isAir) {
    ctx.save();
    ctx.translate(x + 14 * s, y + 18 * s);
    ctx.rotate(heading);
    ctx.scale(s * 0.82, s * 0.82);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    if (symbol === 'air') {
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -14);
      ctx.lineTo(-14, 0);
      ctx.lineTo(-10, 14);
    } else {
      ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(s, s);

  const primary = isPlayer ? '#3C6E99' : isEnemy ? '#8F3C35' : hullColor;
  const darkMetal = '#1B201D';
  const oliveDark = isPlayer ? '#284A69' : isEnemy ? '#5E241F' : '#2C342B';

  switch (symbol) {
    case 'infantry':
    case 'sof':
    case 'insurgent': {
      // Tactical 4-soldier fireteam in diamond wedge formation (realistic top-down silhouettes!)
      const offsets: Array<[number, number, number]> = [
        [7, 0, 0],
        [-1, -6.5, 1.4],
        [-1, 6.5, 2.8],
        [-8.5, 0, 4.1],
      ];
      const uniform = symbol === 'insurgent' ? '#7D6A43' : symbol === 'sof' ? '#2F3833' : primary;
      const helmet = symbol === 'insurgent' ? '#C4A86E' : isPlayer ? '#73B2E3' : isEnemy ? '#DC766E' : accentColor;

      offsets.forEach(([ox, oy, p]) => {
        const stride = isMoving ? Math.sin(timeSec * 14 + p + phase) * 1.9 : Math.sin(timeSec * 2 + p + phase) * 0.25;
        ctx.save();
        ctx.translate(ox + stride, oy);
        // Individual ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-1, 1.5, 4.2, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        // Shoulders & tactical vest
        ctx.fillStyle = uniform;
        ctx.beginPath();
        ctx.ellipse(0, 0, 2.8, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = darkMetal;
        ctx.lineWidth = 0.7;
        ctx.stroke();
        // Backpack
        ctx.fillStyle = oliveDark;
        ctx.fillRect(-3.6, -2.2, 2.0, 4.4);
        // Rifle pointing forward
        ctx.strokeStyle = '#E0E5DC';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0.8, 2.2);
        ctx.lineTo(8.2, 1.2);
        ctx.stroke();
        // Helmet
        ctx.fillStyle = helmet;
        ctx.beginPath();
        ctx.arc(0.4, 0, 2.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = darkMetal;
        ctx.lineWidth = 0.6;
        ctx.stroke();
        ctx.restore();
      });
      break;
    }

    case 'armor': {
      // High-detail top-down Main Battle Tank (Merkava / Abrams / Leopard / T-90M)
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.fillRect(-13, -7.5, 28, 18);
      // Track skirts
      ctx.fillStyle = '#141816';
      ctx.fillRect(-14, -9, 27, 4.2);
      ctx.fillRect(-14, 4.8, 27, 4.2);
      // Sloped hull
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-13, -6.5);
      ctx.lineTo(13, -6.5);
      ctx.lineTo(14.5, 0);
      ctx.lineTo(13, 6.5);
      ctx.lineTo(-13, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = darkMetal;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      // Engine deck vents
      ctx.fillStyle = oliveDark;
      ctx.fillRect(-11.5, -4.5, 5.5, 9);
      // Turret
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(-6, -4.8);
      ctx.lineTo(5, -4.2);
      ctx.lineTo(8.5, 0);
      ctx.lineTo(5, 4.2);
      ctx.lineTo(-6, 4.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = darkMetal;
      ctx.lineWidth = 0.85;
      ctx.stroke();
      // Commander cupola
      ctx.fillStyle = oliveDark;
      ctx.beginPath();
      ctx.arc(-1.5, -1.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
      // Long 120/125mm gun barrel + bore evacuator
      ctx.strokeStyle = '#E8EDE5';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
      ctx.fillStyle = '#B8C0B4';
      ctx.fillRect(13.5, -1.6, 3.2, 3.2);
      break;
    }

    case 'mechanized': {
      // Top-down armored IFV / wheeled combat vehicle
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(-11, -5.5, 24, 13.5);
      // Hull
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-11, -5.5);
      ctx.lineTo(9, -5.5);
      ctx.lineTo(13, 0);
      ctx.lineTo(9, 5.5);
      ctx.lineTo(-11, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = darkMetal;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      // Roof turret
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Autocannon
      ctx.strokeStyle = '#E8EDE5';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(2.5, 0);
      ctx.lineTo(14.5, 0);
      ctx.stroke();
      break;
    }

    case 'artillery':
    case 'mlrs':
    case 'missile': {
      // Top-down HIMARS / Self-propelled howitzer / TEL launcher
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-13, -5.5, 27, 14);
      ctx.fillStyle = oliveDark;
      ctx.fillRect(-13, -6.2, 25, 12.4);
      ctx.strokeStyle = darkMetal;
      ctx.lineWidth = 0.9;
      ctx.strokeRect(-13, -6.2, 25, 12.4);
      // Armored cab
      ctx.fillStyle = primary;
      ctx.fillRect(4, -5.2, 7.5, 10.4);
      // Launcher pod or barrel
      if (symbol === 'artillery') {
        ctx.fillStyle = accentColor;
        ctx.fillRect(-10, -4.2, 11, 8.4);
        ctx.strokeStyle = '#E8EDE5';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(17, 0);
        ctx.stroke();
      } else {
        ctx.fillStyle = symbol === 'missile' ? '#E4E9E0' : accentColor;
        ctx.fillRect(-11.5, -4, 14, 8);
        ctx.strokeStyle = '#D98A2B';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-10, -1.6);
        ctx.lineTo(1.5, -1.6);
        ctx.moveTo(-10, 1.6);
        ctx.lineTo(1.5, 1.6);
        ctx.stroke();
      }
      break;
    }

    case 'air_defense':
    case 'ew': {
      // Rotating radar dish + SAM canisters
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(-9, -6, 20, 14);
      ctx.fillStyle = primary;
      ctx.fillRect(-9, -6, 18, 12);
      ctx.strokeStyle = darkMetal;
      ctx.strokeRect(-9, -6, 18, 12);
      // Rotating radar bar
      ctx.save();
      ctx.rotate(timeSec * 2.2 + phase);
      ctx.strokeStyle = '#8CC8F5';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'air': {
      // Stealth swept-wing fighter jet with glowing afterburners
      const flicker = 0.7 + Math.sin(timeSec * 28 + phase) * 0.25;
      ctx.fillStyle = `rgba(255, 178, 72, ${flicker})`;
      ctx.beginPath();
      ctx.moveTo(-12, -2.6);
      ctx.lineTo(-20 - flicker * 4, -2);
      ctx.lineTo(-12, -1);
      ctx.moveTo(-12, 1);
      ctx.lineTo(-20 - flicker * 4, 2);
      ctx.lineTo(-12, 2.6);
      ctx.fill();

      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(5, -2.8);
      ctx.lineTo(-7, -14);
      ctx.lineTo(-10.5, -13);
      ctx.lineTo(-7.5, -3.5);
      ctx.lineTo(-13, -6);
      ctx.lineTo(-14.5, -4);
      ctx.lineTo(-12, 0);
      ctx.lineTo(-14.5, 4);
      ctx.lineTo(-13, 6);
      ctx.lineTo(-7.5, 3.5);
      ctx.lineTo(-10.5, 13);
      ctx.lineTo(-7, 14);
      ctx.lineTo(5, 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#E8EDE5';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Golden stealth canopy
      ctx.fillStyle = '#EBA346';
      ctx.beginPath();
      ctx.ellipse(6.5, 0, 4, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'helicopter': {
      // Top-down Attack Gunship with fast blurred spinning rotor disc
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(4, -3);
      ctx.lineTo(-3, -2.2);
      ctx.lineTo(-16, -1);
      ctx.lineTo(-16, 1);
      ctx.lineTo(-3, 2.2);
      ctx.lineTo(4, 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = darkMetal;
      ctx.stroke();
      // Stub wings
      ctx.fillStyle = oliveDark;
      ctx.fillRect(-1, -8, 3.5, 16);
      // Translucent rotor blur circle
      ctx.fillStyle = 'rgba(220, 232, 228, 0.14)';
      ctx.beginPath();
      ctx.arc(1, 0, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(1, 0);
      ctx.rotate(timeSec * 22 + phase);
      ctx.strokeStyle = 'rgba(235, 240, 235, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 14);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'drone': {
      // Sleek top-down delta UAV
      ctx.fillStyle = '#D9E0D7';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-9, -10.5);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-9, 10.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (Math.sin(timeSec * 12 + phase) > 0.25) {
        ctx.fillStyle = '#FFE09E';
        ctx.beginPath();
        ctx.arc(4, 0, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'naval': {
      // Top-down naval destroyer / carrier with V-wake
      ctx.strokeStyle = 'rgba(182, 224, 244, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-16, -2);
      ctx.lineTo(-34, -12);
      ctx.moveTo(-16, 2);
      ctx.lineTo(-34, 12);
      ctx.stroke();

      ctx.fillStyle = '#566973';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(8, -5.5);
      ctx.lineTo(-18, -5);
      ctx.lineTo(-18, 5);
      ctx.lineTo(8, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#DCE6EC';
      ctx.lineWidth = 0.85;
      ctx.stroke();
      ctx.fillStyle = primary;
      ctx.fillRect(-5, -3.2, 11, 6.4);
      ctx.fillStyle = '#EBA346';
      ctx.fillRect(-15, -2.5, 6, 5);
      break;
    }
  }

  ctx.restore();
}

export const WarRoomCanvas: React.FC<WarRoomCanvasProps> = ({
  gameState,
  activeTheaterId,
  mapLayer = 'political',
  zoomAction = null,
  effectsRef,
  isTitleOrSetup = false,
  onMapClick,
  onTheaterSelect,
  onEnterArea,
  onHover,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(gameState);
  stateRef.current = gameState;
  const theaterRef = useRef(activeTheaterId);
  theaterRef.current = activeTheaterId;
  const layerRef = useRef<MapLayer>(mapLayer);
  layerRef.current = mapLayer;
  const motionRef = useRef<Map<string, MotionTrack>>(new Map());
  const cratersRef = useRef<Array<{ theaterId: TheaterId; lon: number; lat: number; size: number }>>([]);
  const recordedFxIdsRef = useRef<Set<string>>(new Set());
  const cursorGeoRef = useRef<{ lon: number; lat: number; sx: number; sy: number } | null>(null);

  // Smooth pan/zoom overrides within theater or world view
  const camRef = useRef({
    lon: 34.43,
    lat: 31.44,
    scale: 1200,
    targetLon: 34.43,
    targetLat: 31.44,
    targetScale: 1200,
    lastTheater: '' as string,
  });

  useEffect(() => {
    if (!zoomAction) return;
    camRef.current.targetScale = Math.max(220, Math.min(95000, camRef.current.targetScale * zoomAction.factor));
  }, [zoomAction]);

  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; startLon: number; startLat: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    startLon: 0,
    startLat: 0,
  });

  // Compute exact projection that fits the chosen conflict FULL SCREEN (e.g. Gaza huge & crisp!)
  const fitTheaterCamera = (theaterId: TheaterId | null, width: number, height: number) => {
    if (!theaterId) {
      return { lon: 28, lat: 27, scale: Math.min(width / 3.8, height / 2.2) };
    }
    const th = THEATERS[theaterId];
    const cosLat = Math.max(0.35, Math.cos((th.centerLat * Math.PI) / 180));
    const lonSpanRad = ((th.maxLon - th.minLon) * Math.PI) / 180;
    const latSpanRad = ((th.maxLat - th.minLat) * Math.PI) / 180 / cosLat;
    const scaleX = (width * 0.88) / lonSpanRad;
    const scaleY = (height * 0.82) / latSpanRad;
    return {
      lon: (th.minLon + th.maxLon) / 2,
      lat: (th.minLat + th.maxLat) / 2,
      scale: Math.min(scaleX, scaleY),
    };
  };

  const makeProjection = (width: number, height: number) => {
    return geoMercator()
      .center([camRef.current.lon, camRef.current.lat])
      .scale(camRef.current.scale)
      .translate([width / 2, height / 2]);
  };

  // Hit-test units strictly inside active theater
  const findUnitAtScreen = (sx: number, sy: number, width: number, height: number): Unit | null => {
    const st = stateRef.current;
    const tid = theaterRef.current;
    if (!tid) return null;
    const proj = makeProjection(width, height);
    const th = THEATERS[tid];
    const allowed = th.allowedFactions ? new Set(th.allowedFactions) : null;

    let best: Unit | null = null;
    let bestDist = 30;
    for (const u of st.units) {
      if (u.strength <= 0 || u.theaterId !== tid) continue;
      if (allowed && !allowed.has(u.factionId)) continue;
      const m = motionRef.current.get(u.id);
      const [ulon, ulat] = m ? [m.lon, m.lat] : getUnitLonLat(st, u);
      const pt = proj([ulon, ulat]);
      if (!pt) continue;
      const d = Math.hypot(sx - pt[0], sy - pt[1]);
      if (d < bestDist) {
        bestDist = d;
        best = u;
      }
    }
    return best;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      canvas.setPointerCapture(e.pointerId);
      dragRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        startLon: camRef.current.targetLon,
        startLat: camRef.current.targetLat,
      };
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
        if (dragRef.current.moved) {
          const degPerPx = 57.2957 / camRef.current.scale;
          const cosLat = Math.max(0.35, Math.cos((camRef.current.lat * Math.PI) / 180));
          camRef.current.targetLon = dragRef.current.startLon - dx * degPerPx;
          camRef.current.targetLat = dragRef.current.startLat + dy * degPerPx * cosLat;
          camRef.current.lon = camRef.current.targetLon;
          camRef.current.lat = camRef.current.targetLat;
          return;
        }
      }

      const proj = makeProjection(rect.width, rect.height);
      const geo = proj.invert?.([sx, sy]);
      if (geo) {
        cursorGeoRef.current = { lon: geo[0], lat: geo[1], sx, sy };
        const hoveredUnit = findUnitAtScreen(sx, sy, rect.width, rect.height);
        const st = stateRef.current;
        const sel = st.selectedUnitId ? st.units.find((x) => x.id === st.selectedUnitId) : null;
        const targetableEnemy = Boolean(sel && hoveredUnit && canUnitFireAt(st, sel, hoveredUnit));
        const combatAnalysis = targetableEnemy && sel && hoveredUnit
          ? analyzeTacticalCombat(st, sel, hoveredUnit)
          : null;
        onHover?.({
          unit: hoveredUnit,
          targetableEnemy,
          combatAnalysis,
          screenX: e.clientX,
          screenY: e.clientY,
          lon: geo[0],
          lat: geo[1],
        });
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const moved = dragRef.current.moved;
      dragRef.current.active = false;
      canvas.releasePointerCapture(e.pointerId);
      if (moved) return;

      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const proj = makeProjection(rect.width, rect.height);
      const tid = theaterRef.current;

      if (!tid) {
        // World map click chooses a conflict theater!
        for (const th of THEATER_LIST) {
          const pt = proj([th.centerLon, th.centerLat]);
          if (pt && Math.hypot(sx - pt[0], sy - pt[1]) < 48) {
            onTheaterSelect(th.id);
            return;
          }
        }
        return;
      }

      const geo = proj.invert?.([sx, sy]);
      if (!geo) return;
      const hitUnit = findUnitAtScreen(sx, sy, rect.width, rect.height);
      onMapClick(geo[0], geo[1], hitUnit);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      camRef.current.targetScale = Math.max(220, Math.min(95000, camRef.current.targetScale * factor));
    };

    const onDblClick = (e: MouseEvent) => {
      const tid = theaterRef.current;
      if (!tid || !onEnterArea) return;
      const rect = canvas.getBoundingClientRect();
      const proj = makeProjection(rect.width, rect.height);
      const geo = proj.invert?.([e.clientX - rect.left, e.clientY - rect.top]);
      if (!geo) return;
      const th = THEATERS[tid];
      let nearest = th.landmarks[0];
      let best = Infinity;
      for (const lm of th.landmarks) {
        if (lm.terrain === 'water') continue;
        const d = Math.hypot(lm.lon - geo[0], lm.lat - geo[1]);
        if (d < best) {
          best = d;
          nearest = lm;
        }
      }
      if (nearest) {
        onEnterArea(nearest.name, nearest.terrain ?? 'urban');
      }
    };

    const onContext = (e: MouseEvent) => e.preventDefault();

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);
    canvas.addEventListener('contextmenu', onContext);

    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('contextmenu', onContext);
    };
  }, [onMapClick, onTheaterSelect, onEnterArea, onHover]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const t0 = performance.now();

    const render = (now: number) => {
      const timeSec = (now - t0) * 0.001;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const tid = theaterRef.current;
      const key = `${tid ?? 'world'}_${isTitleOrSetup ? 'menu' : 'play'}`;
      if (camRef.current.lastTheater !== key) {
        const fit = fitTheaterCamera(tid, width, height);
        camRef.current.targetLon = fit.lon;
        camRef.current.targetLat = fit.lat;
        camRef.current.targetScale = fit.scale;
        if (camRef.current.lastTheater === '') {
          camRef.current.lon = fit.lon;
          camRef.current.lat = fit.lat;
          camRef.current.scale = fit.scale;
        }
        camRef.current.lastTheater = key;
      }

      camRef.current.lon += (camRef.current.targetLon - camRef.current.lon) * 0.14;
      camRef.current.lat += (camRef.current.targetLat - camRef.current.lat) * 0.14;
      camRef.current.scale += (camRef.current.targetScale - camRef.current.scale) * 0.14;

      const proj = makeProjection(width, height);
      const pathGen = geoPath(proj, ctx);
      const st = stateRef.current;
      const activeTh = tid ? THEATERS[tid] : null;
      const allowedFactions = activeTh?.allowedFactions ? new Set(activeTh.allowedFactions) : null;

      // 1. Matte Mediterranean / Ocean Bathymetry
      const oceanGrad = ctx.createRadialGradient(width * 0.4, height * 0.4, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.85);
      oceanGrad.addColorStop(0, '#1B343D');
      oceanGrad.addColorStop(1, '#0E1C22');
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle tactical grid coordinate lines (faint, clean — NOT a honeycomb hex grid!)
      if (!tid) {
        ctx.save();
        ctx.beginPath();
        pathGen(graticule());
        ctx.strokeStyle = 'rgba(155, 185, 188, 0.08)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }

      // 2. Real Natural Earth Country Geography with World-Locked Seamless Satellite Terrain Textures
      const assets = getGameAssets();
      const useArid = isAridTheater(tid);
      const texImg = useArid ? assets.aridImg : assets.temperateImg;
      const anchorLon = activeTh ? activeTh.centerLon : 0;
      const anchorLat = activeTh ? activeTh.centerLat : 0;
      const spanLon = activeTh ? activeTh.maxLon - activeTh.minLon : 60;
      const degPerTile = Math.max(0.08, spanLon * 0.48);
      const landPattern = tid
        ? createWorldLockedPattern(ctx, texImg, proj, anchorLon, anchorLat, degPerTile)
        : null;

      for (let i = 0; i < COUNTRIES_FC.features.length; i++) {
        const feat = COUNTRIES_FC.features[i];
        const iso = String(feat.id ?? '').padStart(3, '0');
        const fid: FactionId | undefined = FACTION_BY_ISO[iso];
        ctx.beginPath();
        pathGen(feat);

        if (landPattern && tid) {
          ctx.fillStyle = landPattern;
          ctx.fill();
        }

        // Translucent faction / layer color wash over real world-locked satellite texture
        if (tid === 'gaza') {
          ctx.fillStyle = iso === '376' ? 'rgba(54, 62, 42, 0.44)' : iso === '818' ? 'rgba(66, 56, 38, 0.46)' : 'rgba(42, 46, 34, 0.56)';
        } else if (layerRef.current === 'sanctions' && fid) {
          const sCount = st.factions[fid]?.sanctionedBy.length ?? 0;
          ctx.fillStyle = sCount >= 3 ? 'rgba(110, 38, 34, 0.64)' : sCount >= 1 ? 'rgba(98, 66, 38, 0.52)' : 'rgba(42, 52, 38, 0.46)';
        } else if (layerRef.current === 'topo') {
          ctx.fillStyle = landPattern && tid ? 'rgba(40, 48, 34, 0.24)' : '#3C4233';
        } else if (tid === 'sahel' || tid === 'iran_gulf' || tid === 'red_sea_sudan') {
          ctx.fillStyle = fid && (!allowedFactions || allowedFactions.has(fid)) ? 'rgba(72, 62, 42, 0.34)' : 'rgba(44, 38, 28, 0.54)';
        } else if (fid === st.playerFactionId) {
          ctx.fillStyle = landPattern && tid ? 'rgba(40, 74, 98, 0.40)' : '#324854';
        } else if (fid && areAtWar(st, st.playerFactionId, fid)) {
          ctx.fillStyle = landPattern && tid ? 'rgba(94, 42, 38, 0.42)' : '#4A312E';
        } else {
          ctx.fillStyle = landPattern && tid ? 'rgba(38, 46, 34, 0.42)' : '#363E31';
        }
        ctx.fill();
        ctx.strokeStyle = tid ? 'rgba(225, 228, 210, 0.48)' : 'rgba(205, 214, 195, 0.34)';
        ctx.lineWidth = tid ? 1.3 : 0.7;
        ctx.stroke();
      }

      // 3. Dedicated High-Precision Gaza Strip Map Overlay (fills screen HUGE & razor-sharp, world-locked texture!)
      if (tid === 'gaza') {
        const pts = GAZA_STRIP_POLYGON.map(([lon, lat]) => proj([lon, lat])).filter(Boolean) as Array<[number, number]>;
        if (pts.length > 2) {
          ctx.save();
          ctx.beginPath();
          pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
          ctx.closePath();
          const gPat = createWorldLockedPattern(ctx, assets.aridImg, proj, 34.36, 31.42, 0.18);
          if (gPat) {
            ctx.fillStyle = gPat;
            ctx.fill();
          }
          ctx.fillStyle = 'rgba(92, 76, 56, 0.30)';
          ctx.fill();
          ctx.strokeStyle = '#EBA346';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([7, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          // Salah al-Din Highway & Al-Rashid Coastal Road running through Gaza
          const salahRoad = [
            [34.535, 31.538],
            [34.483, 31.528],
            [34.466, 31.501],
            [34.393, 31.448],
            [34.351, 31.418],
            [34.303, 31.346],
            [34.252, 31.287],
          ].map(([lo, la]) => proj([lo, la])).filter(Boolean) as Array<[number, number]>;
          const coastalRoad = [
            [34.492, 31.564],
            [34.442, 31.524],
            [34.374, 31.454],
            [34.329, 31.418],
            [34.262, 31.351],
            [34.218, 31.304],
          ].map(([lo, la]) => proj([lo, la])).filter(Boolean) as Array<[number, number]>;

          ctx.save();
          [salahRoad, coastalRoad].forEach((rd, rIdx) => {
            ctx.beginPath();
            rd.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
            ctx.strokeStyle = rIdx === 0 ? 'rgba(42, 42, 38, 0.85)' : 'rgba(54, 52, 46, 0.72)';
            ctx.lineWidth = rIdx === 0 ? 5.5 : 3.5;
            ctx.stroke();
            ctx.strokeStyle = rIdx === 0 ? 'rgba(232, 212, 162, 0.65)' : 'rgba(216, 206, 178, 0.45)';
            ctx.lineWidth = 1;
            ctx.setLineDash([6, 6]);
            ctx.stroke();
            ctx.setLineDash([]);
          });
          ctx.restore();
        }
      }

      // 4. Inside Active Conflict Theater: Territory Control Wash, Roads, Craters, Cities & Free-Movement Combat
      if (activeTh) {
        const curLayer = layerRef.current;

        // Soft territory control wash around landmarks (HOI4 / Warno frontline readability)
        if (curLayer === 'political' || curLayer === 'supply') {
          const ctrlRadius = Math.max(46, Math.min(125, width * 0.085));
          for (const lm of activeTh.landmarks) {
            if (lm.terrain === 'water') continue;
            const pt = proj([lm.lon, lm.lat]);
            if (!pt) continue;
            const matchedHex = Object.values(st.hexes).find((h) => h.theaterId === tid && h.label === lm.name);
            const owner = matchedHex?.controller ?? lm.forceController;
            if (!owner) continue;
            if (allowedFactions && !allowedFactions.has(owner)) continue;
            const isPlayerCtrl = owner === st.playerFactionId;
            const isEnemyCtrl = areAtWar(st, st.playerFactionId, owner);
            const g = ctx.createRadialGradient(pt[0], pt[1], 6, pt[0], pt[1], ctrlRadius);
            if (curLayer === 'supply') {
              const isHub = lm.facility === 'capital' || lm.facility === 'supply_hub' || lm.facility === 'port' || lm.facility === 'airbase';
              if (!isHub) continue;
              g.addColorStop(0, 'rgba(130, 206, 148, 0.24)');
              g.addColorStop(1, 'rgba(130, 206, 148, 0)');
            } else if (isPlayerCtrl) {
              g.addColorStop(0, 'rgba(78, 152, 214, 0.26)');
              g.addColorStop(1, 'rgba(78, 152, 214, 0)');
            } else if (isEnemyCtrl) {
              g.addColorStop(0, 'rgba(204, 84, 72, 0.26)');
              g.addColorStop(1, 'rgba(204, 84, 72, 0)');
            } else {
              g.addColorStop(0, 'rgba(182, 186, 160, 0.14)');
              g.addColorStop(1, 'rgba(182, 186, 160, 0)');
            }
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], ctrlRadius, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Persistent battle scorch/crater marks from previous explosions
        for (const cr of cratersRef.current) {
          if (cr.theaterId !== tid) continue;
          const pt = proj([cr.lon, cr.lat]);
          if (!pt) continue;
          ctx.save();
          ctx.fillStyle = 'rgba(22, 18, 14, 0.45)';
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], cr.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(84, 70, 52, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }

        // Connected Road, Highway & Destructible Bridge Network (Supply Flow!)
        const thRoads = (st.roads ?? []).filter((r) => r.theaterId === tid);
        ctx.save();
        if (thRoads.length > 0) {
          for (const rd of thRoads) {
            const pa = proj([rd.fromLon, rd.fromLat]);
            const pb = proj([rd.toLon, rd.toLat]);
            if (!pa || !pb) continue;
            const isSupplyView = curLayer === 'supply';
            ctx.beginPath();
            ctx.moveTo(pa[0], pa[1]);
            ctx.lineTo(pb[0], pb[1]);
            if (rd.status === 'destroyed') {
              ctx.strokeStyle = 'rgba(220, 92, 82, 0.72)';
              ctx.setLineDash([5, 6]);
              ctx.lineWidth = 2.0;
            } else if (rd.kind === 'highway') {
              ctx.strokeStyle = isSupplyView ? 'rgba(235, 163, 70, 0.75)' : 'rgba(218, 204, 174, 0.34)';
              ctx.setLineDash([]);
              ctx.lineWidth = isSupplyView ? 2.6 : 2.0;
            } else if (rd.kind === 'bridge') {
              ctx.strokeStyle = isSupplyView ? 'rgba(115, 194, 251, 0.85)' : 'rgba(165, 205, 224, 0.44)';
              ctx.setLineDash([]);
              ctx.lineWidth = 2.4;
            } else {
              ctx.strokeStyle = isSupplyView ? 'rgba(195, 185, 145, 0.45)' : 'rgba(195, 190, 170, 0.2)';
              ctx.setLineDash([6, 5]);
              ctx.lineWidth = 1.4;
            }
            ctx.stroke();
            ctx.setLineDash([]);

            // Draw bridge icon or red X when blown
            if (rd.kind === 'bridge') {
              const mx = (pa[0] + pb[0]) / 2;
              const my = (pa[1] + pb[1]) / 2;
              ctx.fillStyle = rd.status === 'destroyed' ? '#C84B3E' : '#1E2D38';
              ctx.strokeStyle = rd.status === 'destroyed' ? '#FFD0CC' : '#73C2FB';
              ctx.lineWidth = 1.1;
              ctx.fillRect(mx - 5, my - 4, 10, 8);
              ctx.strokeRect(mx - 5, my - 4, 10, 8);
              if (rd.status === 'destroyed') {
                ctx.beginPath();
                ctx.moveTo(mx - 3, my - 2.5);
                ctx.lineTo(mx + 3, my + 2.5);
                ctx.moveTo(mx + 3, my - 2.5);
                ctx.lineTo(mx - 3, my + 2.5);
                ctx.stroke();
              }
            }
          }
        } else {
          ctx.strokeStyle = 'rgba(205, 198, 176, 0.16)';
          ctx.lineWidth = 1.6;
          for (let i = 0; i < activeTh.landmarks.length - 1; i++) {
            const a = activeTh.landmarks[i];
            const b = activeTh.landmarks[i + 1];
            if (Math.hypot(a.lon - b.lon, a.lat - b.lat) > (activeTh.maxLon - activeTh.minLon) * 0.45) continue;
            const pa = proj([a.lon, a.lat]);
            const pb = proj([b.lon, b.lat]);
            if (!pa || !pb) continue;
            ctx.beginPath();
            ctx.moveTo(pa[0], pa[1]);
            ctx.lineTo(pb[0], pb[1]);
            ctx.stroke();
          }
        }

        // Draw Supply Hubs & Fuel Depots (expanded convoy rings when Supply layer is active!)
        const thHubs = (st.supplyHubs ?? []).filter((h) => h.theaterId === tid);
        for (const hub of thHubs) {
          const hp = proj([hub.lon, hub.lat]);
          if (!hp) continue;
          const isPl = hub.controller === st.playerFactionId;
          if (curLayer === 'supply') {
            const span = activeTh.maxLon - activeTh.minLon;
            const reachDeg = span * (0.28 + hub.motorization * 0.14);
            const edge = proj([hub.lon + reachDeg / Math.cos((activeTh.centerLat * Math.PI) / 180), hub.lat]);
            if (edge) {
              const rPx = Math.abs(edge[0] - hp[0]);
              ctx.beginPath();
              ctx.arc(hp[0], hp[1], rPx, 0, Math.PI * 2);
              ctx.fillStyle = hub.disrupted
                ? 'rgba(200, 75, 62, 0.08)'
                : isPl
                  ? 'rgba(75, 158, 109, 0.09)'
                  : 'rgba(217, 138, 43, 0.07)';
              ctx.strokeStyle = hub.disrupted
                ? 'rgba(200, 75, 62, 0.45)'
                : isPl
                  ? 'rgba(135, 209, 148, 0.5)'
                  : 'rgba(235, 163, 70, 0.4)';
              ctx.lineWidth = 1.2;
              ctx.setLineDash([4, 4]);
              ctx.fill();
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
          // Compact fuel/depot diamond badge
          ctx.save();
          ctx.translate(hp[0] + 12, hp[1] - 12);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = hub.disrupted ? '#C84B3E' : isPl ? '#D98A2B' : '#4B89B8';
          ctx.fillRect(-4, -4, 8, 8);
          ctx.strokeStyle = '#0C1211';
          ctx.lineWidth = 1;
          ctx.strokeRect(-4, -4, 8, 8);
          ctx.restore();
        }
        ctx.restore();

        // Air defense / radar coverage domes when coverage layer active
        if (curLayer === 'coverage') {
          for (const u of st.units) {
            if (u.strength <= 0 || u.theaterId !== tid) continue;
            if (allowedFactions && !allowedFactions.has(u.factionId)) continue;
            const w = WEAPONS[u.weaponId];
            if (!w || (w.category !== 'air_defense' && w.category !== 'ew' && w.category !== 'air')) continue;
            const [ulon, ulat] = getUnitLonLat(st, u);
            const pt = proj([ulon, ulat]);
            const edgeDeg = getUnitFireRangeDeg({ ...u, hasAttacked: false, ammo: 100 });
            const edge = proj([ulon + edgeDeg / Math.cos((activeTh.centerLat * Math.PI) / 180), ulat]);
            if (!pt || !edge) continue;
            const rPx = Math.abs(edge[0] - pt[0]);
            const isPl = u.factionId === st.playerFactionId;
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], rPx, 0, Math.PI * 2);
            ctx.fillStyle = isPl ? 'rgba(92, 180, 240, 0.08)' : 'rgba(232, 98, 86, 0.08)';
            ctx.strokeStyle = isPl ? 'rgba(92, 180, 240, 0.42)' : 'rgba(232, 98, 86, 0.42)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }

        // Topographic cities with street grids, mountain ridges, forest canopies & labels
        for (const lm of activeTh.landmarks) {
          const pt = proj([lm.lon, lm.lat]);
          if (!pt) continue;
          ctx.save();

          if (lm.terrain === 'mountain') {
            // Shaded relief mountain peak cluster
            const peaks: Array<[number, number, number]> = [
              [-14, 4, 14],
              [2, -6, 20],
              [15, 5, 13],
            ];
            peaks.forEach(([ox, oy, h]) => {
              const px = pt[0] + ox;
              const py = pt[1] + oy;
              // Sunlit left slope
              ctx.fillStyle = useArid ? '#8E7D65' : '#6A7268';
              ctx.beginPath();
              ctx.moveTo(px, py - h);
              ctx.lineTo(px - h * 0.9, py + h * 0.35);
              ctx.lineTo(px + 2, py + h * 0.35);
              ctx.closePath();
              ctx.fill();
              // Shaded right slope
              ctx.fillStyle = useArid ? '#524738' : '#3A4038';
              ctx.beginPath();
              ctx.moveTo(px, py - h);
              ctx.lineTo(px + 2, py + h * 0.35);
              ctx.lineTo(px + h * 0.9, py + h * 0.35);
              ctx.closePath();
              ctx.fill();
              // Subtle ridge snow/rock highlight
              ctx.fillStyle = useArid ? 'rgba(228, 214, 184, 0.4)' : 'rgba(226, 232, 230, 0.48)';
              ctx.beginPath();
              ctx.moveTo(px, py - h);
              ctx.lineTo(px - h * 0.28, py - h * 0.35);
              ctx.lineTo(px + h * 0.14, py - h * 0.42);
              ctx.closePath();
              ctx.fill();
            });
          } else if (lm.terrain === 'forest') {
            // Dense aerial pine/olive tree canopy cluster
            for (let t = 0; t < 11; t++) {
              const ang = t * 2.399 + lm.lon * 7;
              const rad = 6 + (t % 4) * 5.2;
              const tx = pt[0] + Math.cos(ang) * rad;
              const ty = pt[1] + Math.sin(ang) * rad * 0.72;
              ctx.fillStyle = t % 2 === 0 ? 'rgba(40, 68, 38, 0.75)' : 'rgba(54, 86, 44, 0.68)';
              ctx.beginPath();
              ctx.arc(tx, ty, 4 + (t % 3) * 1.4, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (lm.terrain === 'urban' || lm.facility === 'capital' || lm.facility === 'city') {
            // Realistic aerial city block + asphalt street grid footprint!
            const sz = lm.facility === 'capital' ? 30 : lm.facility === 'city' ? 22 : 16;
            const half = sz / 2;
            ctx.fillStyle = useArid ? 'rgba(92, 82, 66, 0.65)' : 'rgba(60, 64, 60, 0.68)';
            ctx.fillRect(pt[0] - half, pt[1] - half * 0.72, sz, sz * 0.72);
            // Cross streets
            ctx.strokeStyle = 'rgba(28, 30, 28, 0.78)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(pt[0] - half, pt[1] - 2);
            ctx.lineTo(pt[0] + half, pt[1] - 2);
            ctx.moveTo(pt[0] - half, pt[1] + 5);
            ctx.lineTo(pt[0] + half, pt[1] + 5);
            ctx.moveTo(pt[0] - 4, pt[1] - half * 0.72);
            ctx.lineTo(pt[0] - 4, pt[1] + half * 0.72);
            ctx.moveTo(pt[0] + 6, pt[1] - half * 0.72);
            ctx.lineTo(pt[0] + 6, pt[1] + half * 0.72);
            ctx.stroke();
            // Rooftop building blocks inside the street grid
            ctx.fillStyle = useArid ? 'rgba(182, 166, 138, 0.72)' : 'rgba(148, 154, 148, 0.66)';
            for (let b = 0; b < 8; b++) {
              const bx = pt[0] - half + 2 + (b % 4) * (sz / 4);
              const by = pt[1] - half * 0.72 + 2 + Math.floor(b / 4) * (sz * 0.36);
              ctx.fillRect(bx, by, sz / 4 - 4, sz * 0.28);
            }
          }

          // Landmark pin & crisp readable label
          ctx.fillStyle = lm.facility === 'capital' ? '#FFE5A8' : '#E8EDE5';
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], lm.facility === 'capital' ? 3.4 : 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = `${lm.facility === 'capital' || lm.facility === 'city' ? '700 12px' : '600 10.5px'} "Manrope", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(8, 12, 11, 0.92)';
          ctx.fillText(lm.name, pt[0] + 1, pt[1] + 17.8);
          ctx.fillStyle = '#F2F6EE';
          ctx.fillText(lm.name, pt[0], pt[1] + 17);
          ctx.restore();
        }

        // Selected Unit: Free-Form Movement Ring + Weapon Fire Range + Cursor Waypoint Preview
        const selected = st.selectedUnitId ? st.units.find((u) => u.id === st.selectedUnitId && u.theaterId === tid) : null;
        if (selected && selected.factionId === st.playerFactionId) {
          const m = motionRef.current.get(selected.id);
          const [slon, slat] = m ? [m.lon, m.lat] : getUnitLonLat(st, selected);
          const sp = proj([slon, slat]);
          if (sp) {
            const moveDeg = getUnitMoveRadiusDeg(selected);
            const fireDeg = getUnitFireRangeDeg(selected);
            const moveEdge = proj([slon + moveDeg / Math.cos((activeTh.centerLat * Math.PI) / 180), slat]);
            const fireEdge = proj([slon + fireDeg / Math.cos((activeTh.centerLat * Math.PI) / 180), slat]);

            // Fire range circle (subtle red dashed)
            if (fireEdge && fireDeg > 0) {
              const fr = Math.abs(fireEdge[0] - sp[0]);
              ctx.save();
              ctx.beginPath();
              ctx.arc(sp[0], sp[1], fr, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(235, 102, 82, 0.45)';
              ctx.fillStyle = 'rgba(235, 102, 82, 0.04)';
              ctx.lineWidth = 1.4;
              ctx.setLineDash([6, 6]);
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }

            // Free movement circle (clean crisp blue!)
            if (moveEdge && moveDeg > 0) {
              const mr = Math.abs(moveEdge[0] - sp[0]);
              ctx.save();
              ctx.beginPath();
              ctx.arc(sp[0], sp[1], mr, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(75, 156, 224, 0.11)';
              ctx.strokeStyle = 'rgba(116, 194, 250, 0.78)';
              ctx.lineWidth = 1.8;
              ctx.fill();
              ctx.stroke();
              ctx.restore();

              // Live curved movement order arrow toward cursor!
              if (cursorGeoRef.current) {
                const d = geoDist(activeTh.id, slon, slat, cursorGeoRef.current.lon, cursorGeoRef.current.lat);
                if (d > moveDeg * 0.08 && d <= moveDeg * 1.05) {
                  const cp = proj([cursorGeoRef.current.lon, cursorGeoRef.current.lat]);
                  if (cp) {
                    ctx.save();
                    ctx.beginPath();
                    ctx.moveTo(sp[0], sp[1]);
                    ctx.lineTo(cp[0], cp[1]);
                    ctx.strokeStyle = 'rgba(130, 206, 255, 0.8)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([5, 5]);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(cp[0], cp[1], 5, 0, Math.PI * 2);
                    ctx.strokeStyle = '#9CD6FF';
                    ctx.setLineDash([]);
                    ctx.stroke();
                    ctx.restore();
                  }
                }
              }
            }
          }
        }

        // Update smooth free-form motion trails & render TOP-DOWN units (ONLY conflict factions visible!)
        const motionMap = motionRef.current;
        const aliveIds = new Set<string>();
        const visibleUnits = st.units.filter(
          (u) => u.strength > 0 && u.theaterId === tid && (!allowedFactions || allowedFactions.has(u.factionId))
        );

        visibleUnits.forEach((u, idx) => {
          aliveIds.add(u.id);
          const [tlon, tlat] = getUnitLonLat(st, u);
          let m = motionMap.get(u.id);
          if (!m) {
            m = {
              lon: tlon,
              lat: tlat,
              targetLon: tlon,
              targetLat: tlat,
              heading: u.heading !== undefined ? -u.heading : (u.factionId === st.playerFactionId ? 0 : Math.PI),
              isMoving: false,
              trail: [],
            };
            motionMap.set(u.id, m);
          } else {
            m.targetLon = tlon;
            m.targetLat = tlat;
            const dLon = m.targetLon - m.lon;
            const dLat = m.targetLat - m.lat;
            const d = Math.hypot(dLon, dLat);
            if (d > (activeTh.maxLon - activeTh.minLon) * 0.002) {
              m.heading = Math.atan2(-dLat, dLon); // canvas Y is inverted!
              const step = 0.085;
              m.lon += dLon * step;
              m.lat += dLat * step;
              m.isMoving = true;
              if (Math.random() < 0.45) {
                m.trail.push({ lon: m.lon, lat: m.lat, alpha: 0.55 });
                if (m.trail.length > 26) m.trail.shift();
              }
            } else {
              m.lon = m.targetLon;
              m.lat = m.targetLat;
              m.isMoving = false;
            }
          }

          // Fade tracks/contrails smoothly
          m.trail = m.trail.filter((pt) => {
            pt.alpha -= 0.006;
            return pt.alpha > 0.02;
          });

          const pt = proj([m.lon, m.lat]);
          if (!pt) return;
          const w = WEAPONS[u.weaponId];
          const fDef = FACTIONS[u.factionId];
          if (!w || !fDef) return;

          // Draw subtle fading tread/contrail/wake trail behind unit
          if (m.trail.length > 1) {
            ctx.save();
            for (let ti = 1; ti < m.trail.length; ti++) {
              const p0 = proj([m.trail[ti - 1].lon, m.trail[ti - 1].lat]);
              const p1 = proj([m.trail[ti].lon, m.trail[ti].lat]);
              if (!p0 || !p1) continue;
              ctx.beginPath();
              ctx.moveTo(p0[0], p0[1]);
              ctx.lineTo(p1[0], p1[1]);
              ctx.strokeStyle =
                w.airborne
                  ? `rgba(235, 242, 248, ${m.trail[ti].alpha * 0.45})`
                  : w.naval
                    ? `rgba(175, 224, 242, ${m.trail[ti].alpha * 0.45})`
                    : `rgba(210, 198, 168, ${m.trail[ti].alpha * 0.35})`;
              ctx.lineWidth = w.airborne ? 1.5 : 2.2;
              ctx.stroke();
            }
            ctx.restore();
          }

          // Smooth circling flight path for airborne fighters & drones!
          let drawX = pt[0];
          let drawY = pt[1];
          let drawHeading = m.heading;
          if (!m.isMoving && (w.natoSymbol === 'air' || w.natoSymbol === 'drone')) {
            const orbitR = w.natoSymbol === 'air' ? 22 : 13;
            const ang = timeSec * (w.natoSymbol === 'air' ? 1.25 : 1.7) + idx;
            drawX += Math.cos(ang) * orbitR;
            drawY += Math.sin(ang) * orbitR * 0.68;
            drawHeading = ang + Math.PI / 2;
          } else if (!m.isMoving && w.natoSymbol === 'helicopter') {
            drawY += Math.sin(timeSec * 1.9 + idx) * 3;
          }

          const isPlayer = u.factionId === st.playerFactionId;
          const isEnemy = areAtWar(st, st.playerFactionId, u.factionId);
          const isSelected = st.selectedUnitId === u.id;
          const isLockable = Boolean(selected && canUnitFireAt(st, selected, u));
          const isConcealed = Boolean(u.concealed && !u.spotted);
          const supp = u.suppression ?? 0;
          const jammed = (u.jammedTurns ?? 0) > 0;

          // Selection / Ready / Enemy-Target-Lock ground ring
          ctx.save();
          if (isSelected) {
            ctx.strokeStyle = '#FFCE6B';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(drawX, drawY, 24, 0, Math.PI * 2);
            ctx.stroke();
          } else if (isLockable) {
            const p = 24 + Math.sin(timeSec * 7) * 2.5;
            ctx.strokeStyle = '#FF5E47';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(drawX, drawY, p, 0, Math.PI * 2);
            ctx.stroke();
          } else if (isPlayer && isConcealed) {
            ctx.strokeStyle = 'rgba(135, 209, 148, 0.72)';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(drawX, drawY, 22, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (isPlayer && (!u.hasAttacked || u.moveLeft > 0.2)) {
            ctx.strokeStyle = 'rgba(104, 184, 245, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(drawX, drawY, 21, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();

          // Render photorealistic chroma-keyed top-down unit sprite (militia / technical / rocket truck / MBT / jet / heli)
          ctx.save();
          if (isConcealed) ctx.globalAlpha = isEnemy ? 0.62 : 0.78;
          const drewSprite = drawPhotorealUnit(
            ctx,
            w.natoSymbol,
            w.category,
            Boolean(fDef.isNonState),
            drawX,
            drawY,
            drawHeading,
            1.1,
            fDef.color,
            fDef.accentColor,
            timeSec,
            m.isMoving,
            isPlayer,
            isEnemy,
            idx * 1.7
          );
          if (!drewSprite) {
            drawTopDownUnit(
              ctx,
              w.natoSymbol,
              drawX,
              drawY,
              drawHeading,
              1.18,
              fDef.color,
              fDef.accentColor,
              timeSec,
              m.isMoving,
              isPlayer,
              isEnemy,
              idx * 1.7
            );
          }
          ctx.restore();

          // SPOTTED amber recon diamond above target
          if (u.spotted && isEnemy) {
            ctx.save();
            ctx.translate(drawX, drawY - 24);
            ctx.rotate(Math.PI / 4);
            ctx.fillStyle = '#F2B84B';
            ctx.fillRect(-3.5, -3.5, 7, 7);
            ctx.restore();
          }

          // Status mini-tag above unit (HIDDEN / JAMMED / PINNED)
          const topTag = jammed ? 'JAMMED' : supp >= 55 ? 'PINNED' : isConcealed ? (isEnemy ? 'AMBUSH?' : 'HIDDEN') : '';
          if (topTag) {
            ctx.save();
            ctx.font = '700 8.5px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(8, 12, 11, 0.9)';
            ctx.fillText(topTag, drawX + 0.5, drawY - 19.5);
            ctx.fillStyle = jammed ? '#C4B5FD' : supp >= 55 ? '#FF9A4D' : isEnemy ? '#F2B84B' : '#87D194';
            ctx.fillText(topTag, drawX, drawY - 20);
            ctx.restore();
          }

          // Minimal HP bar + Suppression/Pin bar + name badge
          ctx.save();
          const bw = 34;
          const pct = Math.max(0, Math.min(1, u.strength / 100));
          ctx.fillStyle = 'rgba(8, 12, 11, 0.88)';
          ctx.fillRect(drawX - bw / 2 - 1, drawY + 18, bw + 2, 5);
          ctx.fillStyle = isPlayer ? '#6FB8F0' : isEnemy ? '#E86153' : '#C9CFC6';
          ctx.fillRect(drawX - bw / 2, drawY + 19, bw * pct, 3);
          if (supp >= 12) {
            const spct = Math.min(1, supp / 100);
            ctx.fillStyle = 'rgba(8, 12, 11, 0.85)';
            ctx.fillRect(drawX - bw / 2 - 1, drawY + 23, bw + 2, 3);
            ctx.fillStyle = '#F2A33C';
            ctx.fillRect(drawX - bw / 2, drawY + 23.5, bw * spct, 2);
          }
          ctx.font = '600 9.5px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          const nameY = supp >= 12 ? drawY + 35 : drawY + 32;
          ctx.fillStyle = 'rgba(8, 12, 11, 0.9)';
          ctx.fillText(w.shortName, drawX + 0.6, nameY + 0.6);
          ctx.fillStyle = isSelected ? '#FFCE6B' : '#EDF2EA';
          ctx.fillText(w.shortName, drawX, nameY);
          ctx.restore();
        });

        for (const k of motionMap.keys()) {
          if (!aliveIds.has(k)) motionMap.delete(k);
        }
      } else {
        // World Map Theater Selector Markers
        const pulse = (now % 2400) / 2400;
        for (const th of THEATER_LIST) {
          const pt = proj([th.centerLon, th.centerLat]);
          if (!pt) continue;
          const conflict = st.activeConflicts.find((c) => c.theaterId === th.id);
          if (conflict) {
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], 10 + pulse * 26, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(235, 163, 70, ${(1 - pulse) * 0.7})`;
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
          ctx.fillStyle = conflict ? '#EBA346' : '#71B057';
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0C1211';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          const label = th.shortName.toUpperCase();
          ctx.font = '700 11px "Barlow Condensed", sans-serif';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(13, 19, 17, 0.92)';
          ctx.fillRect(pt[0] - tw / 2 - 8, pt[1] + 9, tw + 16, 18);
          ctx.strokeStyle = conflict ? 'rgba(235, 163, 70, 0.65)' : 'rgba(100, 120, 102, 0.6)';
          ctx.strokeRect(pt[0] - tw / 2 - 8, pt[1] + 9, tw + 16, 18);
          ctx.fillStyle = '#EEF2EC';
          ctx.textAlign = 'center';
          ctx.fillText(label, pt[0], pt[1] + 22);
        }
      }

      // 5. Combat Visual Effects (missiles, artillery shells, tracer rounds, shockwave explosions)
      const keepFx: VisualEffect[] = [];
      for (const fx of effectsRef.current) {
        const age = now - fx.startedAt;
        if (age > fx.durationMs) continue;
        keepFx.push(fx);
        const prog = Math.max(0, Math.min(1, age / fx.durationMs));
        const pf = proj([fx.fromLon, fx.fromLat]);
        const pt = proj([fx.toLon, fx.toLat]);
        if (!pf || !pt) continue;

        ctx.save();
        if (fx.kind === 'missile' || fx.kind === 'drone' || fx.kind === 'airstrike') {
          const midX = (pf[0] + pt[0]) / 2;
          const midY = (pf[1] + pt[1]) / 2 - Math.min(80, Math.hypot(pt[0] - pf[0], pt[1] - pf[1]) * 0.35);
          ctx.beginPath();
          ctx.moveTo(pf[0], pf[1]);
          ctx.quadraticCurveTo(midX, midY, pt[0], pt[1]);
          ctx.strokeStyle = fx.color;
          ctx.globalAlpha = 1 - prog * 0.4;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          const wx = (1 - prog) * (1 - prog) * pf[0] + 2 * (1 - prog) * prog * midX + prog * prog * pt[0];
          const wy = (1 - prog) * (1 - prog) * pf[1] + 2 * (1 - prog) * prog * midY + prog * prog * pt[1];
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#FFF2BE';
          ctx.beginPath();
          ctx.arc(wx, wy, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (fx.kind === 'tracer') {
          ctx.beginPath();
          ctx.moveTo(pf[0], pf[1]);
          ctx.lineTo(pt[0], pt[1]);
          ctx.strokeStyle = fx.color;
          ctx.globalAlpha = 1 - prog;
          ctx.lineWidth = 3;
          ctx.stroke();
        } else if (fx.kind === 'explosion' || fx.kind === 'capture') {
          if (fx.kind === 'explosion' && !recordedFxIdsRef.current.has(fx.id)) {
            recordedFxIdsRef.current.add(fx.id);
            cratersRef.current.push({ theaterId: fx.theaterId, lon: fx.toLon, lat: fx.toLat, size: 6 + Math.random() * 6 });
            if (cratersRef.current.length > 50) cratersRef.current.shift();
          }
          const rad = 8 + prog * 36;
          ctx.fillStyle = fx.kind === 'explosion' ? `rgba(255, 160, 64, ${(1 - prog) * 0.45})` : 'transparent';
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = fx.color;
          ctx.globalAlpha = 1 - prog;
          ctx.lineWidth = 2.6;
          ctx.stroke();
          if (fx.label) {
            ctx.font = '700 13px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#FFF2C8';
            ctx.fillText(fx.label, pt[0], pt[1] - 18 - prog * 24);
          }
        }
        ctx.restore();
      }
      effectsRef.current = keepFx;

      // Subtle Live Day/Night & Weather Atmosphere Grade across active map
      if (!isTitleOrSetup && st.activeTheaterId) {
        const hrs = (((st.simTimeHours ?? 10) % 24) + 24) % 24;
        if (hrs < 5.5 || hrs >= 19.5) {
          ctx.fillStyle = 'rgba(12, 22, 42, 0.28)';
          ctx.fillRect(0, 0, width, height);
        } else if (hrs < 7.5 || hrs >= 17.5) {
          ctx.fillStyle = 'rgba(140, 82, 34, 0.10)';
          ctx.fillRect(0, 0, width, height);
        }
        if (st.weather === 'dust_fog') {
          ctx.fillStyle = 'rgba(168, 134, 88, 0.11)';
          ctx.fillRect(0, 0, width, height);
        } else if (st.weather === 'rain_mud') {
          ctx.fillStyle = 'rgba(64, 84, 102, 0.10)';
          ctx.fillRect(0, 0, width, height);
          ctx.strokeStyle = 'rgba(185, 208, 228, 0.18)';
          ctx.lineWidth = 1;
          const rainOff = (now * 0.45) % 48;
          ctx.beginPath();
          for (let rx = -48; rx < width + 48; rx += 64) {
            for (let ry = -48; ry < height + 48; ry += 72) {
              const x0 = rx + ((ry * 0.3 + rainOff) % 64);
              const y0 = ry + rainOff;
              ctx.moveTo(x0, y0);
              ctx.lineTo(x0 - 5, y0 + 16);
            }
          }
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [effectsRef, isTitleOrSetup]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full cursor-crosshair block"
      aria-label="Frontline Atlas free-movement tactical theater map"
    />
  );
};
