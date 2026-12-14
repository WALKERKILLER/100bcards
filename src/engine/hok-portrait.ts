/**
 * Honor of Kings 84×44 Isometric Pixel Diorama & Chibi Character Renderer.
 * Built to match 100bcards' native pxBuild/pxFigure visual language while adding
 * HOK-specific scenes (rift, changan, cyber), weapons, animal ears/horns,
 * back accessories (wings, mechWing, halo, ribbon, cape, swords), and
 * rarity-graded dynamic animations (N/R/SR/SSR/UR).
 */

export interface HokAvatarSpec {
  head: string;
  body: string;
  item: string | null;
  hat: string | null;
  back: string | null;
  skin: string;
  hair: string;
  cloth: string;
  trim: string;
  legs: string;
  scene: string;
  sky: number;
  aura: string;
}

export interface HokSkinCard {
  id: string;
  heroId: number;
  hero: string;
  heroTitle: string;
  skinIndex: number;
  name: string;
  tier: 0 | 1 | 2 | 3 | 4;
  tag: string;
  series: string;
  lane: string;
  female: boolean;
  specialties: string[];
  baseStats: [number, number, number, number, number, number];
  wish: string;
  release: string;
  avatar: HokAvatarSpec;
}

export const PX_W = 84;
export const PX_H = 44;
const ISO_OX = 42;
const ISO_OY = -8;
const PX_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const rgbCache = new Map<string, [number, number, number]>();
function pxRgb(hex: string): [number, number, number] {
  let v = rgbCache.get(hex);
  if (!v) {
    const clean = hex.startsWith('#') ? hex.slice(1) : hex;
    const full = clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.padEnd(6, '0');
    v = [
      parseInt(full.slice(0, 2), 16) || 0,
      parseInt(full.slice(2, 4), 16) || 0,
      parseInt(full.slice(4, 6), 16) || 0,
    ];
    rgbCache.set(hex, v);
  }
  return v;
}

function pxMix(a: string, b: string, t: number): string {
  const x = pxRgb(a);
  const y = pxRgb(b);
  const r = Math.round(x[0] + (y[0] - x[0]) * t).toString(16).padStart(2, '0');
  const g = Math.round(x[1] + (y[1] - x[1]) * t).toString(16).padStart(2, '0');
  const bl = Math.round(x[2] + (y[2] - x[2]) * t).toString(16).padStart(2, '0');
  return `#${r}${g}${bl}`;
}

