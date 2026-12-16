/**
 * 84×44 Animated Pixel Diorama Renderer for the 5 Christmas Limited Cards ("圣诞夜五人行").
 *
 * Each card gets a bespoke winter scene (hearth, aurora, theater, window, postbox),
 * hand-authored chibi sprite, animated snowfall, twinkling lights, and zero-GC reusable
 * ImageData painting so 60fps card reveals stay completely smooth on mobile WebViews.
 */

import type { XmasCardSpec } from '../core/christmas-pack';

const W = 84;
const H = 44;

interface PixWriter {
  set(x: number, y: number, hex: string): void;
  blend(x: number, y: number, hex: string, alpha: number): void;
  rect(x: number, y: number, w: number, h: number, hex: string): void;
  stamp(rows: readonly string[], ox: number, oy: number, pal: Record<string, string>): void;
}

const rgbMap = new Map<string, [number, number, number]>();
function hexRgb(hex: string): [number, number, number] {
  let v = rgbMap.get(hex);
  if (!v) {
    const c = hex.startsWith('#') ? hex.slice(1) : hex;
    v = [
      parseInt(c.slice(0, 2), 16) || 0,
      parseInt(c.slice(2, 4), 16) || 0,
      parseInt(c.slice(4, 6), 16) || 0,
    ];
    rgbMap.set(hex, v);
  }
  return v;
}

function makeWriter(buf: Uint8ClampedArray): PixWriter {
  const api: PixWriter = {
    set(x, y, hex) {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
      const [r, g, b] = hexRgb(hex);
      const o = (iy * W + ix) * 4;
      buf[o] = r;
      buf[o + 1] = g;
      buf[o + 2] = b;
      buf[o + 3] = 255;
    },
    blend(x, y, hex, alpha) {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix < 0 || iy < 0 || ix >= W || iy >= H || alpha <= 0) return;
      const [r, g, b] = hexRgb(hex);
      const o = (iy * W + ix) * 4;
      const a = Math.min(1, alpha);
      buf[o] = Math.round(buf[o] + (r - buf[o]) * a);
      buf[o + 1] = Math.round(buf[o + 1] + (g - buf[o + 1]) * a);
      buf[o + 2] = Math.round(buf[o + 2] + (b - buf[o + 2]) * a);
      buf[o + 3] = 255;
    },
    rect(x, y, w, h, hex) {
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) api.set(xx, yy, hex);
      }
    },
    stamp(rows, ox, oy, pal) {
      for (let ry = 0; ry < rows.length; ry++) {
        const row = rows[ry];
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx];
          if (ch === '.' || ch === ' ') continue;
          const col = pal[ch];
          if (col) api.set(ox + rx, oy + ry, col);
        }
      }
    },
  };
  return api;
}

function drawPineTree(p: PixWriter, cx: number, baseY: number, tiers: number, dark: string, mid: string, light: string) {
  p.rect(cx - 1, baseY - 2, 2, 3, '#5a3922');
  for (let t = 0; t < tiers; t++) {
    const ty = baseY - 3 - t * 4;
    const hw = tiers - t + 2;
    for (let dy = 0; dy < 5; dy++) {
      const w = Math.max(0, hw - dy);
      for (let dx = -w; dx <= w; dx++) {
        const col = dy === 0 ? light : dx < 0 ? dark : mid;
        p.set(cx + dx, ty - dy, col);
      }
    }
  }
}

function drawGiftBox(p: PixWriter, x: number, y: number, w: number, h: number, boxCol: string, ribCol: string) {
  p.rect(x, y, w, h, boxCol);
  const mx = x + Math.floor(w / 2);
  p.rect(mx, y, 1, h, ribCol);
  p.rect(x, y + Math.floor(h / 2), w, 1, ribCol);
  p.set(mx - 1, y - 1, ribCol);
  p.set(mx + 1, y - 1, ribCol);
}

