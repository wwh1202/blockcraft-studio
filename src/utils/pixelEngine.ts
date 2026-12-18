import {
  FaceDirection,
  KitItemKind,
  MinecraftFace,
  PixelPattern,
  PixelRegionBlueprint,
  PixelSilhouette,
  SuitPaletteTheme,
} from '../types/minecraft';

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSL {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 160, g: 160, b: 160 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h * 60, s, l };
}

function hslToRgb({ h, s, l }: HSL): RGB {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  if (sat === 0) {
    const v = clampByte(lig * 255);
    return { r: v, g: v, b: v };
  }
  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const hk = hue / 360;
  const tc = [hk + 1 / 3, hk, hk - 1 / 3];
  const rgb = tc.map((t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  });
  return {
    r: clampByte(rgb[0] * 255),
    g: clampByte(rgb[1] * 255),
    b: clampByte(rgb[2] * 255),
  };
}

/**
 * Pro pixel-art Hue Shifting:
 * - Darker tones shift hue toward cool indigo/violet (240°) with slightly richer saturation
 * - Lighter tones shift hue toward warm gold/sunlight (52°)
 */
function hueShift(rgb: RGB, deltaL: number): RGB {
  const hsl = rgbToHsl(rgb);
  const targetHue = deltaL >= 0 ? 52 : 240;
  const shiftStrength = Math.min(28, Math.abs(deltaL) * 75);
  let dh = targetHue - hsl.h;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  const nextHue = hsl.h + Math.sign(dh) * Math.min(Math.abs(dh), shiftStrength);
  const nextSat =
    deltaL < 0
      ? Math.min(1, hsl.s + Math.abs(deltaL) * 0.16)
      : Math.max(0, hsl.s - deltaL * 0.1);
  return hslToRgb({
    h: nextHue,
    s: nextSat,
    l: Math.max(0.04, Math.min(0.96, hsl.l + deltaL)),
  });
}

function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  return {
    r: clampByte(a.r + (b.r - a.r) * t),
    g: clampByte(a.g + (b.g - a.g) * t),
    b: clampByte(a.b + (b.b - a.b) * t),
  };
}

function hash2d(x: number, y: number, seed = 1337): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function isSilhouetteOpaque(
  u: number,
  v: number,
  lx: number,
  ly: number,
  w: number,
  h: number,
  silhouette: PixelSilhouette,
  cutoutCorners: boolean,
): boolean {
  if (cutoutCorners && w >= 4 && h >= 4) {
    const isCorner =
      (lx === 0 && ly === 0) ||
      (lx === w - 1 && ly === 0) ||
      (lx === 0 && ly === h - 1) ||
      (lx === w - 1 && ly === h - 1);
    if (isCorner) return false;
  }

  if (silhouette === 'full') return true;

  if (silhouette === 'rounded') {
    const dx = Math.abs(u - 0.5) * 2;
    const dy = Math.abs(v - 0.5) * 2;
    return dx * dx + dy * dy <= 1.28;
  }

  if (silhouette === 'leaf_cutout') {
    // Organic pointed leaf silhouette with serrated edges
    const halfWidth = Math.sin(Math.pow(v, 0.85) * Math.PI) * 0.48 + 0.06;
    const serration = ((ly % 2 === 0) ? 0.04 : -0.04) * (1 - Math.abs(v - 0.5));
    return Math.abs(u - 0.5) <= halfWidth + serration;
  }

  if (silhouette === 'blade_cutout') {
    // Curved tapered sword/scythe edge profile
    const taper = 1 - Math.pow(v, 1.8) * 0.72;
    const curve = Math.sin(v * Math.PI * 0.65) * 0.18;
    const minU = Math.max(0, curve);
    const maxU = Math.min(1, minU + taper * 0.88);
    return u >= minU && u <= maxU;
  }

  if (silhouette === 'feather_cutout') {
    // Notched wing feather silhouette
    const widthProfile = Math.sin(v * Math.PI * 0.9 + 0.2) * 0.46 + 0.05;
    const notch = (ly % 4 === 0 && Math.abs(u - 0.5) > widthProfile * 0.72);
    return Math.abs(u - 0.5) <= widthProfile && !notch;
  }

  if (silhouette === 'flower_cutout') {
    const dx = u - 0.5;
    const dy = v - 0.5;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const petalRadius = 0.34 + 0.14 * Math.cos(angle * 5);
    return r <= petalRadius;
  }

  return true;
}

function computePatternPixel(
  lx: number,
  ly: number,
  w: number,
  h: number,
  base: RGB,
  accent: RGB,
  pattern: PixelPattern,
  outline: boolean,
  sparkle: boolean,
  seed: number,
): RGB {
  const isTopOrLeft = (lx === 0 || ly === 0) && w >= 4 && h >= 4;
  const isEdge = lx === 0 || ly === 0 || lx === w - 1 || ly === h - 1;
  const u = w > 1 ? lx / (w - 1) : 0.5;
  const v = h > 1 ? ly / (h - 1) : 0.5;
  const n = hash2d(lx, ly, seed);

  let color = base;

  switch (pattern) {
    case 'gradient_v': {
      color = lerpRgb(accent, base, v);
      if (n > 0.78) color = hueShift(color, 0.05);
      if (n < 0.2) color = hueShift(color, -0.05);
      break;
    }
    case 'gradient_h': {
      color = lerpRgb(base, accent, u);
      if (n > 0.8) color = hueShift(color, 0.04);
      break;
    }
    case 'wood': {
      const grainOffset = Math.floor(hash2d(lx, 0, seed) * 2);
      const isGrain = (lx + grainOffset) % 3 === 0;
      const knot = ((lx * 3 + ly) % 11 === 0) ? -0.06 : 0;
      color = lerpRgb(base, accent, ly % 4 === 0 ? 0.32 : 0.12);
      color = hueShift(color, (isGrain ? -0.08 : 0.04) + knot);
      break;
    }
    case 'leaf': {
      const midrib = Math.abs(u - 0.5) < 0.09 && v > 0.1 && v < 0.92;
      const lateralVein = Math.abs((u - 0.5) * 1.4 - ((ly % 3) * 0.12 - 0.1)) < 0.07;
      if (midrib) {
        color = hueShift(accent, 0.08);
      } else if (lateralVein && n > 0.3) {
        color = lerpRgb(base, accent, 0.55);
      } else {
        color = lerpRgb(base, accent, n * 0.35);
        if (v < 0.3) color = hueShift(color, 0.06);
        if (v > 0.75) color = hueShift(color, -0.07);
      }
      break;
    }
    case 'metal': {
      // Crisp RPG specular diagonal band + brushed bevel
      const diag = Math.abs(u * 0.85 - v * 0.75);
      if (diag < 0.12) color = hueShift(accent, 0.16);
      else if (diag < 0.26) color = lerpRgb(base, accent, 0.48);
      else color = hueShift(base, n > 0.7 ? 0.03 : -0.04);
      if (lx === 1 && ly < h - 1) color = hueShift(color, 0.1);
      if (ly === h - 2 && lx > 0) color = hueShift(color, -0.1);
      break;
    }
    case 'blade': {
      // Sharp weapon blade edge highlight + darker fuller groove
      const fuller = Math.abs(u - 0.38) < 0.12 && v > 0.12 && v < 0.86;
      const edge = u > 0.74 || v < 0.1;
      if (edge) {
        color = hueShift(accent, 0.16);
      } else if (fuller) {
        color = hueShift(base, -0.14);
      } else {
        color = lerpRgb(base, accent, (1 - v) * 0.35 + n * 0.12);
      }
      break;
    }
    case 'feather': {
      const quill = Math.abs(u - 0.5) < 0.08;
      const barb = (lx + ly * 2) % 3 === 0;
      if (quill) color = hueShift(accent, 0.12);
      else color = lerpRgb(base, accent, barb ? 0.55 : v * 0.3);
      break;
    }
    case 'crystal': {
      const facet = (lx + ly) % 3 === 0 ? 0.72 : n * 0.35;
      color = lerpRgb(base, accent, facet);
      if ((lx + ly * 2) % 7 === 0) color = hueShift(accent, 0.2);
      break;
    }
    case 'stripe': {
      const band = Math.floor((lx + ly) / 2) % 2 === 0;
      color = band ? base : accent;
      if (n > 0.8) color = hueShift(color, -0.05);
      break;
    }
    case 'woven': {
      const weave = (lx + ly) % 2 === 0 ? 0.22 : 0.62;
      const cross = lx % 2 === 0 && ly % 2 === 1 ? -0.07 : 0.05;
      color = hueShift(lerpRgb(base, accent, weave), cross);
      break;
    }
    case 'noise': {
      const mix = n > 0.72 ? 0.55 : n * 0.28;
      color = lerpRgb(base, accent, mix);
      if (n < 0.15) color = hueShift(color, -0.06);
      break;
    }
    case 'solid':
    default: {
      if (n > 0.84) color = hueShift(base, 0.05);
      else if (n < 0.16) color = hueShift(base, -0.05);
      break;
    }
  }

  // Selective hue-shifted bevel + crisp pixel outline
  if (outline && isEdge && w >= 3 && h >= 3) {
    color = isTopOrLeft ? hueShift(color, -0.1) : hueShift(color, -0.2);
  } else if (isTopOrLeft && w >= 5 && h >= 5 && pattern !== 'solid') {
    color = hueShift(color, 0.04);
  }

  if (sparkle && !isEdge && hash2d(lx + 11, ly + 17, seed + 9) > 0.91) {
    color = { r: 255, g: 252, b: 225 };
  }

  return color;
}