function hashSeed(str: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let s = h || 0x49ca4fc1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isoX = (gx: number, gy: number) => ISO_OX + (gx - gy) * 4;
const isoY = (gx: number, gy: number, z = 0) => ISO_OY + (gx + gy) * 2 - z;

interface BufferApi {
  d: Uint8ClampedArray;
  raw(x: number, y: number, c: string): void;
  set(x: number, y: number, c: string): void;
  blend(x: number, y: number, c: string, alpha: number): void;
  rect(x: number, y: number, w: number, h: number, c: string): void;
  oval(cx: number, cy: number, rx: number, ry: number, c: string, c2?: string): void;
  stamp(rows: readonly string[], x: number, y: number, pal: Record<string, string>, raw?: boolean): void;
  shade(x: number, y: number, f: number): void;
  shadow(cx: number, cy: number, rx: number): void;
  box(gx: number, gy: number, w: number, d2: number, h: number, cols: [string, string, string], z0?: number): void;
  roof(gx: number, gy: number, w: number, d2: number, hh: number, cols: [string, string], z0?: number): void;
}

function pxBuffer(d: Uint8ClampedArray, tint: ((c: string) => string) | null): BufferApi {
  const col = tint ? (c: string) => tint(c) : (c: string) => c;
  const B: BufferApi = {
    d,
    raw(x, y, c) {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 0 || y < 0 || x >= PX_W || y >= PX_H) return;
      const v = pxRgb(c);
      const i = (y * PX_W + x) * 4;
      d[i] = v[0];
      d[i + 1] = v[1];
      d[i + 2] = v[2];
      d[i + 3] = 255;
    },
    set(x, y, c) {
      B.raw(x, y, col(c));
    },
    blend(x, y, c, alpha) {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 0 || y < 0 || x >= PX_W || y >= PX_H) return;
      const v = pxRgb(c);
      const i = (y * PX_W + x) * 4;
      d[i] = Math.round(d[i] * (1 - alpha) + v[0] * alpha);
      d[i + 1] = Math.round(d[i + 1] * (1 - alpha) + v[1] * alpha);
      d[i + 2] = Math.round(d[i + 2] * (1 - alpha) + v[2] * alpha);
      d[i + 3] = 255;
    },
    rect(x, y, w, h, c) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) B.set(x + i, y + j, c);
    },
    oval(cx, cy, rx, ry, c, c2) {
      for (let y = -ry; y <= ry; y++) {
        for (let x = -rx; x <= rx; x++) {
          if ((x / rx) ** 2 + (y / ry) ** 2 <= 1.08) {
            B.set(cx + x, cy + y, c2 && (x > rx * 0.25 || y > ry * 0.45) ? c2 : c);
          }
        }
      }
    },
    stamp(rows, x, y, pal, raw = false) {
      for (let j = 0; j < rows.length; j++) {
        const row = rows[j];
        for (let i = 0; i < row.length; i++) {
          const ch = row[i];
          if (ch !== '.' && pal[ch]) {
            if (raw) B.raw(x + i, y + j, pal[ch]);
            else B.set(x + i, y + j, pal[ch]);
          }
        }
      }
    },
    shade(x, y, f) {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 0 || y < 0 || x >= PX_W || y >= PX_H) return;
      const i = (y * PX_W + x) * 4;
      d[i] *= f;
      d[i + 1] *= f;
      d[i + 2] *= f;
    },
    shadow(cx, cy, rx) {
      for (let x = -rx; x <= rx; x++) {
        B.shade(cx + x, cy, 0.76);
        if (Math.abs(x) < rx - 1) B.shade(cx + x, cy + 1, 0.8);
      }
    },
    box(gx, gy, w, d2, h, [top, left, right], z0 = 0) {
      const Lx = isoX(gx, gy + d2), Ly = isoY(gx, gy + d2);
      const Bx = isoX(gx, gy), By = isoY(gx, gy);
      const Rx = isoX(gx + w, gy);
      const Fx = isoX(gx + w, gy + d2), Fy = isoY(gx + w, gy + d2);
      const lo = (x: number) => Math.floor(x < Fx ? Ly + (x - Lx + 1) / 2 : Fy - (x - Fx) / 2) - z0;
      const up = (x: number) => Math.floor(x < Bx ? Ly - (x - Lx + 1) / 2 : By + (x - Bx) / 2) - z0;
      const x0 = Math.round(Lx), x1 = Math.round(Rx), rim = pxMix(top, '#ffffff', 0.22);
      for (let x = x0; x < x1; x++) {
        const yb = lo(x) - h, yt = up(x) - h;
        for (let y = yt; y < yb; y++) B.set(x, y, y === yb - 1 && h > 0 ? rim : top);
        for (let y = yb; y < yb + h; y++) B.set(x, y, x < Fx ? left : right);
      }
    },
    roof(gx, gy, w, d2, hh, [left, right], z0 = 0) {
      const Lx = isoX(gx, gy + d2), Ly = isoY(gx, gy + d2) - z0;
      const Rx = isoX(gx + w, gy), Ry = isoY(gx + w, gy) - z0;
      const Fx = isoX(gx + w, gy + d2), Fy = isoY(gx + w, gy + d2) - z0;
      const Ax = isoX(gx + w / 2, gy + d2 / 2), Ay = isoY(gx + w / 2, gy + d2 / 2) - z0 - hh;
      for (let x = Math.round(Lx); x < Math.round(Rx); x++) {
        const yb = Math.floor(x < Fx ? Ly + (x - Lx + 1) / 2 : Fy - (x - Fx) / 2);
        const yt = Math.round(
          x < Ax
            ? Ly + (Ay - Ly) * (x - Lx) / (Ax - Lx || 1)
            : Ay + (Ry - Ay) * (x - Ax) / (Rx - Ax || 1),
        );
        for (let y = yt; y < yb; y++) B.set(x, y, x < Ax ? (y === yt ? pxMix(left, '#ffffff', 0.24) : left) : right);
      }
    },
  };
  return B;
}

const PX_SKIES: readonly [readonly string[], 'day' | 'dusk' | 'dawn' | 'night'][] = [
  [['#6bbef8', '#c6ecff'], 'day'],
  [['#8ad0ff', '#e4f6ff'], 'day'],
  [['#523e8e', '#dc6a6e', '#ffcb80'], 'dusk'],
  [['#f8acc4', '#ffe2b6'], 'dawn'],
  [['#12163c', '#2c3876'], 'night'],
];

const PX_HEADS: Record<string, readonly string[]> = {
  short:   ['.....', '..kkk', '.khhh', 'khhHh', 'khhhh', 'khsss', 'ksses', 'kpsss', '.ksss'],
  crop:    ['.....', '..kkk', '.khhh', 'khHhh', 'khsss', 'kssss', 'ksses', 'kpsss', '.ksss'],
  bald:    ['.....', '..kkk', '.ksss', 'kssss', 'kssss', 'kssss', 'ksses', 'kpsss', '.ksss'],
  topknot: ['....k', '...kh', '..kkh', '.khhh', 'khhHh', 'khsss', 'ksses', 'kpsss', '.ksss'],
  bun:     ['...kk', '..khh', '.kkhh', '.khhh', 'khhHh', 'khsss', 'ksses', 'kpsss', '.ksss'],
  long:    ['.....', '..kkk', '.khhh', 'khHhh', 'khhhh', 'khhss', 'khses', 'khpss', 'khkss'],
  bob:     ['.....', '..kkk', '.khhh', 'khHhh', 'khhhh', 'khhss', 'khses', 'khpss', '.kkss'],
  afro:    ['.kkkk', 'khhhh', 'khhhh', 'khhHh', 'khhhh', 'khsss', 'ksses', 'kpsss', '.ksss'],
  tails:   ['.....', '..kkk', 'kkhhh', 'khHhh', 'khhhh', 'khsss', 'kkses', 'khpss', 'khkss'],
  helmet:  ['....k', '..kka', '.kaaa', 'kaaAa', 'kaaaa', 'kasss', 'kases', 'kpsss', '.ksss'],
  hood:    ['.....', '..kkk', '.kaaa', 'kaaAa', 'kaass', 'kasss', 'kases', 'kapss', '.kass'],
};