// Hand-authored crisp chibi sprites for the 5 Christmas characters
const SPRITE_SANTA = [
  '....RRRR....',
  '...RRRRRW...',
  '..WWWWWWWW..',
  '..WSSSSSSW..',
  '..WSEWSESW..',
  '..WWBBBBWW..',
  '...BBBBBB...',
  '..RRRRRRRR..',
  '.RRGGGGGGGR.',
  '.RRRRYYRRRR.',
  '..RRRRRRRR..',
  '..WWWWWWWW..',
  '...KK..KK...',
];

const SPRITE_RUDOLPH = [
  '.A..A..A..A.',
  '..AA....AA..',
  '...BBBBBB...',
  '..BBSSSSBB..',
  '..BKEBBKEB..',
  '..BBBNRBBB..',
  '...BBBBBB...',
  '..GGGRRGGG..',
  '.BBBBBBBBBB.',
  '.BBBBSSBBBB.',
  '..BB....BB..',
  '..KK....KK..',
];

const SPRITE_NUTCRACKER = [
  '...KKKKKK...',
  '...KGGGGK...',
  '...KKKKKK...',
  '..KSSSSSSK..',
  '..KSEKSESK..',
  '..KWWWWWWK..',
  '...KWWWWK...',
  '..RRRRRRRR..',
  '.RRGYYYYGRR.',
  '.RRRRGGGRRR.',
  '..BBBBBBBB..',
  '...BB..BB...',
  '...KK..KK...',
];

const SPRITE_MATCH_GIRL = [
  '...YYYYYY...',
  '..YYYYYYYY..',
  '..YSSSSSSY..',
  '..YSEYSESY..',
  '..YSSPPSSY..',
  '...RRRRRR...',
  '..RRWWWWWR..',
  '..CCCCCCCC..',
  '..CCCCCCCC..',
  '..CCCCCCCC..',
  '...SS..SS...',
  '...BB..BB...',
];

const SPRITE_POSTMAN = [
  '...GGGGGG...',
  '..GGYYYYGG..',
  '..KKKKKKKK..',
  '..GSSSSSSG..',
  '..GSEGSESG..',
  '...RRRRRR...',
  '..GGGGGGGG..',
  '.GGGYYYYGGG.',
  '.GGGBBBBGGG.',
  '..GGGGGGGG..',
  '...DD..DD...',
  '...KK..KK...',
];

export interface CompiledXmasScene {
  base: Uint8ClampedArray;
  spec: XmasCardSpec;
  snowSeeds: Array<{ x: number; y: number; sp: number; ph: number; gold: boolean }>;
}

const sceneCache = new Map<number, CompiledXmasScene>();