export function renderBlueprintToDataUrl(
  textureSize: 16 | 32 | 64,
  regions: PixelRegionBlueprint[],
  seed = 42,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = textureSize;
  canvas.height = textureSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const imgData = ctx.createImageData(textureSize, textureSize);
  const data = imgData.data;
  data.fill(0);

  const scale = textureSize / 16;

  regions.forEach((region, idx) => {
    const [u1, v1, u2, v2] = region.uvRect;
    const xStart = Math.max(0, Math.floor(Math.min(u1, u2) * scale));
    const yStart = Math.max(0, Math.floor(Math.min(v1, v2) * scale));
    const xEnd = Math.min(textureSize, Math.ceil(Math.max(u1, u2) * scale));
    const yEnd = Math.min(textureSize, Math.ceil(Math.max(v1, v2) * scale));

    const w = Math.max(1, xEnd - xStart);
    const h = Math.max(1, yEnd - yStart);
    const base = hexToRgb(region.baseColor);
    const accent = hexToRgb(region.accentColor || region.baseColor);
    const pattern = region.pattern || 'noise';
    const silhouette = region.silhouette || 'full';

    // Track opaque mask so inner border pixels get crisp outline even on cutouts
    const mask = new Uint8Array(w * h);
    for (let ly = 0; ly < h; ly++) {
      for (let lx = 0; lx < w; lx++) {
        const u = w > 1 ? lx / (w - 1) : 0.5;
        const v = h > 1 ? ly / (h - 1) : 0.5;
        if (
          isSilhouetteOpaque(
            u,
            v,
            lx,
            ly,
            w,
            h,
            silhouette,
            Boolean(region.cutoutCorners),
          )
        ) {
          mask[ly * w + lx] = 1;
        }
      }
    }

    for (let ly = 0; ly < h; ly++) {
      for (let lx = 0; lx < w; lx++) {
        if (mask[ly * w + lx] === 0) continue;

        const isCutoutBoundary =
          silhouette !== 'full' &&
          (lx === 0 ||
            ly === 0 ||
            lx === w - 1 ||
            ly === h - 1 ||
            mask[ly * w + (lx - 1)] === 0 ||
            mask[ly * w + (lx + 1)] === 0 ||
            mask[(ly - 1) * w + lx] === 0 ||
            mask[(ly + 1) * w + lx] === 0);

        let rgb = computePatternPixel(
          lx,
          ly,
          w,
          h,
          base,
          accent,
          pattern,
          Boolean(region.outline),
          Boolean(region.sparkle),
          seed + idx * 31,
        );

        if (region.outline && isCutoutBoundary && w >= 4 && h >= 4) {
          rgb = hueShift(rgb, -0.18);
        }

        const x = xStart + lx;
        const y = yStart + ly;
        const offset = (y * textureSize + x) * 4;
        data[offset] = rgb.r;
        data[offset + 1] = rgb.g;
        data[offset + 2] = rgb.b;
        data[offset + 3] = 255;
      }
    }
  });

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Computes proportional Box-UV mappings inside an allocated [u1, v1, u2, v2] atlas cell
 * so side/top/front faces preserve consistent Minecraft mixel density without stretching.
 */
export function buildProportionalBoxFaces(
  from: [number, number, number],
  to: [number, number, number],
  uvRect: [number, number, number, number],
  texture = '#0',
): Partial<Record<FaceDirection, MinecraftFace>> {
  const [u1, v1, u2, v2] = uvRect;
  const uw = Math.max(0.5, u2 - u1);
  const vh = Math.max(0.5, v2 - v1);

  const dx = Math.max(0.2, to[0] - from[0]);
  const dy = Math.max(0.2, to[1] - from[1]);
  const dz = Math.max(0.2, to[2] - from[2]);
  const maxDim = Math.max(dx, dy, dz);

  const frac = (dim: number, span: number) =>
    Math.max(0.5, Math.min(span, (dim / maxDim) * span));

  const frontW = frac(dx, uw);
  const frontH = frac(dy, vh);
  const sideW = frac(dz, uw);
  const capH = frac(dz, vh);

  const sideOffsetU = uw > sideW * 1.3 ? u1 + (uw - sideW) * 0.5 : u1;

  return {
    north: { uv: [u1, v1, u1 + frontW, v1 + frontH], texture },
    south: { uv: [u1, v1, u1 + frontW, v1 + frontH], texture },
    east: { uv: [sideOffsetU, v1, sideOffsetU + sideW, v1 + frontH], texture },
    west: { uv: [sideOffsetU, v1, sideOffsetU + sideW, v1 + frontH], texture },
    up: { uv: [u1, v1, u1 + frontW, v1 + capH], texture },
    down: { uv: [u1, v1, u1 + frontW, v1 + capH], texture },
  };
}

export async function dataUrlToImageData(
  dataUrl: string,
  size: number,
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, size, size);
      resolve(ctx.getImageData(0, 0, size, size));
    };
    img.onerror = () => reject(new Error('Failed to load texture image'));
    img.src = dataUrl;
  });
}