const PX_BODIES: Record<string, readonly string[]> = {
  robe:  ['kcccd', 'kcCcc', 'kcCcc', '.kCcc', '..kok'],
  sash:  ['kcccd', 'kcCcc', 'kdddd', '.kCcc', '..kok'],
  shirt: ['.kccd', 'kccCc', 'kscCc', '..ktt', '..kok'],
  dress: ['.kccd', 'kccCc', '.kcCc', 'kccCc', '..kok'],
  bare:  ['.ksss', 'kssss', 'kssss', '..kcc', '..ksk'],
  wrap:  ['.kscc', 'kscCc', 'ksccc', '..kCc', '..ksk'],
  armor: ['kaaad', 'kaAaa', 'kdccc', '..ktt', '..kok'],
  suit:  ['.kccd', 'kccCd', 'kscCc', '..ktt', '..kok'],
};

// Headgear & ears drawn over head (ox, oy relative to figure top-left)
// Uses dynamic palette tokens: d=trim, D=trim light, h=hair, H=hair light, k=outline, w=white, p=pink
const HOK_HATS: Record<string, [readonly string[], number, number]> = {
  foxEars:   [['.kk....kk.', 'kphk..khpk', 'khhk..khhk'], 0, 0],
  catEars:   [['..k....k..', '.kpk..kpk.'], 0, 1],
  bunnyEars: [['..kk..kk..', '..kp..pk..', '..kh..hk..', '..kh..hk..'], 0, -2],
  horns:     [['.d......d.', 'dd......dd', '.dk....kd.'], 0, 0],
  plume:     [['d........d', '.d......d.', '..d....d..', '...dddd...'], 0, -2],
  visor:     [['..kDDDDk..', '.kDddddDk.'], 0, 5],
  haloCrown: [['..D.DD.D..', '.d......d.', '..dddddd..'], 0, -2],
  tiara:     [['...dDd....', '..ddddd...'], 0, 1],
  ribbonHat: [['.dd....dd.', '..dD..Dd..'], 0, 1],
  crown:     [['..d.dd.d..', '..dddddd..'], 0, 0],
  conical:   [['....dd....', '..ddDDdd..', 'dddDDDDddd'], 0, 1],
  flower:    [['.d........', 'dwd.......', '.d........'], 1, 2],
  fedora:    [['...kkkk...', '..kddddk..', '.kkkkkkkk.'], 0, 0],
  tophat:    [['...kkkk...', '...kkkk...', '...kddk...', '.kkkkkkkk.'], 0, -2],
  beret:     [['..ddddd...', '.ddDDDdd..'], 0, 1],
  helmet:    [['...kddk...', '..kddddk..'], 0, 0],
  cap:       [['..dddddd..', '.ddDDDDddd'], 0, 1],
  santaHat:  [['....ww....', '...drrw...', '..drrrr...', '.wwwwwwww.'], 0, -1],
  glasses:   [['.kdk..kdk.', '.kwk..kwk.'], 0, 5],
};

// Right-hand weapons (drawn at x + ox, y + oy). Uses dynamic trim/metal palette!
const HOK_ITEMS: Record<string, [readonly string[], number, number]> = {
  sword:      [['.w.', '.m.', '.m.', '.m.', 'ddd', '.n.'], 10, 5],
  greatsword: [['.ww', 'mwm', 'mwm', 'mwm', 'ddd', '.n.'], 9, 5],
  halberd:    [['dmd', '.mw', '.n.', '.n.', '.n.', '.n.', '.n.', '.n.', '.n.'], 9, 3],
  staff:      [['.D.', 'dwd', '.n.', '.n.', '.n.', '.n.', '.n.', '.n.'], 9, 4],
  fan:        [['.ddd.', 'dDDDd', 'dDwDd', '.ddd.', '..n..'], 8, 7],
  bow:        [['.dd.', 'n..d', 'n..d', 'n..d', '.dd.'], 9, 6],
  gun:        [['kmmD', 'kddk', '..k.'], 9, 8],
  dagger:     [['..w', '.dm', 'k.d', '.d.'], 9, 8],
  umbrella:   [['..ddD..', '.dDDDd.', 'dddDddd', '...n...', '...n...', '...n...'], 7, 3],
  lute:       [['.n.', '.n.', 'ddd', 'dDd', '.d.'], 9, 7],
  hammer:     [['kDDk', 'kddk', '.kn.', '..n.', '..n.'], 9, 6],
  shield:     [['kddk', 'dDDd', 'dwd.', '.dd.'], 9, 8],
  orb:        [['.D.', 'DwD', '.D.'], 10, 7],
  lantern:    [['.k.', 'dDd', 'dwd', '.k.'], 9, 7],
  scroll:     [['www', 'wdw', 'www'], 9, 9],
  ball:       [['.kw.', 'wkwk', '.wk.'], 9, 10],
  bat:        [['..dd', '.dD.', 'dn..', 'n...'], 9, 6],
};