export function buildXmasScene(spec: XmasCardSpec): CompiledXmasScene {
  const cached = sceneCache.get(spec.id);
  if (cached) return cached;

  const base = new Uint8ClampedArray(W * H * 4);
  const p = makeWriter(base);

  // 1. Sky gradient tuned per scene
  const skyBands: Record<XmasCardSpec['scene'], string[]> = {
    hearth: ['#0f1430', '#182148', '#233160', '#334674'],
    aurora: ['#0a1228', '#102242', '#173459', '#1e4266'],
    theater: ['#1c0f2b', '#2b1642', '#3d1d52', '#52255c'],
    window: ['#1a1732', '#29224a', '#3b2c58', '#51375c'],
    postbox: ['#111936', '#1a274d', '#243763', '#324a78'],
  };
  const bands = skyBands[spec.scene];
  for (let y = 0; y < 24; y++) {
    const col = bands[Math.min(bands.length - 1, Math.floor((y / 24) * bands.length))];
    for (let x = 0; x < W; x++) p.set(x, y, col);
  }

  // Crescent moon or warm stars in upper sky
  if (spec.scene === 'hearth' || spec.scene === 'postbox') {
    p.rect(10, 4, 4, 4, '#fff4c4');
    p.rect(12, 3, 3, 4, bands[0]);
  }
  const starCoords = [
    [24, 5], [38, 3], [52, 7], [68, 4], [76, 9], [18, 12], [62, 11], [31, 10],
  ];
  for (let i = 0; i < starCoords.length; i++) {
    p.set(starCoords[i][0], starCoords[i][1], i % 2 ? '#fff4cc' : '#a8c8f5');
  }

  // 2. Snowy ground plane with gentle winter hill contour
  for (let y = 22; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const hill = 24 + Math.round(Math.sin(x * 0.08 + spec.index) * 1.6);
      if (y < hill) continue;
      const depth = y - hill;
      const col = depth < 2 ? '#f7fbff' : depth < 7 ? '#e3eef9' : (x + y) % 4 === 0 ? '#cdddf0' : '#d8e6f4';
      p.set(x, y, col);
    }
  }

  // 3. Scene-specific architecture & landmarks
  if (spec.scene === 'hearth') {
    // Cozy snowy cabin with glowing chimney hearth + pine trees + gifts
    drawPineTree(p, 12, 27, 3, '#143629', '#1e4e3c', '#2c6b52');
    drawPineTree(p, 71, 27, 3, '#143629', '#1e4e3c', '#2c6b52');
    // Cabin on left-back
    p.rect(17, 17, 16, 11, '#6f4830');
    p.rect(28, 11, 3, 6, '#7a4536'); // chimney
    for (let ry = 0; ry < 6; ry++) {
      p.rect(15 + ry, 17 - ry, 20 - ry * 2, 1, ry === 0 ? '#f6fbff' : '#9e2a2b');
    }
    p.rect(22, 20, 5, 5, '#ffdf7a');
    p.rect(24, 20, 1, 5, '#6f4830');
    p.rect(22, 22, 5, 1, '#6f4830');
    // Festive Christmas tree on right
    drawPineTree(p, 60, 29, 4, '#133a2b', '#1f5741', '#2f7a5c');
    p.set(60, 11, '#ffe678');
    p.set(58, 19, '#e04545');
    p.set(62, 21, '#ffd966');
    p.set(57, 25, '#8ee8ff');
    p.set(63, 25, '#e04545');
    drawGiftBox(p, 52, 29, 5, 4, '#b53335', '#f7d57c');
    drawGiftBox(p, 64, 30, 5, 4, '#295796', '#f7d57c');
  } else if (spec.scene === 'aurora') {
    // Snowy tundra pines & sleigh silhouette
    drawPineTree(p, 10, 28, 3, '#143832', '#1d5248', '#2a7062');
    drawPineTree(p, 20, 26, 2, '#143832', '#1d5248', '#2a7062');
    drawPineTree(p, 72, 28, 3, '#143832', '#1d5248', '#2a7062');
    // Wooden sleigh on left-back
    p.rect(56, 26, 13, 4, '#8e282a');
    p.rect(55, 30, 15, 1, '#d9a441');
    p.rect(58, 24, 8, 2, '#b53335');
    drawGiftBox(p, 59, 22, 4, 3, '#2d6a4f', '#ffd966');
  } else if (spec.scene === 'theater') {
    // Velvet curtains + golden theater proscenium arch + candy canes
    p.rect(0, 0, 8, H, '#7a1922');
    p.rect(7, 0, 2, H, '#a82934');
    p.rect(W - 8, 0, 8, H, '#7a1922');
    p.rect(W - 10, 0, 2, H, '#a82934');
    p.rect(0, 0, W, 3, '#c9963c');
    p.rect(0, 3, W, 1, '#ffe699');
    // Golden theater floor planks
    p.rect(8, 32, W - 16, 12, '#5a3622');
    p.rect(8, 32, W - 16, 1, '#d9a441');
    for (let y = 34; y < H; y += 3) p.rect(8, y, W - 16, 1, '#472a1a');
    // Twin miniature holiday trees
    drawPineTree(p, 18, 32, 3, '#174030', '#245e47', '#358062');
    drawPineTree(p, 66, 32, 3, '#174030', '#245e47', '#358062');
    drawGiftBox(p, 22, 30, 5, 4, '#c43737', '#ffe285');
    drawGiftBox(p, 58, 30, 5, 4, '#325fa8', '#ffe285');
  } else if (spec.scene === 'window') {
    // Warm cottage window glowing out onto snow + Christmas tree inside
    p.rect(14, 7, 26, 21, '#4a2f22');
    p.rect(16, 9, 22, 17, '#ffcf6b');
    p.rect(17, 10, 20, 15, '#ffe699');
    // Inside window: glowing tree & table
    drawPineTree(p, 24, 24, 3, '#1a4a36', '#24664b', '#328261');
    p.set(24, 12, '#fff8cc');
    p.rect(31, 21, 5, 3, '#b53335'); // warm feast dish
    // Window mullion frame
    p.rect(26, 9, 2, 17, '#4a2f22');
    p.rect(16, 17, 22, 2, '#4a2f22');
    p.rect(13, 27, 28, 2, '#f7fbff'); // snow on sill
    drawPineTree(p, 68, 28, 3, '#163d2f', '#215743', '#2f755b');
  } else {
    // Winter Post Office porch + crimson mailbox + warm hanging snow lantern
    p.rect(12, 12, 20, 17, '#34475e');
    p.rect(10, 10, 24, 3, '#f6fbff');
    p.rect(16, 16, 12, 7, '#ffe28c');
    p.rect(21, 16, 2, 7, '#34475e');
    // Crimson vintage postbox on right
    p.rect(60, 22, 7, 10, '#a8292b');
    p.rect(59, 20, 9, 2, '#f7fbff');
    p.rect(61, 24, 5, 1, '#261418');
    p.rect(62, 27, 3, 2, '#f5d276');
    // Hanging lamp post
    p.rect(52, 13, 1, 19, '#2a2c38');
    p.rect(50, 13, 5, 1, '#2a2c38');
    p.rect(49, 14, 3, 4, '#ffe588');
  }

  // Deterministic falling snow seeds
  const snowSeeds = Array.from({ length: 18 }, (_, i) => ({
    x: (i * 19 + spec.index * 11) % W,
    y: (i * 13 + spec.index * 7) % H,
    sp: 3.5 + (i % 4) * 1.6,
    ph: i * 1.15,
    gold: spec.tier >= 3 && i % 4 === 0,
  }));

  const compiled: CompiledXmasScene = { base, spec, snowSeeds };
  sceneCache.set(spec.id, compiled);
  return compiled;
}

