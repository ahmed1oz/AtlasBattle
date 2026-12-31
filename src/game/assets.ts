// Loads generated photorealistic top-down sprites & seamless satellite terrain textures
// Uses exact timestamped paths returned by generate_image and runs fast offscreen chroma-key despill

export const ASSET_URLS = {
  mbt: '/src/assets/images/sprite_mbt_1798752690501.jpg',
  infantry: '/src/assets/images/sprite_infantry_1798752690697.jpg',
  jet: '/src/assets/images/sprite_jet_1798752691044.jpg',
  heli: '/src/assets/images/sprite_heli_1798752692478.jpg',
  technical: '/src/assets/images/sprite_technical_1798753999716.jpg',
  militia: '/src/assets/images/sprite_militia_1798754001721.jpg',
  artillery: '/src/assets/images/sprite_artillery_1798753999177.jpg',
  aridTerrain: '/src/assets/images/tex_arid_satellite_1798752691372.jpg',
  temperateTerrain: '/src/assets/images/tex_temperate_satellite_1798752692772.jpg',
  cmdr_western: '/src/assets/images/cmdr_up_western_1798759742684.jpg',
  cmdr_eastern: '/src/assets/images/cmdr_up_eastern_1798759743783.jpg',
  cmdr_mideast_army: '/src/assets/images/cmdr_up_mideast_1798759742071.jpg',
  cmdr_guerrilla: '/src/assets/images/cmdr_up_guerrilla_1798759742929.jpg',
  cmdr_hybrid: '/src/assets/images/cmdr_up_hybrid_1798759742934.jpg',
  cmdr_pacific: '/src/assets/images/cmdr_up_pacific_1798759743204.jpg',
  off_western: '/src/assets/images/cmdr_western_1798756010821.jpg',
  off_eastern: '/src/assets/images/cmdr_eastern_1798756010267.jpg',
  off_mideast_army: '/src/assets/images/cmdr_mideast_army_1798756011512.jpg',
  off_guerrilla: '/src/assets/images/cmdr_guerrilla_1798756012521.jpg',
  off_hybrid: '/src/assets/images/cmdr_hybrid_1798756012086.jpg',
  off_pacific: '/src/assets/images/cmdr_pacific_1798756013659.jpg',
} as const;

export type SpriteKey = 'mbt' | 'infantry' | 'jet' | 'heli' | 'technical' | 'militia' | 'artillery';
export type PortraitKey =
  | 'cmdr_western'
  | 'cmdr_eastern'
  | 'cmdr_mideast_army'
  | 'cmdr_guerrilla'
  | 'cmdr_hybrid'
  | 'cmdr_pacific'
  | 'off_western'
  | 'off_eastern'
  | 'off_mideast_army'
  | 'off_guerrilla'
  | 'off_hybrid'
  | 'off_pacific';

export interface LoadedAssets {
  ready: boolean;
  sprites: Partial<Record<SpriteKey, HTMLCanvasElement>>;
  aridImg: HTMLImageElement | null;
  temperateImg: HTMLImageElement | null;
}

const cache: LoadedAssets = {
  ready: false,
  sprites: {},
  aridImg: null,
  temperateImg: null,
};

let loadStarted = false;