// Back accessories drawn BEHIND the character (centered around figure x0, y0)
function drawBackAccessory(
  B: BufferApi,
  back: string | null,
  x0: number,
  y0: number,
  t: number,
  trim: string,
  cloth: string,
  tier: number,
) {
  if (!back) return;
  const hi = pxMix(trim, '#ffffff', 0.45);
  const lo = pxMix(trim, '#221830', 0.35);
  const flap = Math.floor(t * 2.4) % 2;

  if (back === 'wings') {
    const wy = y0 + 7 - flap;
    const wingL = ['ww..', 'wDw.', '.DDw', '..dd'];
    const wingR = ['..ww', '.wDw', 'wDD.', 'dd..'];
    B.stamp(wingL, x0 - 4, wy, { w: '#ffffff', D: hi, d: trim }, tier >= 3);
    B.stamp(wingR, x0 + 10, wy, { w: '#ffffff', D: hi, d: trim }, tier >= 3);
  } else if (back === 'mechWing') {
    const wy = y0 + 6;
    const pulse = Math.sin(t * 4) > 0 ? hi : trim;
    const mL = ['kD..', 'kdk.', '.kDk', '..k.'];
    const mR = ['..Dk', '.kdk', 'kDk.', '.k..'];
    B.stamp(mL, x0 - 4, wy, { k: '#222838', D: pulse, d: trim }, true);
    B.stamp(mR, x0 + 10, wy, { k: '#222838', D: pulse, d: trim }, true);
  } else if (back === 'halo') {
    const cx = x0 + 5;
    const cy = y0 + 5;
    const r = 7;
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2 + t * 0.5;
      const hx = cx + Math.round(Math.cos(ang) * r);
      const hy = cy + Math.round(Math.sin(ang) * (r * 0.72));
      const c = a % 4 === 0 ? '#ffffff' : a % 2 === 0 ? hi : trim;
      B.raw(hx, hy, c);
    }
  } else if (back === 'ribbon') {
    const sw = Math.round(Math.sin(t * 2.2));
    // Arching celestial silk ribbon
    for (let i = -5; i <= 14; i++) {
      const rx = x0 + i;
      const ry = y0 + 5 + Math.round(Math.sin((i + 5) / 3.2 + t * 1.4) * 2);
      if (i < 0 || i > 9) {
        B.raw(rx, ry, i % 2 === 0 ? hi : trim);
        B.raw(rx, ry + 1 + (sw > 0 ? 0 : 1), lo);
      } else if (ry < y0 + 2) {
        B.raw(rx, ry, hi);
      }
    }
  } else if (back === 'cape') {
    const sway = Math.floor(t * 1.8) % 2;
    const c1 = pxMix(cloth, '#181424', 0.25);
    const c2 = trim;
    B.rect(x0 - 1 - sway, y0 + 9, 2, 4, c1);
    B.rect(x0 + 9 + sway, y0 + 9, 2, 4, c1);
    B.raw(x0 - 1 - sway, y0 + 13, c2);
    B.raw(x0 + 10 + sway, y0 + 13, c2);
  } else if (back === 'swords') {
    const bob1 = Math.round(Math.sin(t * 3));
    const bob2 = Math.round(Math.cos(t * 3));
    for (const [sx, sy] of [[x0 - 4, y0 + 4 + bob1], [x0 + 12, y0 + 4 + bob2], [x0 + 5, y0 - 4 + bob1]]) {
      B.raw(sx, sy, '#ffffff');
      B.raw(sx, sy + 1, hi);
      B.raw(sx, sy + 2, trim);
      B.raw(sx, sy + 3, lo);
    }
  }
}

interface ScenePalette {
  g0: string;
  g1: string;
  seam: string;
  water?: [string, string, string];
  kind: 'rift' | 'changan' | 'cyber' | 'china' | 'oceania' | 'medieval' | 'modern' | 'arab' | 'japan' | 'pitch';
}

const SCENES: Record<string, ScenePalette> = {
  rift:     { g0: '#6bb85c', g1: '#5ea850', seam: '#4c8e42', water: ['#46a8dc', '#3894c8', '#8ae0ff'], kind: 'rift' },
  pitch:    { g0: '#58b848', g1: '#4aa63c', seam: '#52b042', kind: 'pitch' },
  changan:  { g0: '#d4c0a4', g1: '#c8b294', seam: '#a89274', water: ['#4a9ec8', '#3c8ab4', '#8cd4f0'], kind: 'changan' },
  cyber:    { g0: '#202642', g1: '#1a2038', seam: '#304478', water: ['#2288cc', '#1868aa', '#66f0ff'], kind: 'cyber' },
  china:    { g0: '#78b86a', g1: '#6aa85e', seam: '#58904e', water: ['#52aad0', '#4498be', '#9ce4f8'], kind: 'china' },
  oceania:  { g0: '#e8d094', g1: '#dfc484', seam: '#c4a668', water: ['#38b6dc', '#2ca2c8', '#98f0ff'], kind: 'oceania' },
  medieval: { g0: '#82b462', g1: '#74a456', seam: '#608c48', kind: 'medieval' },
  modern:   { g0: '#c8ccd8', g1: '#bcc0ce', seam: '#9aa0b4', kind: 'modern' },
  arab:     { g0: '#e6c888', g1: '#dab878', seam: '#bc985c', water: ['#48a4c8', '#3a90b4', '#8ed8f0'], kind: 'arab' },
  japan:    { g0: '#88bc6e', g1: '#7aac62', seam: '#649250', water: ['#4aa4cc', '#3c90b8', '#92dcf8'], kind: 'japan' },
};

export interface CompiledHokScene {
  base: Uint8ClampedArray;
  pre: Array<(B: BufferApi, t: number) => void>;
  anim: Array<(B: BufferApi, t: number) => void>;
}