let scratchImg: ImageData | null = null;
let scratchWriter: PixWriter | null = null;

export function paintXmasScene(canvas: HTMLCanvasElement, scene: CompiledXmasScene, tSec: number): void {
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (!scratchImg || !scratchWriter) {
    scratchImg = new ImageData(W, H);
    scratchWriter = makeWriter(scratchImg.data);
  }
  scratchImg.data.set(scene.base);
  const p = scratchWriter;
  const { spec } = scene;

  // Scene-specific live ambient light / aurora animation
  if (spec.scene === 'aurora') {
    for (let x = 0; x < W; x++) {
      const y0 = Math.round(7 + Math.sin(x * 0.11 + tSec * 1.4) * 3);
      p.blend(x, y0, '#5ef0b8', 0.42);
      p.blend(x, y0 + 1, '#48d6c8', 0.34);
      p.blend(x, y0 + 2, '#8b74ff', 0.25);
    }
  } else if (spec.scene === 'hearth' || spec.scene === 'window') {
    const pulse = 0.22 + Math.sin(tSec * 5.2) * 0.08;
    const gx = spec.scene === 'hearth' ? 24 : 27;
    const gy = spec.scene === 'hearth' ? 22 : 18;
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -8; dx <= 8; dx++) {
        const dist = Math.hypot(dx / 8, dy / 6);
        if (dist < 1) p.blend(gx + dx, gy + dy, '#ffd978', (1 - dist) * pulse);
      }
    }
  } else if (spec.scene === 'postbox') {
    const pulse = 0.26 + Math.sin(tSec * 3.8) * 0.08;
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const dist = Math.hypot(dx, dy) / 5;
        if (dist < 1) p.blend(50 + dx, 16 + dy, '#ffe48f', (1 - dist) * pulse);
      }
    }
  }

  // Gentle character bobbing & ground shadow
  const bob = Math.sin(tSec * 2.6 + spec.index) > 0.35 ? -1 : 0;
  const cx = 36;
  const cy = 24 + bob;
  for (let dx = 1; dx <= 10; dx++) p.blend(cx + dx, 37, '#1b2740', 0.28);

  if (spec.scene === 'hearth') {
    p.stamp(SPRITE_SANTA, cx, cy, {
      R: '#c22f32', W: '#fffdf8', S: '#ffd8bd', E: '#1d1620', B: '#f4f0e8', G: '#26202a', Y: '#f5c84e', K: '#2a1d18',
    });
  } else if (spec.scene === 'aurora') {
    p.stamp(SPRITE_RUDOLPH, cx, cy + 1, {
      A: '#6b4528', B: '#9a643b', S: '#d9b08c', K: '#221814', E: '#1b1414', N: '#ff3b3b', R: '#c22f32', G: '#246647',
    });
    // Glowing red nose beacon pulse!
    const glow = 0.45 + Math.sin(tSec * 5) * 0.25;
    p.set(cx + 6, cy + 6, '#ff4d4d');
    p.blend(cx + 5, cy + 6, '#ff6e6e', glow);
    p.blend(cx + 7, cy + 6, '#ff6e6e', glow);
    p.blend(cx + 6, cy + 5, '#ff9c9c', glow);
    p.blend(cx + 6, cy + 7, '#ff6e6e', glow);
  } else if (spec.scene === 'theater') {
    p.stamp(SPRITE_NUTCRACKER, cx, cy, {
      K: '#1f1c2b', G: '#f2c652', S: '#ffe0c8', E: '#1c1824', W: '#f4f2ee', R: '#bd2b30', Y: '#ffe38a', B: '#294987',
    });
  } else if (spec.scene === 'window') {
    p.stamp(SPRITE_MATCH_GIRL, cx, cy + 1, {
      Y: '#e0b052', S: '#ffe1cc', E: '#2a1e24', P: '#f29ea6', R: '#b53335', W: '#fff5de', C: '#4f6d8a', B: '#5c3c28',
    });
    // Tiny warm flame held in hand
    const fx = cx + 11;
    const fy = cy + 6;
    p.set(fx, fy + 1, '#9c6838');
    p.set(fx, fy, Math.sin(tSec * 12) > 0 ? '#fff2a6' : '#ffb838');
    p.blend(fx, fy - 1, '#ffe48c', 0.65);
    p.blend(fx + 1, fy, '#ffbe48', 0.45);
    p.blend(fx - 1, fy, '#ffbe48', 0.45);
  } else {
    p.stamp(SPRITE_POSTMAN, cx, cy + 1, {
      G: '#1f543e', Y: '#f0c454', K: '#1d1c26', S: '#ffdcc4', E: '#1e1924', R: '#b83234', B: '#8a5a30', D: '#24303e',
    });
    // Held wax-sealed letter envelope
    p.rect(cx + 10, cy + 7, 4, 3, '#fff9ec');
    p.set(cx + 12, cy + 8, '#c22f32');
  }

  // Animated falling snow & holiday sparkles
  for (const s of scene.snowSeeds) {
    const sx = (s.x + Math.sin(tSec * 1.3 + s.ph) * 3 + W) % W;
    const sy = (s.y + tSec * s.sp) % H;
    p.set(sx, sy, s.gold ? '#ffe48a' : '#ffffff');
  }

  ctx.putImageData(scratchImg, 0, 0);
}