function chromaKeyToCanvas(img: HTMLImageElement, maxSize = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const w = ratio >= 1 ? maxSize : Math.round(maxSize * ratio);
  const h = ratio >= 1 ? Math.round(maxSize / ratio) : maxSize;
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(img, 0, 0, w, h);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const maxRB = Math.max(r, b);
      const greenExcess = g - maxRB;
      if (g > 110 && greenExcess > 48) {
        d[i + 3] = 0;
      } else if (g > 85 && greenExcess > 18) {
        const alphaScale = Math.max(0, 1 - (greenExcess - 18) / 30);
        d[i + 3] = Math.round(d[i + 3] * alphaScale);
        d[i + 1] = Math.min(g, maxRB + 6);
      } else if (greenExcess > 8) {
        d[i + 1] = Math.round(g * 0.85 + maxRB * 0.15);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // ignore if canvas read blocked
  }

  return c;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function preloadGameAssets(): LoadedAssets {
  if (loadStarted) return cache;
  loadStarted = true;

  Promise.all([
    loadImage(ASSET_URLS.mbt),
    loadImage(ASSET_URLS.infantry),
    loadImage(ASSET_URLS.jet),
    loadImage(ASSET_URLS.heli),
    loadImage(ASSET_URLS.technical),
    loadImage(ASSET_URLS.militia),
    loadImage(ASSET_URLS.artillery),
    loadImage(ASSET_URLS.aridTerrain),
    loadImage(ASSET_URLS.temperateTerrain),
  ]).then(([mbt, inf, jet, heli, tech, mil, arty, arid, temp]) => {
    if (mbt) cache.sprites.mbt = chromaKeyToCanvas(mbt, 256);
    if (inf) cache.sprites.infantry = chromaKeyToCanvas(inf, 256);
    if (jet) cache.sprites.jet = chromaKeyToCanvas(jet, 256);
    if (heli) cache.sprites.heli = chromaKeyToCanvas(heli, 256);
    if (tech) cache.sprites.technical = chromaKeyToCanvas(tech, 256);
    if (mil) cache.sprites.militia = chromaKeyToCanvas(mil, 256);
    if (arty) cache.sprites.artillery = chromaKeyToCanvas(arty, 256);
    cache.aridImg = arid;
    cache.temperateImg = temp;
    cache.ready = true;
  });

  return cache;
}

export function getGameAssets(): LoadedAssets {
  if (!loadStarted) preloadGameAssets();
  return cache;
}

// Single source of truth for picking authentic visual silhouettes per unit type & faction archetype
export function getUnitSpriteKey(
  symbol: string,
  isNonState: boolean,
  category?: string
): SpriteKey | null {
  if (symbol === 'naval' || category === 'naval') return null;

  // Armed / resistance groups NEVER look like uniformed state armies or MBTs for rocket/light teams
  if (isNonState) {
    if (symbol === 'insurgent' || symbol === 'infantry' || symbol === 'sof' || category === 'infantry' || category === 'sof') {
      return 'militia';
    }
    if (symbol === 'air_defense' || category === 'air_defense') {
      return 'militia';
    }
    if (
      symbol === 'artillery' ||
      symbol === 'mlrs' ||
      symbol === 'missile' ||
      symbol === 'mechanized' ||
      category === 'artillery' ||
      category === 'missile' ||
      category === 'ifv'
    ) {
      return 'technical';
    }
    if (symbol === 'drone' || category === 'drone') return 'jet';
    if (symbol === 'helicopter' || category === 'helicopter') return 'heli';
    if (symbol === 'air' || category === 'air') return 'jet';
    if (symbol === 'armor' || category === 'armor') return 'mbt';
    return 'militia';
  }

  // Conventional Nation Armies — rockets/MLRS/missiles look like real rocket trucks, NEVER tanks!
  if (symbol === 'insurgent') return 'militia';
  if (symbol === 'infantry' || symbol === 'sof' || category === 'infantry' || category === 'sof') return 'infantry';
  if (
    symbol === 'artillery' ||
    symbol === 'mlrs' ||
    symbol === 'missile' ||
    category === 'artillery' ||
    category === 'missile'
  ) {
    return 'artillery';
  }
  if (symbol === 'air_defense' || symbol === 'ew' || category === 'air_defense' || category === 'ew') {
    return 'artillery';
  }
  if (symbol === 'mechanized' || category === 'ifv') return 'mbt';
  if (symbol === 'armor' || category === 'armor') return 'mbt';
  if (symbol === 'air' || symbol === 'drone' || category === 'air' || category === 'drone') return 'jet';
  if (symbol === 'helicopter' || category === 'helicopter') return 'heli';
  return 'infantry';
}

export function isAridTheater(theaterId: string | null): boolean {
  return (
    theaterId === 'gaza' ||
    theaterId === 'levant' ||
    theaterId === 'iran_gulf' ||
    theaterId === 'sahel' ||
    theaterId === 'syria_iraq' ||
    theaterId === 'red_sea_sudan'
  );
}