const MAX_SCENE_CACHE = 96;
const sceneCache = new Map<string, CompiledHokScene>();

export function buildHokScene(card: HokSkinCard): CompiledHokScene {
  const cached = sceneCache.get(card.id);
  if (cached) {
    // Refresh LRU recency
    sceneCache.delete(card.id);
    sceneCache.set(card.id, cached);
    return cached;
  }

  const av = card.avatar;
  const r = hashSeed(card.id);
  const skyIdx = Math.max(0, Math.min(PX_SKIES.length - 1, av.sky ?? 0));
  const [stops, time] = PX_SKIES[skyIdx];
  const tint =
    time === 'night'
      ? (c: string) => pxMix(c, '#1c2868', 0.3)
      : time === 'dusk'
        ? (c: string) => pxMix(c, '#e47458', 0.12)
        : time === 'dawn'
          ? (c: string) => pxMix(c, '#ffc6c0', 0.08)
          : null;

  const S = SCENES[av.scene] || SCENES.rift;
  const d = new Uint8ClampedArray(PX_W * PX_H * 4);
  const T = pxBuffer(d, tint);
  const pre: Array<(B: BufferApi, t: number) => void> = [];
  const anim: Array<(B: BufferApi, t: number) => void> = [];

  // 1. Sky
  for (let y = 0; y < 16; y++) {
    const frac = (y / 15) * (stops.length - 1);
    const i = Math.min(Math.floor(frac), stops.length - 2);
    const f = frac - i;
    for (let x = 0; x < PX_W; x++) {
      const q = f * 3;
      const lv = Math.min(1, (Math.floor(q) + (q - Math.floor(q) > PX_BAYER[(y % 4) * 4 + (x % 4)] / 16 ? 1 : 0)) / 3);
      T.raw(x, y, pxMix(stops[i], stops[i + 1], lv));
    }
  }
  const sunX = r() < 0.5 ? 8 : 75;
  if (time === 'night') {
    T.oval(sunX, 4, 2, 2, '#fff4b8');
    T.raw(sunX + 1, 3, '#12163c');
  } else {
    T.oval(sunX, time === 'day' ? 4 : 7, 2, 2, '#fff4c4');
  }
  const skyCopy = d.slice(0, 16 * PX_W * 4);

  // 2. Isometric ground + water
  const water: number[] = [];
  const isWater = (cx: number, cy: number) => {
    if (!S.water) return false;
    if (S.kind === 'rift') return cx + cy === 16 || cx + cy === 17;
    if (S.kind === 'oceania') return cx + cy <= 9;
    if (S.kind === 'china' || S.kind === 'japan') return (cx - 13) ** 2 + (cy - 7) ** 2 < 6;
    return false;
  };

  for (let y = 0; y < PX_H; y++) {
    for (let x = 0; x < PX_W; x++) {
      const u = (x + 0.5 - ISO_OX) / 4;
      const v = (y + 0.5 - ISO_OY) / 2;
      const gx = (u + v) / 2;
      const gy = (v - u) / 2;
      if (gx < 0 || gy < 0) continue;
      const cx = Math.floor(gx), cy = Math.floor(gy);
      const fx = gx - cx, fy = gy - cy;
      if (isWater(cx, cy) && S.water) {
        water.push(y * PX_W + x);
        T.set(x, y, (cx + cy) % 2 ? S.water[1] : S.water[0]);
      } else {
        let c = (cx + cy) % 2 ? S.g1 : S.g0;
        if (S.kind === 'pitch') {
          // Mowed stadium stripes + crisp white soccer field chalk lines
          c = Math.floor(gx / 2) % 2 ? S.g0 : S.g1;
          if (Math.abs(gx - 9.5) < 0.14 || Math.abs(gy - 9.5) < 0.14) c = '#f2f8f0';
          const dist = Math.hypot(gx - 9.5, gy - 9.5);
          if (Math.abs(dist - 2.6) < 0.18) c = '#f2f8f0';
        } else if (S.kind === 'cyber' && (fx < 0.14 || fy < 0.14)) {
          c = pxMix(S.seam, av.trim, 0.25);
        } else if (fx < 0.12 || fy < 0.12) {
          c = S.seam;
        } else if (S.kind === 'rift' && Math.abs(cx - cy) <= 1) {
          // Mid-lane stone path in Honor of Kings Rift!
          c = (cx + cy) % 2 ? '#c4b898' : '#b8aa8a';
        } else if (S.kind === 'changan' && Math.abs(cx - cy) <= 1) {
          c = (cx + cy) % 2 ? '#e2d0b4' : '#d6c2a4';
        }
        T.set(x, y, c);
      }
    }
  }
  // Back edge rim
  for (let x = 0; x < PX_W; x++) {
    const y = Math.floor(Math.abs(x + 0.5 - ISO_OX) / 2 + ISO_OY);
    if (y >= 0 && y < PX_H) T.set(x, y, pxMix(S.g0, '#ffffff', 0.22));
  }

  // 3. Scene landmarks (back-to-front)
  if (S.kind === 'pitch') {
    // Stadium goalposts + corner flags + bright floodlights
    const gx0 = isoX(3.5, 4.5), gy0 = isoY(3.5, 4.5);
    T.rect(gx0 - 5, gy0 - 7, 1, 7, '#f8faf8');
    T.rect(gx0 + 5, gy0 - 7, 1, 7, '#f8faf8');
    T.rect(gx0 - 5, gy0 - 7, 11, 1, '#f8faf8');
    for (let nx = -4; nx <= 4; nx += 2) {
      for (let ny = -6; ny <= -1; ny += 2) T.blend(gx0 + nx, gy0 + ny, '#ffffff', 0.45);
    }
    // Stadium corner floodlight poles
    for (const [fx2, fy2] of [[1.5, 8], [8, 1.5]]) {
      const px = isoX(fx2, fy2), py = isoY(fx2, fy2);
      T.rect(px, py - 9, 1, 9, '#c4ccd8');
      T.rect(px - 1, py - 10, 3, 2, '#fff8c8');
    }
  } else if (S.kind === 'rift') {
    // Blue Crystal Turret (left) & Red Turret (right)
    T.box(2, 7.5, 1.5, 1.5, 6, ['#98b8d8', '#6882a8', '#485c7e']);
    T.oval(isoX(2.75, 8.25), isoY(2.75, 8.25, 8), 2, 3, '#58e4ff', '#2898e8');
    T.box(7.5, 2, 1.5, 1.5, 6, ['#d89898', '#a85e68', '#7e404a']);
    T.oval(isoX(8.25, 2.75), isoY(8.25, 2.75, 8), 2, 3, '#ff6878', '#c82c40');
    // Jungle bushes
    for (const [bx, by] of [[3.5, 4.5], [5.5, 2.5], [11.5, 8.5]]) {
      T.oval(isoX(bx, by), isoY(bx, by, 2), 3, 2, '#3d8a42', '#2c6c34');
    }
  } else if (S.kind === 'changan') {
    // Tang Dynasty Pavilion & Red Lanterns
    T.box(1.5, 7, 2.4, 2, 6, ['#e8d8c0', '#b83434', '#8e2428']);
    T.roof(1.2, 6.7, 3, 2.6, 5, ['#d89c38', '#a87224'], 6);
    T.box(7.2, 1.5, 2.4, 2, 6, ['#e8d8c0', '#b83434', '#8e2428']);
    T.roof(6.9, 1.2, 3, 2.6, 5, ['#d89c38', '#a87224'], 6);
    // Warm lanterns
    for (const [lx, ly] of [[4.2, 6.5], [6.5, 4.2]]) {
      const px = isoX(lx, ly), py = isoY(lx, ly, 4);
      T.raw(px, py - 1, '#ff6848');
      T.raw(px, py, '#ffe278');
    }
  } else if (S.kind === 'cyber') {
    // Neon skyscrapers
    const glow = pxMix(av.trim, '#68f0ff', 0.45);
    T.box(1.5, 7, 2, 2, 12, ['#3a4878', '#263058', '#1a2240']);
    T.box(7.5, 1.5, 2, 2, 14, ['#3a4878', '#263058', '#1a2240']);
    T.box(4.2, 3.8, 1.6, 1.6, 10, ['#48588e', '#2c3866', '#1e284c']);
    // Glowing neon strips on towers
    for (const [tx, ty] of [[2.5, 8], [8.5, 2.5], [5, 4.6]]) {
      const px = isoX(tx, ty), py = isoY(tx, ty, 6);
      for (let k = 0; k < 5; k += 2) T.raw(px, py - k, glow);
    }
  } else if (S.kind === 'china') {
    T.box(1.8, 7, 2.2, 2, 5, ['#f0ece0', '#d8d0c0', '#b8b0a0']);
    T.roof(1.5, 6.7, 2.8, 2.6, 4, ['#3a5a68', '#28404c'], 5);
    for (const [tx, ty] of [[7.5, 2.5], [4.5, 4], [11.5, 9]]) {
      const px = isoX(tx, ty), py = isoY(tx, ty);
      T.rect(px, py - 3, 1, 3, '#6e4c36');
      T.oval(px, py - 5, 3, 2, '#4a8e58', '#346e42');
    }
  } else if (S.kind === 'oceania') {
    for (const [tx, ty] of [[2.5, 8], [8.5, 3.5]]) {
      const px = isoX(tx, ty), py = isoY(tx, ty);
      T.rect(px, py - 5, 1, 5, '#8c6440');
      T.oval(px, py - 6, 4, 1, '#4ca852', '#38863e');
    }
  } else if (S.kind === 'japan') {
    // Vermilion Torii & Sakura trees
    T.box(2, 7.5, 0.5, 0.5, 7, ['#e03c38', '#c82c2c', '#981c1c']);
    T.box(2, 9.2, 0.5, 0.5, 7, ['#e03c38', '#c82c2c', '#981c1c']);
    T.box(1.8, 7.2, 0.8, 2.8, 1, ['#e03c38', '#c82c2c', '#981c1c'], 7);
    for (const [tx, ty] of [[8, 2.5], [4.5, 4.2]]) {
      const px = isoX(tx, ty), py = isoY(tx, ty);
      T.rect(px, py - 3, 1, 3, '#6a4638');
      T.oval(px, py - 5, 3, 2, '#ffb8d0', '#e888a8');
    }
  } else if (S.kind === 'medieval') {
    T.box(1.8, 7, 2.2, 2.2, 8, ['#d8d0c4', '#b4ac9e', '#8e867a']);
    T.roof(1.6, 6.8, 2.6, 2.6, 5, ['#586484', '#3e4864'], 8);
    T.box(7.8, 2, 1.8, 1.8, 9, ['#d8d0c4', '#b4ac9e', '#8e867a']);
    T.roof(7.6, 1.8, 2.2, 2.2, 4, ['#a84448', '#7e2e34'], 9);
  } else if (S.kind === 'arab') {
    T.box(1.8, 7, 2.4, 2.4, 6, ['#eed8aa', '#d4b884', '#b49868']);
    T.oval(isoX(3, 8.2), isoY(3, 8.2, 8), 3, 2, '#f0cc68', '#c89c38');
    T.box(7.5, 2, 2.2, 2.2, 6, ['#eed8aa', '#d4b884', '#b49868']);
  } else {
    // modern
    T.box(1.6, 7, 2, 2, 10, ['#c8d4e8', '#98a8c8', '#7888a8']);
    T.box(7.5, 1.6, 2, 2, 12, ['#d8cce8', '#a898c8', '#8474a4']);
  }

  // Sky animation (twinkling stars or drifting clouds)
  const skyMask = new Uint8Array(16 * PX_W);
  for (let i = 0; i < 16 * PX_W; i++) {
    skyMask[i] = d[i * 4] === skyCopy[i * 4] && d[i * 4 + 1] === skyCopy[i * 4 + 1] && d[i * 4 + 2] === skyCopy[i * 4 + 2] ? 1 : 0;
  }
  const skyPx = (B: BufferApi, x: number, y: number, c: string) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < PX_W && y >= 0 && y < 16 && skyMask[y * PX_W + x]) B.raw(x, y, c);
  };
  if (time === 'night') {
    const stars = Array.from({ length: 22 }, () => [Math.floor(r() * PX_W), Math.floor(r() * 14), r() * 6]);
    pre.push((B, t) => {
      for (const [sx, sy, ph] of stars) {
        const k = Math.sin(t * 2 + ph);
        if (k > -0.4) skyPx(B, sx, sy, k > 0.5 ? '#ffffff' : '#9caae0');
      }
    });
  } else {
    const clouds = [[r() * 84, 2 + Math.floor(r() * 3), 1.0], [r() * 84, 6 + Math.floor(r() * 3), 0.6]];
    const cc = time === 'day' ? '#ffffff' : '#ffe6dc';
    pre.push((B, t) => {
      for (const [x0, cy, sp] of clouds) {
        const x = Math.floor((x0 + t * sp) % (PX_W + 22)) - 11;
        for (let i = 0; i < 9; i++) { skyPx(B, x + i, cy, cc); skyPx(B, x + i, cy + 1, cc); }
        for (let i = 2; i < 6; i++) skyPx(B, x + i, cy - 1, cc);
      }
    });
  }
  if (water.length && S.water) {
    const hi = S.water[2];
    pre.push((B, t) => {
      const f = Math.floor(t * 2.4);
      for (const n of water) {
        const x = n % PX_W, y = (n / PX_W) | 0;
        if ((x * 3 + y * 11 + f * 5) % 29 < 2) B.raw(x, y, hi);
      }
    });
  }

  // 4. Assemble Chibi Hero Sprite
  const headRows = PX_HEADS[av.head] || PX_HEADS.short;
  const bodyRows = PX_BODIES[av.body] || PX_BODIES.armor;
  const full = [...headRows, ...bodyRows].map((row) => row + [...row].reverse().join(''));
  const pal: Record<string, string> = {
    k: '#2c1e2e',
    h: av.hair,
    H: pxMix(av.hair, '#ffffff', 0.28),
    s: av.skin,
    S: pxMix(av.skin, '#b8604a', 0.24),
    e: '#261a2a',
    p: pxMix(av.skin, '#ff7888', 0.45),
    a: av.cloth,
    A: pxMix(av.cloth, '#ffffff', 0.3),
    c: av.cloth,
    C: pxMix(av.cloth, '#261a2e', 0.2),
    d: av.trim,
    D: pxMix(av.trim, '#ffffff', 0.45),
    t: av.legs,
    o: '#3c2c2c',
    w: '#ffffff',
    r: '#dc2c38',
    m: pxMix(av.trim, '#e8f0f8', 0.6),
    n: '#7e5a3a',
  };

  const fx = Math.floor(PX_W / 2) - 5; // centered 10px sprite
  const fy = 20;
  const phase = (card.heroId * 13 + card.skinIndex * 7) % 100 / 17;
  T.shadow(Math.floor(PX_W / 2), fy + 14, 5);

  // 5. Dynamic Character + Tier Seals + Back Accessories + Particles
  const motes = Array.from({ length: card.tier >= 4 ? 14 : card.tier === 3 ? 10 : 7 }, () => ({
    x: r() * PX_W,
    y: 6 + r() * 34,
    ph: r() * Math.PI * 2,
    sp: 0.7 + r() * 0.8,
  }));

  anim.push((B, t0) => {
    const t = t0 + phase;
    const bob = Math.floor(t * 2.1) % 2;
    const y0 = fy + bob;

    // Ground magic seal for SSR (3) & UR (4)
    if (card.tier >= 3) {
      const cx = Math.floor(PX_W / 2);
      const cy = fy + 14;
      const pulse = 0.55 + 0.35 * Math.sin(t * 3.2);
      const sealC = card.tier === 4
        ? (Math.floor(t * 3) % 2 ? av.trim : '#a8e8ff')
        : av.trim;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2 + t * 0.8;
        const rx = card.tier === 4 ? 9 : 7;
        const ry = card.tier === 4 ? 3.2 : 2.5;
        B.blend(cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry, a % 4 === 0 ? '#ffffff' : sealC, pulse);
      }
      if (card.tier === 4) {
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2 - t * 1.4;
          B.raw(cx + Math.cos(ang) * 11, cy + Math.sin(ang) * 4, a % 2 === 0 ? '#ffe888' : '#ff98dc');
        }
      }
    }

    // Back accessory
    drawBackAccessory(B, av.back, fx, y0, t, av.trim, av.cloth, card.tier);

    // Chibi body & head
    B.stamp(full, fx, y0, pal);

    // Headgear / ears
    if (av.hat && HOK_HATS[av.hat]) {
      const [hRows, ox, oy] = HOK_HATS[av.hat];
      B.stamp(hRows, fx + ox, y0 + oy, pal, av.hat === 'visor' || av.hat === 'haloCrown');
    }

    // Weapon / prop
    if (av.item && HOK_ITEMS[av.item]) {
      const [iRows, ox, oy] = HOK_ITEMS[av.item];
      B.stamp(iRows, fx + ox, y0 + oy, pal, card.tier >= 3 || av.item === 'orb');
    }

    // Tier & Theme Particles
    if (av.aura === 'prism' || card.tier === 4) {
      const prismCols = ['#ffe878', '#88f4ff', '#ff9ae0', '#ffffff', av.trim];
      motes.forEach((m, i) => {
        const px = (m.x + Math.sin(t * m.sp + m.ph) * 4 + PX_W) % PX_W;
        const py = (m.y - t * m.sp * 2.5 + 1000) % 38 + 3;
        if (Math.sin(t * 4 + m.ph) > -0.2) {
          const col = prismCols[i % prismCols.length];
          B.raw(px, py, col);
          if (i % 4 === 0 && Math.sin(t * 5 + m.ph) > 0.4) {
            B.raw(px + 1, py, '#ffffff');
            B.raw(px - 1, py, '#ffffff');
          }
        }
      });
    } else if (av.aura === 'snow') {
      motes.forEach((m) => {
        const px = (m.x + Math.sin(t * 1.4 + m.ph) * 3 + PX_W) % PX_W;
        const py = (m.y + t * m.sp * 3.5) % PX_H;
        B.raw(px, py, '#ffffff');
      });
    } else if (av.aura === 'petal') {
      const c = pxMix(av.trim, '#ffb8d4', 0.5);
      motes.forEach((m) => {
        const px = (m.x + t * m.sp * 2.4 + Math.sin(t * 2 + m.ph) * 2) % PX_W;
        const py = (m.y + t * m.sp * 3.2) % PX_H;
        B.raw(px, py, c);
      });
    } else if (av.aura === 'cyber') {
      const c = pxMix(av.trim, '#58f0ff', 0.4);
      motes.forEach((m) => {
        const py = (m.y - t * m.sp * 4 + 1000) % 40 + 2;
        B.raw(m.x, py, c);
        B.raw(m.x, py + 1, '#ffffff');
      });
    } else if (av.aura === 'flame') {
      motes.forEach((m, i) => {
        const py = (m.y - t * m.sp * 4.5 + 1000) % 36 + 5;
        B.raw(m.x + Math.sin(t * 3 + m.ph) * 1.5, py, i % 2 ? '#ffb838' : '#ff5838');
      });
    } else if (av.aura === 'circle' || av.aura === 'spark' || card.tier >= 2) {
      const c = pxMix(av.trim, '#fff2b0', 0.5);
      motes.forEach((m) => {
        if (Math.sin(t * 3 + m.ph) > 0.25) {
          B.raw(m.x, m.y + Math.sin(t + m.ph) * 2, c);
        }
      });
    }
  });

  const compiled: CompiledHokScene = { base: d, pre, anim };
  if (sceneCache.size >= MAX_SCENE_CACHE) {
    const oldest = sceneCache.keys().next().value;
    if (oldest !== undefined) sceneCache.delete(oldest);
  }
  sceneCache.set(card.id, compiled);
  return compiled;
}

// Reusable scratch buffer + ImageData avoids ~14.7 KB/frame heap churn during 60fps card animations
let scratchImageData: ImageData | null = null;
let scratchBufferApi: BufferApi | null = null;

function getScratch(): { img: ImageData; api: BufferApi } {
  if (!scratchImageData || !scratchBufferApi) {
    scratchImageData = new ImageData(PX_W, PX_H);
    scratchBufferApi = pxBuffer(scratchImageData.data, null);
  }
  return { img: scratchImageData, api: scratchBufferApi };
}

export function paintHokScene(canvas: HTMLCanvasElement, scene: CompiledHokScene, tSec: number): void {
  if (canvas.width !== PX_W || canvas.height !== PX_H) {
    canvas.width = PX_W;
    canvas.height = PX_H;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { img, api } = getScratch();
  img.data.set(scene.base);
  for (const fn of scene.pre) fn(api, tSec);
  for (const fn of scene.anim) fn(api, tSec);
  ctx.putImageData(img, 0, 0);
}