export function imageDataToDataUrl(imageData: ImageData): string {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

const KIT_SPRITE_TEMPLATES: Record<KitItemKind, string[]> = {
  rifle: [
    '................',
    '................',
    '................',
    '...........OO...',
    '....OOOOOOOOOO..',
    '..OOLGGGGMMMMOO.',
    '.OMMMMMMMMMTMMMO',
    '.OMMTTTTTTTTMOO.',
    '..OOTTHHOOOOO...',
    '..OHO.OHO.......',
    '.OHO..OO........',
    '.OTO............',
    '.OO.............',
    '................',
    '................',
    '................',
  ],
  bow: [
    '................',
    '....OOOOOO......',
    '..OOTGGGGTOO....',
    '.OLMO....OTOO...',
    '.OLS......OHO...',
    '.OMS.......OHO..',
    '..O.S......OMO..',
    '.....S.....OMO..',
    '......S....OMO..',
    '.......S...OMO..',
    '........S..OTMO.',
    '.........SOOTMLO',
    '..........OOGTO.',
    '...........OOO..',
    '................',
    '................',
  ],
  crossbow: [
    '................',
    '......OOOO......',
    '....OOTGGTOO....',
    '...OLMOOOOOMO...',
    '..OLMS....SMMO..',
    '..OMS.OOOO.SMO..',
    '..OO.OGGGGO.OO..',
    '....OTTTTTTO....',
    '...OHOOMMOOHO...',
    '..OHO..OO..OHO..',
    '.OHO...OT...OHO.',
    '.......OHO......',
    '......OHO.......',
    '.....OTOO.......',
    '.....OO.........',
    '................',
  ],
  sword: [
    '.............OOO',
    '............OLLO',
    '...........OLGMO',
    '..........OLGMO.',
    '.........OLGMO..',
    '........OLGMO...',
    '...OO..OLGMO....',
    '...OTOOLGMO.....',
    '....OTTGMO......',
    '.....OTTO.......',
    '....OHTTO.......',
    '...OHO.OTO......',
    '..OHO...OO......',
    '.OHO............',
    'OTOO............',
    'OO..............',
  ],
  trident: [
    '.........OOO.OOO',
    '........OLGOOLGO',
    '.......OLGMOLGMO',
    '.......OMMOOMMO.',
    '......OTTTTTTO..',
    '.....OTGGGGGGTO.',
    '......OOOTTOOO..',
    '........OHOO....',
    '.......OHO......',
    '......OHO.......',
    '.....OHO........',
    '....OHO.........',
    '...OHO..........',
    '..OHO...........',
    '.OTOO...........',
    '.OO.............',
  ],
  pickaxe: [
    '....OOOOOO......',
    '..OOLGGGGMOO....',
    '.OLGMOOOOOGMOO..',
    '.OMO......OTMMO.',
    '.........OHOOMO.',
    '........OHO..OMO',
    '.......OHO...OGO',
    '......OHO....OLO',
    '.....OHO......OO',
    '....OHO.........',
    '...OHO..........',
    '..OHO...........',
    '.OHO............',
    'OTOO............',
    'OO..............',
    '................',
  ],
  axe: [
    '.......OOOOO....',
    '......OLGGGGMO..',
    '.....OLGGMMMMOO.',
    '.....OLGGMMMTTMO',
    '......OOMMMTTLMO',
    '.......OOMTMMGMO',
    '......OHOOOMGLOO',
    '.....OHO...OOOO.',
    '....OHO.........',
    '...OHO..........',
    '..OHO...........',
    '.OHO............',
    'OHO.............',
    'OTO.............',
    'OO..............',
    '................',
  ],
  shovel: [
    '...........OOOO.',
    '..........OLGGMO',
    '.........OLGGGMO',
    '.........OLMMMOO',
    '.........OMMMOO.',
    '..........OTOO..',
    '.........OHO....',
    '........OHO.....',
    '.......OHO......',
    '......OHO.......',
    '.....OHO........',
    '....OHO.........',
    '...OHO..........',
    '.OOHO...........',
    'OTTO............',
    '.OO.............',
  ],
  hoe: [
    '....OOOOOOOO....',
    '..OOLGGGGGGMO...',
    '.OLGMMMMMTTMO...',
    '.OMOOOOOOTHOO...',
    '........OHO.....',
    '.......OHO......',
    '......OHO.......',
    '.....OHO........',
    '....OHO.........',
    '...OHO..........',
    '..OHO...........',
    '.OHO............',
    'OHO.............',
    'OTO.............',
    'OO..............',
    '................',
  ],
  scythe: [
    '...OOOOOOOOO....',
    '.OOLGGGGGGGGMO..',
    'OLGGGMMMMMMMOO..',
    'OLGMO......OTTO.',
    'OMO.......OHO...',
    'OO.......OHO....',
    '........OHO.....',
    '.......OHO......',
    '......OHO.......',
    '.....OHO........',
    '....OHO.........',
    '...OHO..........',
    '..OHO...........',
    '.OHO............',
    'OTOO............',
    'OO..............',
  ],
  hammer: [
    '.....OOOOOO.....',
    '....OOTMMMTOO...',
    '...OOLMMMMMTOO..',
    '...OLMGGGGMMTOO.',
    '....OOMMMMMTTMO.',
    '.....OOTMTTMMO..',
    '......OHOOOOO...',
    '.....OHO........',
    '....OHO.........',
    '...OHO..........',
    '..OHO...........',
    '.OHO............',
    'OHO.............',
    'OTO.............',
    'OO..............',
    '................',
  ],
  spear: [
    '.............OOO',
    '............OLGO',
    '...........OLGMO',
    '..........OLGMO.',
    '.......OOOTTOO..',
    '.......OTTGMO...',
    '........OTTO....',
    '.......OHO.OO...',
    '......OHO.......',
    '.....OHO........',
    '....OHO.........',
    '...OHO..........',
    '..OHO...........',
    '.OHO............',
    'OTOO............',
    'OO..............',
  ],
  staff: [
    '...........OOOO.',
    '..........OLGGLO',
    '.........OLGGGLO',
    '.........OTGGTO.',
    '..........OTTO..',
    '.........OHO....',
    '........OHO.....',
    '.......OHO......',
    '......OHO.......',
    '.....OHO........',
    '....OHO.........',
    '...OHO..........',
    '..OHO...........',
    '.OHO............',
    'OTOO............',
    'OO..............',
  ],
  shield: [
    '................',
    '..OOOOOOOOOOOO..',
    '.OOTTTTTTTTTTOO.',
    '.OTMMMMMMMMMMTO.',
    '.OTMMGGGGGGMMTO.',
    '.OTMMGLLLLGMMTO.',
    '.OTMMGLLLLGMMTO.',
    '.OTMMGGGGGGMMTO.',
    '.OTMMMMMMMMMMTO.',
    '..OTMMTTTTMMTO..',
    '..OTMMMMMMMMTO..',
    '...OTMMMMMMTO...',
    '....OTTTTTTO....',
    '.....OOOOOO.....',
    '................',
    '................',
  ],
  elytra: [
    '................',
    '....OOO..OOO....',
    '..OOTMMOOMMTOO..',
    '.OLMGMMOOMMGMLO.',
    '.OLMGGMOOMGGMLO.',
    'OMMGGGGMMGGGGMMO',
    'OMMMGGMMMMGGMMMO',
    'OMMMMTMMMMTMMMMO',
    'OMMMMOMMMMOMMMMO',
    '.OMMO.OMMO.OMMO.',
    '.OLLO..OO..OLLO.',
    '..OO........OO..',
    '................',
    '................',
    '................',
    '................',
  ],
  totem: [
    '......OOOO......',
    '.....OTTTTO.....',
    '....OTTTTTTO....',
    '.OOOTOGGGOTOOO..',
    'OTTMTTTTTTTTMTTO',
    'OMMTTTGGGGTTTMMO',
    '.OOMTTTGGTTTMOO.',
    '...OOTTTTTTOO...',
    '....OTTTTTTO....',
    '....OTTTTTTO....',
    '.....OTTTTO.....',
    '......OOOO......',
    '................',
    '................',
    '................',
    '................',
  ],
  ingot: [
    '................',
    '................',
    '................',
    '......OOOOOO....',
    '....OOLMMMMOO...',
    '...OLMMGGGMMMO..',
    '..OLMMMTTTMMMO..',
    '..OMMMMMMMMMO...',
    '..OMMMTTTTMMO...',
    '...OOMMMMMOO....',
    '.....OOOOOO.....',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  crystal: [
    '......OOOO......',
    '.....OLGGLO.....',
    '....OLGGGGMO....',
    '...OLGMGGMMMO...',
    '...OMMGGGGMMO...',
    '..OLMGGGGGMMMO..',
    '..OMMMGGGMMMMO..',
    '...OMMMMMMMMO...',
    '....OMMMMMMO....',
    '.....OOMMOO.....',
    '......OOOO......',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  gem: [
    '................',
    '................',
    '......OOOO......',
    '.....OLGGLO.....',
    '....OLGGGLLO....',
    '....OLGGMMMO....',
    '.....OMGGMO.....',
    '......OMMO......',
    '.......OO.......',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
};

export function generateKitItemSpriteDataUrl(
  kind: KitItemKind,
  theme: SuitPaletteTheme,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const imgData = ctx.createImageData(16, 16);
  const data = imgData.data;

  const primary = hexToRgb(theme.primary);
  const secondary = hexToRgb(theme.secondary);
  const trim = hexToRgb(theme.trim);
  const accent = hexToRgb(theme.accent);
  const glow = hexToRgb(theme.glow);
  const outlineRgb = hueShift(secondary, -0.38);
  const highlightRgb = hueShift(accent, 0.16);
  const handleRgb = lerpRgb(secondary, { r: 22, g: 28, b: 42 }, 0.36);

  const template = KIT_SPRITE_TEMPLATES[kind] || KIT_SPRITE_TEMPLATES.sword;

  for (let y = 0; y < 16; y++) {
    const row = template[y] || '................';
    for (let x = 0; x < 16; x++) {
      const ch = row[x] || '.';
      if (ch === '.') continue;
      let col: RGB;
      switch (ch) {
        case 'O':
          col = outlineRgb;
          break;
        case 'L':
          col = highlightRgb;
          break;
        case 'M':
          col = (x + y) % 3 === 0 ? lerpRgb(primary, accent, 0.32) : primary;
          break;
        case 'T':
          col = trim;
          break;
        case 'G':
          col = (x + y) % 2 === 0 ? glow : lerpRgb(glow, accent, 0.45);
          break;
        case 'H':
          col = (x + y) % 3 === 0 ? lerpRgb(handleRgb, trim, 0.34) : (x + y) % 2 === 0 ? handleRgb : lerpRgb(handleRgb, primary, 0.22);
          break;
        case 'S':
          col = lerpRgb(trim, { r: 226, g: 232, b: 240 }, 0.55);
          break;
        default:
          col = primary;
      }
      const off = (y * 16 + x) * 4;
      data[off] = col.r;
      data[off + 1] = col.g;
      data[off + 2] = col.b;
      data[off + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export function generateWeaponKit3dTextureDataUrl(theme: SuitPaletteTheme): string {
  const darkGripRgb = lerpRgb(hexToRgb(theme.secondary), { r: 18, g: 24, b: 36 }, 0.35);
  const gripAccentRgb = lerpRgb(darkGripRgb, hexToRgb(theme.trim), 0.38);
  const toHex = (c: RGB) =>
    `#${[c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

  const palette: PixelRegionBlueprint[] = [
    { uvRect: [0, 0, 6, 8], baseColor: theme.primary, accentColor: theme.accent, pattern: 'blade', outline: true },
    { uvRect: [6, 0, 12, 8], baseColor: theme.trim, accentColor: '#fef9c3', pattern: 'metal', outline: true },
    { uvRect: [12, 0, 16, 8], baseColor: theme.secondary, accentColor: theme.primary, pattern: 'metal', outline: true },
    { uvRect: [0, 8, 6, 16], baseColor: toHex(darkGripRgb), accentColor: toHex(gripAccentRgb), pattern: 'metal', outline: true },
    { uvRect: [6, 8, 12, 16], baseColor: theme.glow, accentColor: '#ffffff', pattern: 'crystal', outline: true, sparkle: true },
    { uvRect: [12, 8, 16, 16], baseColor: '#e2e8f0', accentColor: '#ffffff', pattern: 'metal', outline: false },
  ];
  return renderBlueprintToDataUrl(64, palette, 912);
}

/**
 * Generates seamless multi-element 3D Minecraft weapon/tool models (Blockbench coords: grip at [8,8,8], front = -Z, tip = +Y)
 * Zero wood: all grips use suit-matched dark-steel alloy with reinforced trim collars and trig-aligned overlapping joints.
 */
export function buildProceduralWeapon3dElements(kind: KitItemKind): import('../types/minecraft').MinecraftElement[] {
  const uv = (
    from: [number, number, number],
    to: [number, number, number],
    rect: [number, number, number, number],
  ) => buildProportionalBoxFaces(from, to, rect, '#0');

  const box = (
    id: string,
    name: string,
    from: [number, number, number],
    to: [number, number, number],
    rect: [number, number, number, number],
    extra?: Partial<import('../types/minecraft').MinecraftElement>,
  ): import('../types/minecraft').MinecraftElement => ({
    id,
    name,
    from,
    to,
    faces: uv(from, to, rect),
    ...extra,
  });

  const UV_PRIMARY: [number, number, number, number] = [0, 0, 6, 8];
  const UV_TRIM: [number, number, number, number] = [6, 0, 12, 8];
  const UV_DARK: [number, number, number, number] = [12, 0, 16, 8];
  const UV_GRIP: [number, number, number, number] = [0, 8, 6, 16];
  const UV_GLOW: [number, number, number, number] = [6, 8, 12, 16];
  const UV_BRIGHT: [number, number, number, number] = [12, 8, 16, 16];

  switch (kind) {
    case 'sword':
      return [
        box('sw_pommel_gem', '剑尾魔晶锥', [7.4, -0.5, 7.4], [8.6, 0.7, 8.6], UV_GLOW, { emissive: true }),
        box('sw_pommel', '剑尾重金配重', [6.8, 0.4, 6.8], [9.2, 2.3, 9.2], UV_TRIM),
        box('sw_grip_ring_bot', '握柄下锁箍', [7.0, 2.1, 7.0], [9.0, 3.1, 9.0], UV_DARK),
        box('sw_hilt', '暗钢纹剑柄', [7.3, 2.9, 7.3], [8.7, 8.2, 8.7], UV_GRIP),
        box('sw_grip_band', '剑柄中段金环', [7.1, 5.1, 7.1], [8.9, 6.0, 8.9], UV_TRIM),
        box('sw_grip_collar', '护手根部咬合箍', [6.9, 7.8, 6.9], [9.1, 9.0, 9.1], UV_DARK),
        box('sw_guard_bar', '宽翼金护手', [4.4, 8.6, 6.8], [11.6, 10.3, 9.2], UV_TRIM),
        box('sw_guard_wing_l', '护手左翼', [2.5, 9.0, 7.15], [5.0, 10.6, 8.85], UV_TRIM, { rotation: { origin: [4.8, 9.5, 8], axis: 'z', angle: 22.5 } }),
        box('sw_guard_wing_r', '护手右翼', [11.0, 9.0, 7.15], [13.5, 10.6, 8.85], UV_TRIM, { rotation: { origin: [11.2, 9.5, 8], axis: 'z', angle: -22.5 } }),
        box('sw_guard_gem', '护手能量晶', [7.1, 8.5, 6.5], [8.9, 10.4, 9.5], UV_GLOW, { emissive: true }),
        box('sw_blade_socket', '剑脊合金护座', [6.4, 9.9, 7.1], [9.6, 11.4, 8.9], UV_DARK),
        box('sw_blade_core', '双刃主剑身', [6.7, 10.2, 7.42], [9.3, 21.8, 8.58], UV_PRIMARY),
        box('sw_blade_edge', '高亮锋刃', [6.35, 10.5, 7.72], [9.65, 21.2, 8.28], UV_BRIGHT),
        box('sw_blade_fuller', '流光血槽', [7.55, 10.5, 7.28], [8.45, 21.4, 8.72], UV_GLOW, { emissive: true }),
        box('sw_tip_step1', '渐收剑锋肩', [6.95, 21.4, 7.52], [9.05, 23.0, 8.48], UV_BRIGHT),
        box('sw_tip_step2', '破甲晶锋尖', [7.45, 22.7, 7.68], [8.55, 24.4, 8.32], UV_GLOW, { emissive: true }),
      ];

    case 'pickaxe':
      return [
        box('pk_butt_spike', '镐尾能量锥', [7.5, -0.4, 7.5], [8.5, 0.8, 8.5], UV_GLOW, { emissive: true }),
        box('pk_pommel', '镐尾金配重', [6.8, 0.5, 6.8], [9.2, 2.3, 9.2], UV_TRIM),
        box('pk_shaft', '暗钢加强长镐柄', [7.3, 2.1, 7.3], [8.7, 14.5, 8.7], UV_GRIP),
        box('pk_mid_ring', '镐柄中段防滑箍', [7.05, 7.2, 7.05], [8.95, 8.4, 8.95], UV_TRIM),
        box('pk_neck_sleeve', '镐颈合金套筒', [6.95, 12.6, 6.95], [9.05, 14.4, 9.05], UV_DARK),
        box('pk_collar', '金框镐首套箍', [6.6, 13.8, 6.3], [9.4, 16.4, 9.7], UV_TRIM),
        box('pk_core_gem', '镐心镶晶', [6.4, 14.4, 7.1], [9.6, 15.8, 8.9], UV_GLOW, { emissive: true }),
        box('pk_crown', '镐顶金冠帽', [7.1, 16.2, 7.1], [8.9, 17.6, 8.9], UV_TRIM),
        box('pk_bridge', '横梁实心镐脊', [6.95, 14.3, 4.6], [9.05, 16.2, 11.4], UV_DARK),
        // Exact X-rotation chain: arm end at (y=13.80, z=1.66) matches tip origin [8,13.80,1.66] with 0.9px overlap
        box('pk_front_arm', '前弧破石镐臂', [7.15, 14.2, 1.4], [8.85, 16.0, 5.2], UV_PRIMARY, { rotation: { origin: [8, 15.1, 4.8], axis: 'x', angle: -22.5 } }),
        box('pk_front_tip', '前锐晶镐尖', [7.42, 13.15, -1.24], [8.58, 14.45, 2.56], UV_GLOW, { emissive: true, rotation: { origin: [8, 13.80, 1.66], axis: 'x', angle: -45 } }),
        // Exact mirrored rear chain: arm end at (y=13.80, z=14.34) matches rear tip origin [8,13.80,14.34]
        box('pk_rear_arm', '后弧平衡镐臂', [7.15, 14.2, 10.8], [8.85, 16.0, 14.6], UV_PRIMARY, { rotation: { origin: [8, 15.1, 11.2], axis: 'x', angle: 22.5 } }),
        box('pk_rear_tip', '后尾晶镐尖', [7.42, 13.15, 13.44], [8.58, 14.45, 17.24], UV_GLOW, { emissive: true, rotation: { origin: [8, 13.80, 14.34], axis: 'x', angle: 45 } }),
      ];

    case 'axe':
      return [
        box('ax_butt_spike', '斧尾破甲锥', [7.5, -0.4, 7.5], [8.5, 0.8, 8.5], UV_GLOW, { emissive: true }),
        box('ax_pommel', '战斧尾金座', [6.8, 0.5, 6.8], [9.2, 2.3, 9.2], UV_TRIM),
        box('ax_shaft', '暗钢战斧长柄', [7.3, 2.1, 7.3], [8.7, 16.8, 8.7], UV_GRIP),
        box('ax_mid_ring', '斧柄中段束环', [7.05, 7.4, 7.05], [8.95, 8.6, 8.95], UV_TRIM),
        box('ax_finial', '斧顶金矛冠', [7.1, 16.6, 7.1], [8.9, 19.0, 8.9], UV_TRIM),
        box('ax_collar', '斧首重金套箍', [6.65, 12.6, 6.4], [9.35, 16.8, 9.6], UV_TRIM),
        box('ax_cheek', '斧颈全包厚钢座', [6.9, 13.1, 4.4], [9.1, 16.3, 7.2], UV_DARK),
        box('ax_blade_upper', '上肩弯弧斧背', [7.35, 15.6, 1.8], [8.65, 18.2, 5.2], UV_PRIMARY),
        box('ax_blade_main', '单面阔弯主斧体', [7.45, 10.8, 1.6], [8.55, 16.4, 4.9], UV_PRIMARY),
        box('ax_blade_lower', '下颌收弧斧跟', [7.55, 9.6, 2.0], [8.45, 11.4, 4.2], UV_DARK),
        box('ax_blade_edge', '月牙流光斧刃', [7.76, 9.4, 0.5], [8.24, 18.6, 2.1], UV_GLOW, { emissive: true }),
        box('ax_blade_rune', '斧面符文晶徽', [7.05, 13.4, 2.5], [8.95, 15.4, 4.2], UV_GLOW, { emissive: true }),
        box('ax_rear_boss', '斧背平衡钢座', [7.1, 13.6, 8.8], [8.9, 15.8, 10.6], UV_DARK),
        box('ax_rear_spike', '斧背平衡刺', [7.5, 14.1, 10.2], [8.5, 15.3, 12.8], UV_PRIMARY),
      ];

    case 'hammer':
      return [
        box('hm_butt_spike', '锤尾晶刺', [7.4, -0.5, 7.4], [8.6, 0.7, 8.6], UV_GLOW, { emissive: true }),
        box('hm_pommel', '重锤金尾端', [6.8, 0.4, 6.8], [9.2, 2.3, 9.2], UV_TRIM),
        box('hm_shaft', '加粗暗钢战锤柄', [7.15, 2.1, 7.15], [8.85, 15.6, 8.85], UV_GRIP),
        box('hm_mid_ring', '锤柄中段护环', [6.9, 7.0, 6.9], [9.1, 8.5, 9.1], UV_TRIM),
        box('hm_under_brace', '锤底承重套座', [6.6, 11.6, 5.8], [9.4, 13.0, 10.2], UV_TRIM),
        box('hm_crown', '锤顶金冠刺', [7.0, 17.6, 6.8], [9.0, 20.2, 9.2], UV_TRIM),
        box('hm_head_core', '厚重方柱锤体', [4.7, 12.6, 4.0], [11.3, 17.6, 12.0], UV_DARK),
        box('hm_band_mid', '锤腰黄金箍带', [4.4, 12.3, 6.6], [11.6, 17.9, 9.4], UV_TRIM),
        box('hm_face_front', '前重击合金锤面', [4.2, 12.0, 2.0], [11.8, 18.2, 4.3], UV_PRIMARY),
        box('hm_face_back', '后重击合金锤面', [4.2, 12.0, 11.7], [11.8, 18.2, 14.0], UV_PRIMARY),
        box('hm_cap_front', '前锤打击晶板', [5.0, 12.8, 1.5], [11.0, 17.4, 2.3], UV_GLOW, { emissive: true }),
        box('hm_cap_back', '后锤打击晶板', [5.0, 12.8, 13.7], [11.0, 17.4, 14.5], UV_GLOW, { emissive: true }),
        box('hm_rune_l', '左侧震荡能核', [4.3, 13.8, 5.2], [5.0, 16.4, 10.8], UV_GLOW, { emissive: true }),
        box('hm_rune_r', '右侧震荡能核', [11.0, 13.8, 5.2], [11.7, 16.4, 10.8], UV_GLOW, { emissive: true }),
      ];

    case 'spear':
      return [
        box('sp_tail_spike', '枪尾破甲晶锥', [7.45, -5.4, 7.45], [8.55, -2.0, 8.55], UV_GLOW, { emissive: true }),
        box('sp_tail_ring', '枪尾金环座', [6.9, -2.4, 6.9], [9.1, -0.6, 9.1], UV_TRIM),
        box('sp_shaft', '暗钢超长圣枪杆', [7.35, -0.8, 7.35], [8.65, 18.6, 8.65], UV_GRIP),
        box('sp_grip_ring_low', '下段握持金环', [7.0, 4.2, 7.0], [9.0, 5.5, 9.0], UV_TRIM),
        box('sp_grip_ring_up', '中段止手钢环', [7.0, 9.6, 7.0], [9.0, 10.9, 9.0], UV_DARK),
        box('sp_socket', '枪首重甲承口', [6.5, 17.6, 6.6], [9.5, 19.8, 9.4], UV_DARK),
        box('sp_collar', '枪首横翼金格', [4.4, 18.4, 7.0], [11.6, 20.0, 9.0], UV_TRIM),
        box('sp_wing_l', '左翼护锋', [3.0, 19.1, 7.3], [5.2, 22.4, 8.7], UV_TRIM, { rotation: { origin: [4.8, 19.3, 8], axis: 'z', angle: 22.5 } }),
        box('sp_wing_r', '右翼护锋', [10.8, 19.1, 7.3], [13.0, 22.4, 8.7], UV_TRIM, { rotation: { origin: [11.2, 19.3, 8], axis: 'z', angle: -22.5 } }),
        box('sp_head_base', '菱形圣枪主刃', [6.7, 19.6, 7.32], [9.3, 24.8, 8.68], UV_PRIMARY),
        box('sp_head_taper', '收束枪锋肩', [7.15, 24.2, 7.48], [8.85, 27.6, 8.52], UV_BRIGHT),
        box('sp_head_fuller', '枪脊流光血槽', [7.6, 19.8, 7.18], [8.4, 26.8, 8.82], UV_GLOW, { emissive: true }),
        box('sp_head_glow', '圣枪破甲锋尖', [7.48, 27.0, 7.62], [8.52, 30.2, 8.38], UV_GLOW, { emissive: true }),
      ];

    case 'scythe':
      return [
        box('sc_butt_spike', '镰尾晶锥', [7.5, -0.4, 7.5], [8.5, 0.8, 8.5], UV_GLOW, { emissive: true }),
        box('sc_pommel', '镰尾金座', [6.8, 0.5, 6.8], [9.2, 2.3, 9.2], UV_TRIM),
        box('sc_shaft', '暗钢死神长镰柄', [7.3, 2.1, 7.3], [8.7, 17.6, 8.7], UV_GRIP),
        box('sc_mid_ring', '镰柄中段金环', [7.05, 8.0, 7.05], [8.95, 9.3, 8.95], UV_TRIM),
        box('sc_collar', '镰首金箍套座', [6.6, 16.2, 6.4], [9.4, 18.8, 9.6], UV_TRIM),
        box('sc_core', '镰首魔晶核', [6.4, 16.8, 7.0], [9.6, 18.2, 9.0], UV_GLOW, { emissive: true }),
        box('sc_rear_spur', '镰背逆钩刺', [7.35, 16.8, 8.8], [8.65, 18.2, 11.8], UV_DARK),
        // Exact trig-chained unbroken blade spine + glowing edge:
        box('sc_root', '镰颈实心连接段', [7.25, 16.5, 4.2], [8.75, 18.6, 7.6], UV_DARK),
        // seg1 origin [8, 17.55, 4.5], angle -15 -> end at (16.44, 0.35)
        box('sc_seg1', '弯镰上弧主脊', [7.35, 16.6, 0.2], [8.65, 18.4, 5.0], UV_PRIMARY, { rotation: { origin: [8, 17.55, 4.5], axis: 'x', angle: -15 } }),
        box('sc_edge1', '弯镰上弧光刃', [7.72, 15.9, 0.2], [8.28, 16.8, 4.4], UV_GLOW, { emissive: true, rotation: { origin: [8, 17.55, 4.5], axis: 'x', angle: -15 } }),
        // seg2 origin [8, 16.44, 0.35], angle -30 -> end at (14.44, -3.11)
        box('sc_seg2', '弯镰中段巨刃', [7.5, 15.65, -3.65], [8.5, 17.23, 1.05], UV_PRIMARY, { rotation: { origin: [8, 16.44, 0.35], axis: 'x', angle: -30 } }),
        box('sc_edge2', '弯镰中段光刃', [7.75, 15.05, -3.65], [8.25, 15.85, 0.95], UV_GLOW, { emissive: true, rotation: { origin: [8, 16.44, 0.35], axis: 'x', angle: -30 } }),
        // tip origin [8, 14.44, -3.11], angle -45
        box('sc_tip', '月牙流光镰锋尖', [7.72, 13.84, -6.21], [8.28, 15.04, -2.51], UV_GLOW, { emissive: true, rotation: { origin: [8, 14.44, -3.11], axis: 'x', angle: -45 } }),
      ];

    case 'shovel':
      return [
        box('sh_d_bottom', 'D型合金握环底梁', [5.8, 0.3, 7.2], [10.2, 1.6, 8.8], UV_TRIM),
        box('sh_d_side_l', 'D型握环左柱', [5.8, 1.3, 7.35], [6.9, 3.2, 8.65], UV_DARK),
        box('sh_d_side_r', 'D型握环右柱', [9.1, 1.3, 7.35], [10.2, 3.2, 8.65], UV_DARK),
        box('sh_d_top', 'D型握环顶梁', [5.8, 2.6, 7.25], [10.2, 3.8, 8.75], UV_TRIM),
        box('sh_shaft', '暗钢工兵长柄', [7.3, 3.5, 7.3], [8.7, 14.5, 8.7], UV_GRIP),
        box('sh_collar', '铲颈金套环', [6.6, 13.6, 6.8], [9.4, 15.5, 9.2], UV_TRIM),
        box('sh_spine', '铲背加厚钢脊', [7.35, 14.8, 7.0], [8.65, 19.4, 9.0], UV_DARK),
        box('sh_blade_wide', '阔面精工铲斗', [4.5, 15.2, 7.4], [11.5, 20.8, 8.6], UV_PRIMARY),
        box('sh_blade_step', '收束铲口斜肩', [5.4, 20.4, 7.5], [10.6, 22.0, 8.5], UV_BRIGHT),
        box('sh_tip', '聚能掘土铲尖', [6.6, 21.5, 7.55], [9.4, 23.2, 8.45], UV_GLOW, { emissive: true }),
      ];

    case 'staff':
      return [
        box('st_butt_gem', '杖尾晶锥', [7.4, -0.5, 7.4], [8.6, 0.7, 8.6], UV_GLOW, { emissive: true }),
        box('st_pommel', '杖尾金镶座', [6.8, 0.4, 6.8], [9.2, 2.2, 9.2], UV_TRIM),
        box('st_shaft', '暗钢魔导法杖杆', [7.35, 2.0, 7.35], [8.65, 15.6, 8.65], UV_GRIP),
        box('st_mid_ring', '杖身中段魔纹环', [7.05, 8.2, 7.05], [8.95, 9.5, 8.95], UV_TRIM),
        box('st_collar', '杖首金环承座', [6.0, 14.8, 6.4], [10.0, 16.6, 9.6], UV_TRIM),
        box('st_wing_l', '杖首左护翼', [4.0, 16.2, 7.1], [6.4, 21.6, 8.9], UV_TRIM, { rotation: { origin: [6.0, 16.2, 8], axis: 'z', angle: 18 } }),
        box('st_wing_r', '杖首右护翼', [9.6, 16.2, 7.1], [12.0, 21.6, 8.9], UV_TRIM, { rotation: { origin: [10.0, 16.2, 8], axis: 'z', angle: -18 } }),
        box('st_crown', '杖冠实心锁顶弧', [5.1, 21.0, 7.0], [10.9, 22.8, 9.0], UV_TRIM),
        box('st_core', '浮空魔导晶核', [6.3, 17.0, 6.3], [9.7, 20.4, 9.7], UV_GLOW, { emissive: true, rotation: { origin: [8, 18.7, 8], axis: 'z', angle: 45 } }),
      ];

    case 'bow':
      // Exact trig-aligned limbs + horn nocks at [8, 17.17, 12.30] & [8, -1.17, 12.30] + locked bowstrings
      return [
        box('bw_riser', '暗钢神弓握把', [7.1, 5.2, 6.8], [8.9, 10.8, 8.8], UV_GRIP),
        box('bw_riser_trim', '弓把金镶护架', [6.85, 6.0, 6.4], [9.15, 10.0, 7.4], UV_TRIM),
        box('bw_arrow_rest', '箭台金托架', [8.5, 7.6, 6.6], [9.5, 8.6, 8.2], UV_TRIM),
        box('bw_socket_up', '上弓臂金属套箍', [7.0, 10.2, 7.0], [9.0, 11.4, 9.0], UV_DARK),
        box('bw_socket_dn', '下弓臂金属套箍', [7.0, 4.6, 7.0], [9.0, 5.8, 9.0], UV_DARK),
        box('bw_limb_up1', '上弓臂内段', [7.25, 10.2, 7.25], [8.75, 14.8, 8.75], UV_PRIMARY, { rotation: { origin: [8, 10.6, 8.0], axis: 'x', angle: 22.5 } }),
        box('bw_limb_up2', '上弓臂弯梢', [7.4, 13.98, 8.96], [8.6, 18.28, 10.26], UV_TRIM, { rotation: { origin: [8, 14.48, 9.61], axis: 'x', angle: 45 } }),
        box('bw_tip_up', '上弓梢晶角', [7.45, 16.57, 11.70], [8.55, 17.77, 12.90], UV_GLOW, { emissive: true }),
        box('bw_limb_dn1', '下弓臂内段', [7.25, 1.2, 7.25], [8.75, 5.8, 8.75], UV_PRIMARY, { rotation: { origin: [8, 5.4, 8.0], axis: 'x', angle: -22.5 } }),
        box('bw_limb_dn2', '下弓臂弯梢', [7.4, -2.28, 8.96], [8.6, 2.02, 10.26], UV_TRIM, { rotation: { origin: [8, 1.52, 9.61], axis: 'x', angle: -45 } }),
        box('bw_tip_dn', '下弓梢晶角', [7.45, -1.77, 11.70], [8.55, -0.57, 12.90], UV_GLOW, { emissive: true }),
        box('bw_string_top', '上弓弦段', [7.84, 8.0, 12.12], [8.16, 17.17, 12.48], UV_BRIGHT, { animPart: 'bow_string_top', rotation: { origin: [8, 17.17, 12.30], axis: 'x', angle: 0 } }),
        box('bw_string_bot', '下弓弦段', [7.84, -1.17, 12.12], [8.16, 8.0, 12.48], UV_BRIGHT, { animPart: 'bow_string_bot', rotation: { origin: [8, -1.17, 12.30], axis: 'x', angle: 0 } }),
      ];

    case 'crossbow':
      // Horizontal连发重弩: pointing toward -Z, cocked string drawn to [8.0, 9.1, 8.18]
      return [
        box('cb_grip', '暗钢战术斜握把', [7.1, 2.4, 8.0], [8.9, 7.8, 9.8], UV_GRIP, { rotation: { origin: [8, 7.2, 9.0], axis: 'x', angle: 16 } }),
        box('cb_guard', '护扳金圈框', [7.35, 5.1, 5.6], [8.65, 7.4, 8.4], UV_TRIM),
        box('cb_stock', '暗钢重弩后托', [7.0, 6.8, 8.2], [9.0, 9.1, 14.4], UV_DARK),
        box('cb_stock_pad', '弩托金配重底板', [6.8, 6.4, 13.8], [9.2, 9.4, 15.0], UV_TRIM),
        box('cb_body', '弩身主导轨基座', [6.9, 7.1, -1.0], [9.1, 9.1, 9.4], UV_DARK),
        box('cb_rail_l', '箭槽左护轨', [6.85, 8.9, -1.4], [7.65, 9.8, 9.0], UV_TRIM),
        box('cb_rail_r', '箭槽右护轨', [8.35, 8.9, -1.4], [9.15, 9.8, 9.0], UV_TRIM),
        box('cb_latch', '棘爪锁弦机', [7.2, 8.7, 7.4], [8.8, 9.9, 8.8], UV_GLOW, { emissive: true }),
        box('cb_stirrup', '前端脚镫金环', [6.7, 7.4, -2.6], [9.3, 9.2, -0.4], UV_TRIM),
        box('cb_prod_mount', '横弓合金固定座', [5.6, 7.6, -0.5], [10.4, 9.6, 1.8], UV_DARK),
        // Left (+X) & Right (-X) symmetric swept prod limbs ending at [15.4, 8.7, 2.8] and [0.6, 8.7, 2.8]
        box('cb_limb_l', '左重弩弹性弓臂', [9.6, 8.1, -0.1], [15.8, 9.3, 1.5], UV_PRIMARY, { rotation: { origin: [10.4, 8.7, 0.7], axis: 'y', angle: -22.5 } }),
        box('cb_tip_l', '左弩梢发光角', [14.8, 8.0, 2.2], [16.0, 9.4, 3.4], UV_GLOW, { emissive: true }),
        box('cb_limb_r', '右重弩弹性弓臂', [0.2, 8.1, -0.1], [6.4, 9.3, 1.5], UV_PRIMARY, { rotation: { origin: [5.6, 8.7, 0.7], axis: 'y', angle: 22.5 } }),
        box('cb_tip_r', '右弩梢发光角', [0.0, 8.0, 2.2], [1.2, 9.4, 3.4], UV_GLOW, { emissive: true }),
        box('cb_str_l', '左蓄能弩弦', [6.24, 8.95, 2.65], [15.4, 9.25, 2.95], UV_BRIGHT, { animPart: 'crossbow_string_l', rotation: { origin: [15.4, 9.1, 2.8], axis: 'y', angle: 36 } }),
        box('cb_str_r', '右蓄能弩弦', [0.6, 8.95, 2.65], [9.76, 9.25, 2.95], UV_BRIGHT, { animPart: 'crossbow_string_r', rotation: { origin: [0.6, 9.1, 2.8], axis: 'y', angle: -36 } }),
      ];

    case 'trident':
      return [
        box('tr_tail_crystal', '戟尾聚能晶锥', [7.4, -5.6, 7.4], [8.6, -2.6, 8.6], UV_GLOW, { emissive: true }),
        box('tr_tail_collar', '戟尾金套环', [6.9, -2.8, 6.9], [9.1, -1.0, 9.1], UV_TRIM),
        box('tr_shaft', '暗钢海渊长戟杆', [7.3, -1.2, 7.3], [8.7, 18.6, 8.7], UV_GRIP),
        box('tr_mid_ring', '戟杆中段金束环', [6.95, 6.4, 6.95], [9.05, 7.8, 9.05], UV_TRIM),
        box('tr_fork_base', '三叉戟黄金冠座', [3.2, 17.8, 6.8], [12.8, 19.9, 9.2], UV_TRIM),
        box('tr_fork_gem', '戟心潮汐晶核', [7.0, 17.6, 6.5], [9.0, 20.1, 9.5], UV_GLOW, { emissive: true }),
        // Center Spear Prong
        box('tr_prong_c', '中锋圣戟主刃', [7.2, 19.4, 7.25], [8.8, 26.8, 8.75], UV_PRIMARY),
        box('tr_tip_c', '中锋破浪晶尖', [7.48, 26.4, 7.48], [8.52, 29.6, 8.52], UV_GLOW, { emissive: true }),
        // Side Fork Arms + Upright Outer Prongs
        box('tr_arm_l', '左叉弧护肩', [10.8, 18.4, 7.15], [13.2, 20.8, 8.85], UV_DARK),
        box('tr_prong_l', '左叉副戟刃', [11.4, 20.2, 7.35], [12.8, 25.0, 8.65], UV_PRIMARY),
        box('tr_tip_l', '左叉流光尖', [11.55, 24.6, 7.5], [12.65, 27.4, 8.5], UV_GLOW, { emissive: true }),
        box('tr_arm_r', '右叉弧护肩', [2.8, 18.4, 7.15], [5.2, 20.8, 8.85], UV_DARK),
        box('tr_prong_r', '右叉副戟刃', [3.2, 20.2, 7.35], [4.6, 25.0, 8.65], UV_PRIMARY),
        box('tr_tip_r', '右叉流光尖', [3.35, 24.6, 7.5], [4.45, 27.4, 8.5], UV_GLOW, { emissive: true }),
      ];

    case 'hoe':
      return [
        box('ho_butt_gem', '锄尾晶锥', [7.5, -0.4, 7.5], [8.5, 0.8, 8.5], UV_GLOW, { emissive: true }),
        box('ho_pommel', '锄尾金配重', [6.8, 0.5, 6.8], [9.2, 2.3, 9.2], UV_TRIM),
        box('ho_shaft', '暗钢农圣长锄柄', [7.3, 2.1, 7.3], [8.7, 16.4, 8.7], UV_GRIP),
        box('ho_mid_ring', '锄柄中段金环', [7.05, 7.5, 7.05], [8.95, 8.7, 8.95], UV_TRIM),
        box('ho_collar', '锄首金箍套座', [6.65, 14.4, 6.4], [9.35, 17.0, 9.6], UV_TRIM),
        box('ho_rear_spur', '锄背平衡尾刺', [7.4, 15.0, 8.8], [8.6, 16.4, 11.4], UV_DARK),
        box('ho_neck', 'L型实心曲锄颈', [7.15, 14.8, 2.2], [8.85, 16.7, 7.2], UV_DARK),
        box('ho_blade_main', '前探镰型锄刃板', [7.35, 12.2, 1.4], [8.65, 16.2, 4.2], UV_PRIMARY),
        box('ho_blade_edge', '流光精耕锐刃', [7.68, 10.6, 1.1], [8.32, 13.0, 3.6], UV_GLOW, { emissive: true, rotation: { origin: [8, 12.6, 2.35], axis: 'x', angle: 22.5 } }),
      ];

    case 'shield':
      return [
        box('sd_handle', '暗钢盾背握环', [7.1, 5.2, 9.4], [8.9, 10.8, 11.4], UV_GRIP),
        box('sd_back', '暗钢加固盾背板', [2.6, 1.4, 7.8], [13.4, 15.0, 9.4], UV_DARK),
        box('sd_face', '套装主色盾面', [3.0, 2.2, 6.8], [13.0, 14.4, 8.1], UV_PRIMARY),
        box('sd_trim_top', '盾顶金镶护边', [2.2, 14.0, 6.4], [13.8, 15.4, 8.6], UV_TRIM),
        box('sd_trim_bot', '盾底V型护尖', [4.2, 0.8, 6.4], [11.8, 2.6, 8.6], UV_TRIM),
        box('sd_trim_l', '左金边框柱', [12.4, 2.2, 6.4], [13.8, 14.4, 8.6], UV_TRIM),
        box('sd_trim_r', '右金边框柱', [2.2, 2.2, 6.4], [3.6, 14.4, 8.6], UV_TRIM),
        box('sd_crest', '盾心浮雕徽章', [5.8, 6.0, 6.1], [10.2, 10.4, 7.2], UV_GLOW, { emissive: true, rotation: { origin: [8, 8.2, 6.6], axis: 'z', angle: 45 } }),
      ];

    case 'elytra':
      return [
        box('el_harness', '暗钢双翼背甲枢轴', [6.2, 8.0, 7.0], [9.8, 12.2, 9.2], UV_DARK),
        box('el_hinge_l', '左翼旋转金轴', [9.0, 9.2, 7.2], [11.2, 11.4, 9.0], UV_TRIM),
        box('el_hinge_r', '右翼旋转金轴', [4.8, 9.2, 7.2], [7.0, 11.4, 9.0], UV_TRIM),
        box('el_wing_l_main', '左鞘翅流光主翼', [10.2, 2.8, 7.5], [16.8, 11.6, 8.7], UV_PRIMARY, { rotation: { origin: [10.4, 10.4, 8.1], axis: 'z', angle: 22.5 } }),
        box('el_wing_l_glow', '左鞘翅晶羽脉', [11.8, 3.8, 7.3], [15.8, 10.4, 8.9], UV_GLOW, { emissive: true, rotation: { origin: [10.4, 10.4, 8.1], axis: 'z', angle: 22.5 } }),
        box('el_wing_r_main', '右鞘翅流光主翼', [-0.8, 2.8, 7.5], [5.8, 11.6, 8.7], UV_PRIMARY, { rotation: { origin: [5.6, 10.4, 8.1], axis: 'z', angle: -22.5 } }),
        box('el_wing_r_glow', '右鞘翅晶羽脉', [0.2, 3.8, 7.3], [4.2, 10.4, 8.9], UV_GLOW, { emissive: true, rotation: { origin: [5.6, 10.4, 8.1], axis: 'z', angle: -22.5 } }),
      ];

    case 'totem':
      return [
        box('tt_pedestal', '图腾暗钢底座', [5.6, 2.2, 6.8], [10.4, 3.8, 9.2], UV_DARK),
        box('tt_body', '不死金身躯干', [5.4, 3.6, 6.6], [10.6, 10.2, 9.4], UV_TRIM),
        box('tt_head', '神像雕冠头部', [4.8, 9.8, 6.3], [11.2, 14.2, 9.7], UV_TRIM),
        box('tt_wing_l', '图腾左展翼', [10.2, 6.8, 7.1], [14.4, 10.4, 8.9], UV_PRIMARY, { rotation: { origin: [10.4, 8.4, 8], axis: 'z', angle: 22.5 } }),
        box('tt_wing_r', '图腾右展翼', [1.6, 6.8, 7.1], [5.8, 10.4, 8.9], UV_PRIMARY, { rotation: { origin: [5.6, 8.4, 8], axis: 'z', angle: -22.5 } }),
        box('tt_eye_l', '图腾左翠晶眼', [8.6, 11.2, 6.0], [10.2, 12.6, 6.8], UV_GLOW, { emissive: true }),
        box('tt_eye_r', '图腾右翠晶眼', [5.8, 11.2, 6.0], [7.4, 12.6, 6.8], UV_GLOW, { emissive: true }),
        box('tt_heart', '复生圣晶胸核', [6.8, 5.6, 6.2], [9.2, 8.0, 9.8], UV_GLOW, { emissive: true, rotation: { origin: [8, 6.8, 8], axis: 'z', angle: 45 } }),
      ];

    case 'ingot':
      return [
        box('in_base', '神金锭底座', [4.2, 5.6, 5.8], [11.8, 8.6, 10.2], UV_PRIMARY),
        box('in_top', '神金锭斜顶', [5.0, 8.6, 6.4], [11.0, 10.2, 9.6], UV_TRIM),
        box('in_rune', '锭心能量纹', [6.8, 9.6, 7.2], [9.2, 10.6, 8.8], UV_GLOW, { emissive: true }),
      ];

    case 'crystal':
    case 'gem':
    default:
      return [
        box('cr_main', '主魔晶柱', [6.2, 4.2, 6.2], [9.8, 12.8, 9.8], UV_GLOW, { emissive: true, rotation: { origin: [8, 8.5, 8], axis: 'y', angle: 45 } }),
        box('cr_sub_l', '左伴生晶簇', [4.6, 4.0, 6.6], [7.0, 9.8, 9.4], UV_PRIMARY, { emissive: true, rotation: { origin: [6.2, 5.0, 8], axis: 'z', angle: 22.5 } }),
        box('cr_sub_r', '右伴生晶簇', [9.0, 4.0, 6.6], [11.4, 9.8, 9.4], UV_TRIM, { emissive: true, rotation: { origin: [9.8, 5.0, 8], axis: 'z', angle: -22.5 } }),
      ];
  }
}


/**
 * Generates a 64x64 Minecraft standard skin texture with hair, face, and shaded inner suit
 * so character limbs look crisp under layered 3D armor pieces.
 */
export function generatePlayerSkinDataUrl(
  hairHex = '#fde047',
  innerSuitHex = '#1e293b',
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const fillRect = (x: number, y: number, w: number, h: number, hex: string) => {
    ctx.fillStyle = hex;
    ctx.fillRect(x, y, w, h);
  };

  // Clear transparent
  ctx.clearRect(0, 0, 64, 64);

  const hairBase = hexToRgb(hairHex);
  const hairDark = hueShift(hairBase, -0.14);
  const hairLight = hueShift(hairBase, 0.1);
  const toCss = (c: RGB) => `rgb(${c.r},${c.g},${c.b})`;

  // 1. Head base [8x8x8] at UV (0,0)-(32,16)
  // Top (8,0,8,8), Front (8,8,8,8), Right (0,8,8,8), Left (16,8,8,8), Back (24,8,8,8), Bottom (16,0,8,8)
  fillRect(8, 0, 8, 8, toCss(hairBase));
  fillRect(10, 2, 4, 4, toCss(hairLight));
  fillRect(0, 8, 8, 8, toCss(hairBase)); // right side hair
  fillRect(16, 8, 8, 8, toCss(hairBase)); // left side hair
  fillRect(24, 8, 8, 8, toCss(hairDark)); // back hair
  fillRect(16, 0, 8, 8, '#e8be9e'); // bottom chin

  // Face at (8,8,8,8)
  fillRect(8, 8, 8, 8, '#f6d4ba');
  // Shaded hair bangs on top of face
  fillRect(8, 8, 8, 2, toCss(hairBase));
  fillRect(9, 10, 6, 1, toCss(hairLight));
  fillRect(8, 10, 1, 2, toCss(hairDark));
  fillRect(15, 10, 1, 2, toCss(hairDark));
  // Expressive anime-MC eyes with subtle white highlight
  fillRect(9, 12, 1, 2, '#1e1b2e');
  fillRect(10, 12, 1, 1, '#3b82f6');
  fillRect(10, 13, 1, 1, '#1e1b2e');
  fillRect(9, 12, 1, 1, '#ffffff');
  fillRect(13, 12, 1, 1, '#3b82f6');
  fillRect(13, 13, 1, 1, '#1e1b2e');
  fillRect(14, 12, 1, 2, '#1e1b2e');
  fillRect(14, 12, 1, 1, '#ffffff');
  // Subtle blush & mouth
  fillRect(8, 14, 1, 1, '#f3b09c');
  fillRect(15, 14, 1, 1, '#f3b09c');
  fillRect(11, 14, 2, 1, '#d89b78');

  // 2. Torso [8x12x4] at (16,16)-(40,32)
  fillRect(16, 16, 24, 16, innerSuitHex);
  fillRect(20, 20, 8, 12, innerSuitHex);
  fillRect(22, 22, 4, 8, '#334155');

  // 3. Right Arm (40,16)-(56,32) & Left Arm (32,48)-(48,64)
  fillRect(40, 16, 16, 16, innerSuitHex);
  fillRect(40, 29, 16, 3, '#f6d4ba'); // right wrist/hand wrap all 4 sides
  fillRect(48, 16, 4, 4, '#e8be9e'); // right fist bottom palm
  fillRect(32, 48, 16, 16, innerSuitHex);
  fillRect(32, 61, 16, 3, '#f6d4ba'); // left wrist/hand wrap all 4 sides
  fillRect(40, 48, 4, 4, '#e8be9e'); // left fist bottom palm

  // 4. Right Leg (0,16)-(16,32) & Left Leg (16,48)-(32,64)
  fillRect(0, 16, 16, 16, innerSuitHex);
  fillRect(16, 48, 16, 16, innerSuitHex);

  return canvas.toDataURL('image/png');
}
