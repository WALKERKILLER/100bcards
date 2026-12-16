import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildChristmasGreeting, resolveSeasonalTheme } from '../core/seasonal-theme';
import { useAppStore } from '../stores/useAppStore';

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  wobblePhase: number;
  wobbleSpeed: number;
  kind: 'crystal' | 'mote' | 'star';
  color: string;
  alpha: number;
  life?: number;
  maxLife?: number;
}

interface XmasEngineState {
  claimedYear: number;
  claimedThisYear: boolean;
  ownedCount: number;
  totalCount: number;
  packStock: number;
  bellUnlocked: boolean;
  letterUnlocked: boolean;
  setUnlocked: boolean;
}

const DEFAULT_XMAS_STATE: XmasEngineState = {
  claimedYear: 0,
  claimedThisYear: false,
  ownedCount: 0,
  totalCount: 5,
  packStock: 0,
  bellUnlocked: false,
  letterUnlocked: false,
  setUnlocked: false,
};

function readInitialXmasState(): XmasEngineState {
  if (typeof window === 'undefined') return DEFAULT_XMAS_STATE;
  const cached = (window as unknown as { __xmasState?: Partial<XmasEngineState> }).__xmasState;
  return cached ? { ...DEFAULT_XMAS_STATE, ...cached } : DEFAULT_XMAS_STATE;
}

const SNOW_PREF_KEY = '100bcards-xmas-snow';

function readSnowPref(): boolean {
  try {
    return sessionStorage.getItem(SNOW_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

interface SynthNote {
  freq: number;
  t: number;
  dur: number;
  gain: number;
}

function playCelestaNotes(notes: SynthNote[], closeAfterMs: number): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      overtone.frequency.setValueAtTime(n.freq * 2, now + n.t);
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.exponentialRampToValueAtTime(n.gain, now + n.t + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      const overGain = ctx.createGain();
      overGain.gain.setValueAtTime(0.22, now + n.t);
      osc.connect(g);
      overtone.connect(overGain);
      overGain.connect(g);
      g.connect(ctx.destination);
      osc.start(now + n.t);
      overtone.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
      overtone.stop(now + n.t + n.dur + 0.05);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, closeAfterMs);
  } catch {
    // Web Audio may be unavailable in restricted headless environments.
  }
}

/** Synthesize ascending celesta chimes on rings 1-4 and full Jingle Bells on the 5th ring. */
function playChristmasChime(ringStep: number): void {
  if (ringStep > 0 && ringStep % 5 === 0) {
    // Crisp music-box Jingle Bells refrain: E5 E5 E5 | E5 E5 E5 | E5 G5 C5 D5 E5 + warm C6 sparkle
    const jingle: SynthNote[] = [
      { freq: 659.25, t: 0.0, dur: 0.19, gain: 0.09 },
      { freq: 659.25, t: 0.17, dur: 0.19, gain: 0.09 },
      { freq: 659.25, t: 0.34, dur: 0.36, gain: 0.105 },
      { freq: 659.25, t: 0.68, dur: 0.19, gain: 0.09 },
      { freq: 659.25, t: 0.85, dur: 0.19, gain: 0.09 },
      { freq: 659.25, t: 1.02, dur: 0.36, gain: 0.105 },
      { freq: 659.25, t: 1.36, dur: 0.2, gain: 0.095 },
      { freq: 783.99, t: 1.54, dur: 0.2, gain: 0.1 },
      { freq: 523.25, t: 1.72, dur: 0.25, gain: 0.095 },
      { freq: 587.33, t: 1.94, dur: 0.18, gain: 0.09 },
      { freq: 659.25, t: 2.1, dur: 0.72, gain: 0.11 },
      { freq: 1046.5, t: 2.12, dur: 0.78, gain: 0.06 },
    ];
    playCelestaNotes(jingle, 3200);
    return;
  }

  // Gentle pitch climb across rings 1 -> 4 to telegraph the hidden melody
  const semitoneShift = Math.pow(2, ((Math.max(1, ringStep) - 1) % 4) / 12);
  const notes: SynthNote[] = [
    { freq: 659.25 * semitoneShift, t: 0.0, dur: 0.36, gain: 0.085 },
    { freq: 783.99 * semitoneShift, t: 0.12, dur: 0.42, gain: 0.09 },
    { freq: 1046.5 * semitoneShift, t: 0.25, dur: 0.56, gain: 0.095 },
    { freq: 1318.51 * semitoneShift, t: 0.39, dur: 0.75, gain: 0.07 },
  ];
  playCelestaNotes(notes, 1500);
}

/** Lush festive harp-and-celesta chord sweep when breaking the crimson wax seal. */
function playWaxUnsealFanfare(): void {
  const notes: SynthNote[] = [
    { freq: 523.25, t: 0.0, dur: 0.48, gain: 0.08 },
    { freq: 659.25, t: 0.08, dur: 0.52, gain: 0.085 },
    { freq: 783.99, t: 0.16, dur: 0.58, gain: 0.095 },
    { freq: 987.77, t: 0.24, dur: 0.64, gain: 0.09 },
    { freq: 1046.5, t: 0.34, dur: 0.85, gain: 0.105 },
    { freq: 1318.51, t: 0.44, dur: 0.95, gain: 0.085 },
    { freq: 1567.98, t: 0.54, dur: 1.05, gain: 0.065 },
  ];
  playCelestaNotes(notes, 2000);
}

function drawCrystal(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x2 = Math.cos(a) * r;
    const y2 = Math.sin(a) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(x2, y2);
    // Tiny crystalline side barbs
    const bx = Math.cos(a) * r * 0.58;
    const by = Math.sin(a) * r * 0.58;
    const br = r * 0.3;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.72) * br, by + Math.sin(a + 0.72) * br);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.72) * br, by + Math.sin(a - 0.72) * br);
  }
  ctx.stroke();
}

function drawSparkStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.closePath();
  ctx.fill();
}

function makeAmbientFlake(w: number, h: number, randomY: boolean): SnowFlake {
  const roll = Math.random();
  const isCrystal = roll < 0.34;
  const isGold = roll > 0.84;
  return {
    x: Math.random() * w,
    y: randomY ? Math.random() * h : -10 - Math.random() * 24,
    r: isCrystal ? 3.2 + Math.random() * 2.8 : 1.5 + Math.random() * 1.9,
    vx: (Math.random() - 0.5) * 12,
    vy: isCrystal ? 16 + Math.random() * 14 : 12 + Math.random() * 14,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.7,
    wobblePhase: Math.random() * Math.PI * 2,
    wobbleSpeed: 0.7 + Math.random() * 0.9,
    kind: isGold ? 'star' : isCrystal ? 'crystal' : 'mote',
    color: isGold ? '#d49d35' : isCrystal ? '#7da6cf' : '#96b7d8',
    alpha: isGold ? 0.52 : isCrystal ? 0.48 : 0.44,
  };
}

export function useChristmasTheme() {
  const [state, setState] = useState(() =>
    resolveSeasonalTheme(new Date(), typeof window !== 'undefined' ? window.location.search : ''),
  );

  useEffect(() => {
    document.documentElement.classList.toggle('xmas-theme', state.active);
    return () => {
      document.documentElement.classList.remove('xmas-theme');
    };
  }, [state.active]);

  // Re-check date every minute so Dec 24 23:59 transitions seamlessly into Dec 25 00:00
  useEffect(() => {
    if (state.source === 'query') return;
    const timer = window.setInterval(() => {
      const next = resolveSeasonalTheme(new Date(), window.location.search);
      setState((prev) => (prev.active === next.active && prev.year === next.year ? prev : next));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [state.source]);

  return state;
}

export function ChristmasEasterEgg() {
  const theme = useChristmasTheme();
  const totalDraws = useAppStore((s) => s.totalDraws);
  const [snowOn, setSnowOn] = useState(readSnowPref);
  const [bellRinging, setBellRinging] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [chimeCount, setChimeCount] = useState(0);
  const [jingleLit, setJingleLit] = useState(false);
  const [unsealing, setUnsealing] = useState(false);
  const [xmasState, setXmasState] = useState<XmasEngineState>(readInitialXmasState);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const burstFnRef = useRef<((originX?: number, originY?: number, count?: number) => void) | null>(null);
  const ringTimerRef = useRef<number>(0);
  const unsealTimerRef = useRef<number>(0);
  const chimeCountRef = useRef<number>(0);

  const [lang, setLang] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.lang || 'zh' : 'zh',
  );

  useEffect(() => {
    const syncLang = () => setLang(document.documentElement.lang || 'zh');
    syncLang();
    document.addEventListener('langchange', syncLang);
    // Sync once more right after engine boot applies initial locale
    const t = window.setTimeout(syncLang, 120);
    return () => {
      document.removeEventListener('langchange', syncLang);
      window.clearTimeout(t);
    };
  }, []);

  // Subscribe to live Christmas pack & hidden trophy status emitted by the game engine
  useEffect(() => {
    if (!theme.active) return;
    const onState = (e: Event) => {
      const detail = (e as CustomEvent<Partial<XmasEngineState>>).detail;
      if (detail) setXmasState((prev) => ({ ...prev, ...detail }));
    };
    window.addEventListener('xmas:state', onState);
    window.dispatchEvent(new Event('xmas:query'));
    const t = window.setTimeout(() => window.dispatchEvent(new Event('xmas:query')), 180);
    return () => {
      window.removeEventListener('xmas:state', onState);
      window.clearTimeout(t);
      window.clearTimeout(unsealTimerRef.current);
      window.clearTimeout(ringTimerRef.current);
    };
  }, [theme.active]);

  const isEn = lang.toLowerCase().startsWith('en');
  const greeting = useMemo(
    () => buildChristmasGreeting(theme.year, totalDraws, isEn),
    [theme.year, totalDraws, isEn],
  );

  // Sync native <dialog> modal open/close
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (cardOpen && !dlg.open) {
      dlg.showModal();
    } else if (!cardOpen && dlg.open) {
      dlg.close();
    }
  }, [cardOpen]);

  // Lightweight 30fps frost-crystal & champagne-gold snowfall canvas
  useEffect(() => {
    if (!theme.active || !snowOn) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const baseCount = coarse ? 22 : 38;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const flakes: SnowFlake[] = Array.from({ length: baseCount }, () =>
      makeAmbientFlake(width, height, true),
    );
    const bursts: SnowFlake[] = [];

    burstFnRef.current = (ox = width / 2, oy = Math.min(180, height * 0.24), count = 20) => {
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
        const speed = 38 + Math.random() * 88;
        const isStar = i % 3 === 0 || count > 24;
        bursts.push({
          x: ox + (Math.random() - 0.5) * 38,
          y: oy + (Math.random() - 0.5) * 16,
          r: isStar ? 4.2 + Math.random() * 3.0 : 3.4 + Math.random() * 2.5,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.55 - 14,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 3.2,
          wobblePhase: Math.random() * Math.PI * 2,
          wobbleSpeed: 2.2,
          kind: isStar && i % 2 === 0 ? 'star' : 'crystal',
          color: isStar && i % 2 === 0 ? '#d9a032' : i % 3 === 1 ? '#6e9ac7' : '#b83737',
          alpha: 0.9,
          life: 0,
          maxLife: 1.9 + Math.random() * 1.1,
        });
      }
    };

    let raf = 0;
    let lastDraw = 0;
    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      if (document.hidden) return;
      if (now - lastDraw < 32) return; // 30fps cap for cool battery & mobile smoothness
      const dt = Math.min(0.08, lastDraw ? (now - lastDraw) / 1000 : 0.033);
      lastDraw = now;

      ctx.clearRect(0, 0, width, height);

      const renderFlake = (f: SnowFlake, alpha: number) => {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.globalAlpha = alpha;
        if (f.kind === 'crystal') {
          ctx.strokeStyle = f.color;
          ctx.lineWidth = 1.05;
          ctx.lineCap = 'round';
          drawCrystal(ctx, f.r);
        } else if (f.kind === 'star') {
          ctx.fillStyle = f.color;
          drawSparkStar(ctx, f.r);
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = f.color;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(0, 0, f.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      };

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.wobblePhase += dt * f.wobbleSpeed;
        f.x += (f.vx + Math.sin(f.wobblePhase) * 14) * dt;
        f.y += f.vy * dt;
        f.rot += f.vrot * dt;
        if (f.y > height + 16 || f.x < -20 || f.x > width + 20) {
          flakes[i] = makeAmbientFlake(width, height, false);
          continue;
        }
        renderFlake(f, f.alpha);
      }

      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.life = (b.life ?? 0) + dt;
        const maxLife = b.maxLife ?? 2;
        if (b.life >= maxLife) {
          bursts.splice(i, 1);
          continue;
        }
        b.vx *= Math.exp(-1.1 * dt);
        b.vy += 68 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vrot * dt;
        const fade = 1 - b.life / maxLife;
        renderFlake(b, b.alpha * fade);
      }
    };

    raf = requestAnimationFrame(step);
    window.addEventListener('resize', resize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      burstFnRef.current = null;
    };
  }, [theme.active, snowOn]);

  const triggerBellFx = useCallback((originX?: number, originY?: number) => {
    const next = chimeCountRef.current + 1;
    chimeCountRef.current = next;
    setChimeCount(next);
    const isJingle = next % 5 === 0;
    playChristmasChime(next);
    burstFnRef.current?.(originX, originY, isJingle ? 38 : 20);
    setBellRinging(true);
    if (isJingle) {
      setJingleLit(true);
      window.dispatchEvent(new Event('xmas:bell-complete'));
    }
    window.clearTimeout(ringTimerRef.current);
    ringTimerRef.current = window.setTimeout(() => setBellRinging(false), isJingle ? 1200 : 750);
  }, []);

  const handleOpenPostcard = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      window.dispatchEvent(new Event('xmas:query'));
      triggerBellFx(rect.left + rect.width / 2, rect.bottom + 8);
      setCardOpen(true);
    },
    [triggerBellFx],
  );

  const handleClaimPacks = useCallback(() => {
    if (unsealing || xmasState.claimedThisYear) return;
    setUnsealing(true);
    playWaxUnsealFanfare();
    burstFnRef.current?.(window.innerWidth / 2, window.innerHeight * 0.44, 42);
    window.clearTimeout(unsealTimerRef.current);
    unsealTimerRef.current = window.setTimeout(() => {
      window.dispatchEvent(new Event('xmas:claim-packs'));
      setUnsealing(false);
    }, 340);
  }, [unsealing, xmasState.claimedThisYear]);

  const handleGoOpen = useCallback(() => {
    setCardOpen(false);
    window.dispatchEvent(new Event('xmas:go-open'));
  }, []);

  const handleToggleSnow = useCallback(() => {
    setSnowOn((prev) => {
      const next = !prev;
      try {
        sessionStorage.setItem(SNOW_PREF_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors in private browsing.
      }
      return next;
    });
  }, []);

  const unlockedEggs = [
    xmasState.bellUnlocked ? (isEn ? '🔔 Jingle Bell' : '🔔 圣诞铃声') : null,
    xmasState.setUnlocked ? (isEn ? '🎄 Winter Guests' : '🎄 冬夜来客') : null,
    xmasState.letterUnlocked ? (isEn ? '✉️ Snow Letter' : '✉️ 雪夜来信') : null,
  ].filter(Boolean) as string[];

  if (!theme.active) return null;

  return (
    <>
      {/* Gentle frost-crystal & champagne-gold archival snowfall */}
      {snowOn && <canvas ref={canvasRef} className="xmas-snow-canvas" aria-hidden="true" />}

      {/* Top corner-framed botanical pine bough & warm fairy-light garland (zero topbar overlap) */}
      <div className="xmas-garland" aria-hidden="true">
        <svg className="xmas-garland-svg" viewBox="0 0 1200 108" preserveAspectRatio="xMidYMin slice">
          <defs>
            <linearGradient id="xmGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff4cf" />
              <stop offset="48%" stopColor="#e2b354" />
              <stop offset="100%" stopColor="#9c6a1f" />
            </linearGradient>
            <radialGradient id="xmBulbGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff8d6" stopOpacity="1" />
              <stop offset="45%" stopColor="#f6c453" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#f6c453" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle brass filament drape spanning the very top edge */}
          <path
            d="M-10,16 Q160,52 330,14 Q600,3 870,14 Q1040,52 1210,16"
            fill="none"
            stroke="url(#xmGold)"
            strokeWidth="1.4"
            opacity="0.72"
          />

          {/* Left botanical spruce bough */}
          <g className="xmas-bough-left">
            <path d="M-8,0 C44,10 106,36 196,42 C136,46 66,34 -8,22 Z" fill="#1a3d2f" />
            <path d="M-4,8 C58,24 134,34 226,28 C166,46 84,54 -4,38 Z" fill="#275542" opacity="0.92" />
            <path d="M18,2 C76,12 152,22 254,14 C194,28 118,32 18,16 Z" fill="#326b53" opacity="0.86" />
            {/* Fine pine needle accents */}
            <path d="M24,26 l-10,14 M48,30 l-8,16 M74,34 l-6,15 M104,36 l-4,14 M134,36 l2,13 M166,34 l6,12 M198,28 l8,10" stroke="#1b4333" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M36,24 l-6,12 M62,28 l-4,13 M92,31 l-2,13 M122,32 l3,12 M154,30 l5,11" stroke="#3d7a5e" strokeWidth="1.4" strokeLinecap="round" />
            {/* Holly berry clusters */}
            <g fill="#b53335">
              <circle cx="58" cy="24" r="4.2" />
              <circle cx="66" cy="28" r="3.8" />
              <circle cx="61" cy="33" r="3.6" />
              <circle cx="144" cy="29" r="3.6" />
              <circle cx="151" cy="33" r="3.2" />
            </g>
            <g fill="#ffd6d6" opacity="0.75">
              <circle cx="56.8" cy="22.8" r="1.1" />
              <circle cx="64.8" cy="26.8" r="1" />
              <circle cx="143" cy="28" r="0.9" />
            </g>
            {/* Hanging brass archive star charm */}
            <g className="xmas-charm left">
              <line x1="112" y1="36" x2="112" y2="66" stroke="url(#xmGold)" strokeWidth="1.2" />
              <path d="M112,62 L114.6,69.4 L122,72 L114.6,74.6 L112,82 L109.4,74.6 L102,72 L109.4,69.4 Z" fill="url(#xmGold)" />
            </g>
          </g>

          {/* Right botanical spruce bough (mirrored craftsmanship) */}
          <g className="xmas-bough-right" transform="translate(1200,0) scale(-1,1)">
            <path d="M-8,0 C44,10 106,36 196,42 C136,46 66,34 -8,22 Z" fill="#1a3d2f" />
            <path d="M-4,8 C58,24 134,34 226,28 C166,46 84,54 -4,38 Z" fill="#275542" opacity="0.92" />
            <path d="M18,2 C76,12 152,22 254,14 C194,28 118,32 18,16 Z" fill="#326b53" opacity="0.86" />
            <path d="M24,26 l-10,14 M48,30 l-8,16 M74,34 l-6,15 M104,36 l-4,14 M134,36 l2,13 M166,34 l6,12 M198,28 l8,10" stroke="#1b4333" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M36,24 l-6,12 M62,28 l-4,13 M92,31 l-2,13 M122,32 l3,12 M154,30 l5,11" stroke="#3d7a5e" strokeWidth="1.4" strokeLinecap="round" />
            <g fill="#b53335">
              <circle cx="58" cy="24" r="4.2" />
              <circle cx="66" cy="28" r="3.8" />
              <circle cx="61" cy="33" r="3.6" />
              <circle cx="144" cy="29" r="3.6" />
              <circle cx="151" cy="33" r="3.2" />
            </g>
            <g fill="#ffd6d6" opacity="0.75">
              <circle cx="56.8" cy="22.8" r="1.1" />
              <circle cx="64.8" cy="26.8" r="1" />
              <circle cx="143" cy="28" r="0.9" />
            </g>
            <g className="xmas-charm right">
              <line x1="112" y1="36" x2="112" y2="66" stroke="url(#xmGold)" strokeWidth="1.2" />
              <path d="M112,62 L114.6,69.4 L122,72 L114.6,74.6 L112,82 L109.4,74.6 L102,72 L109.4,69.4 Z" fill="url(#xmGold)" />
            </g>
          </g>

          {/* Warm candlelight fairy bulbs along the brass filament */}
          {[
            [42, 42, 0],
            [176, 40, 1],
            [292, 22, 2],
            [452, 11, 3],
            [748, 11, 4],
            [908, 22, 5],
            [1024, 40, 6],
            [1158, 42, 7],
          ].map(([cx, cy, idx]) => (
            <g key={idx} className="xmas-bulb" style={{ ['--bi' as string]: idx }}>
              <circle cx={cx} cy={cy} r="13" fill="url(#xmBulbGlow)" className="xmas-bulb-halo" />
              <rect x={cx - 1.8} y={cy - 5.2} width="3.6" height="3" rx="0.8" fill="#8b6220" />
              <ellipse cx={cx} cy={cy} rx="3.1" ry="4.1" fill="#fff3c4" stroke="#d9a13a" strokeWidth="0.7" />
            </g>
          ))}
        </svg>
      </div>

      {/* Interactive Christmas Stamp & Brass Bell Trigger (docked cleanly beside stage) */}
      <button
        type="button"
        id="xmasBellBtn"
        className={`xmas-bell-trigger${bellRinging ? ' ringing' : ''}${!xmasState.claimedThisYear ? ' has-gift' : ''}`}
        onClick={handleOpenPostcard}
        aria-label={isEn ? 'Open Christmas Archive Postcard' : '打开圣诞限定冬日邮局贺卡'}
        title={isEn ? 'Christmas Easter Egg · Open Winter Postcard' : '圣诞彩蛋 · 摇响铃铛打开冬日邮局贺卡'}
      >
        <span className="xmas-bell-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 3.2c-1.1 0-2 .9-2 2v.5c-3.1.8-5.1 3.6-5.1 7.1v2.9L3.5 17.6c-.4.5 0 1.2.6 1.2h15.8c.6 0 1-.7.6-1.2l-1.4-1.9v-2.9c0-3.5-2-6.3-5.1-7.1v-.5c0-1.1-.9-2-2-2Z" fill="url(#xmasBellG)" stroke="#6d430d" strokeWidth="1.15" />
            <circle cx="12" cy="19.8" r="2.1" fill="#c9891a" stroke="#6d430d" strokeWidth="1" />
            <path d="M9.2 6.2c.9-1.2 1.8-1.4 2.8-1.4s1.9.2 2.8 1.4" fill="none" stroke="#b53335" strokeWidth="2.1" strokeLinecap="round" />
            <circle cx="12" cy="5.5" r="1.4" fill="#d94244" />
            <defs>
              <linearGradient id="xmasBellG" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fff3c4" />
                <stop offset="50%" stopColor="#efc050" />
                <stop offset="100%" stopColor="#b07619" />
              </linearGradient>
            </defs>
          </svg>
        </span>
        <span className="xmas-bell-copy">
          <b>{isEn ? '12.25' : '圣诞限定'}</b>
          <small>{!xmasState.claimedThisYear ? (isEn ? '5 Free Packs' : '领圣诞邮袋') : isEn ? 'Postcard' : '冬日贺卡'}</small>
        </span>
        {!xmasState.claimedThisYear && <span className="xmas-bell-dot" aria-hidden="true" />}
      </button>

      {/* Vintage Archival Christmas Postcard Dialog */}
      <dialog
        ref={dialogRef}
        id="xmasPostcardDialog"
        className="xmas-postcard-dialog"
        {...({ closedby: 'any' } as Record<string, string>)}
        aria-labelledby="xmasPostcardTitle"
        onClose={() => setCardOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setCardOpen(false);
        }}
      >
        <div className="xmas-postcard">
          <div className="xmas-airmail-bar" aria-hidden="true" />
          <div className="xmas-postcard-inner">
            <div className="xmas-postcard-top">
              <div className="xmas-postmark">
                <span className="xmas-wax-seal" aria-hidden="true">
                  <svg viewBox="0 0 32 32">
                    <circle cx="16" cy="16" r="14" fill="#9e2a2b" />
                    <circle cx="16" cy="16" r="11" fill="none" stroke="#f3cf7a88" strokeWidth="1" strokeDasharray="2 1.8" />
                    <path d="M16 7.5 18 13.6 24.2 16 18 18.4 16 24.5 14 18.4 7.8 16 14 13.6Z" fill="#fce4a6" />
                  </svg>
                </span>
                <div className="xmas-postmark-meta">
                  <span className="xmas-postmark-code">{greeting.stamp}</span>
                  <span className="xmas-postmark-sub">1 IN 100 BILLION · WINTER POST</span>
                </div>
              </div>
              <button
                type="button"
                className="xmas-postcard-close"
                onClick={() => setCardOpen(false)}
                aria-label={isEn ? 'Close' : '关闭'}
              >
                ×
              </button>
            </div>

            {/* Miniature archival pixel-art winter pine diorama matching game art language */}
            <div className="xmas-diorama" aria-hidden="true">
              <svg viewBox="0 0 280 96" className="xmas-diorama-svg">
                <defs>
                  <linearGradient id="xmNightSky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#141836" />
                    <stop offset="65%" stopColor="#212d54" />
                    <stop offset="100%" stopColor="#354b6e" />
                  </linearGradient>
                  <radialGradient id="xmTreeGlow" cx="50%" cy="55%" r="50%">
                    <stop offset="0%" stopColor="#ffe599" stopOpacity="0.42" />
                    <stop offset="100%" stopColor="#ffe599" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="280" height="96" fill="url(#xmNightSky)" />
                {/* Pixel stars & crescent moon */}
                <circle cx="42" cy="22" r="7" fill="#fff2c2" />
                <circle cx="45" cy="20" r="6.4" fill="#182044" />
                {[
                  [84, 16], [108, 28], [166, 14], [198, 24], [228, 16], [250, 32], [22, 42], [72, 44], [216, 46],
                ].map(([sx, sy], i) => (
                  <rect key={i} x={sx} y={sy} width="2" height="2" fill={i % 2 ? '#fff4cc' : '#a8c8f0'} opacity="0.88" />
                ))}
                {/* Snowy hills */}
                <path d="M0,74 Q70,60 140,70 Q210,80 280,66 L280,96 L0,96 Z" fill="#dbe6f2" />
                <path d="M0,82 Q90,72 180,80 Q235,84 280,76 L280,96 L0,96 Z" fill="#f5f8fc" />
                {/* Side silhouette pines */}
                <polygon points="56,74 66,46 76,74" fill="#1e4238" />
                <polygon points="70,76 78,54 86,76" fill="#275547" />
                <polygon points="204,76 213,50 222,76" fill="#1e4238" />
                <polygon points="220,74 228,56 236,74" fill="#29594b" />
                {/* Cozy archival cabin */}
                <rect x="166" y="62" width="24" height="16" fill="#6d4834" />
                <polygon points="163,63 178,51 193,63" fill="#9c2e30" />
                <path d="M164,63 L178,52 L192,63" fill="none" stroke="#f7fafd" strokeWidth="2.4" strokeLinecap="round" />
                <rect x="174" y="67" width="6" height="6" fill="#ffe18c" />
                {/* Centerpiece illuminated spruce tree */}
                <ellipse cx="132" cy="56" rx="42" ry="34" fill="url(#xmTreeGlow)" />
                <rect x="129" y="70" width="6" height="10" fill="#5e3b24" />
                <polygon points="108,71 132,44 156,71" fill="#194233" />
                <polygon points="113,57 132,33 151,57" fill="#215441" />
                <polygon points="119,43 132,22 145,43" fill="#2c6b52" />
                {/* Star topper & ornaments */}
                <path d="M132,14 L133.8,19.2 L139,21 L133.8,22.8 L132,28 L130.2,22.8 L125,21 L130.2,19.2 Z" fill="#ffe588" />
                <circle cx="127" cy="39" r="2" fill="#e04f4f" />
                <circle cx="137" cy="45" r="2" fill="#ffd86b" />
                <circle cx="123" cy="54" r="2.2" fill="#ffd86b" />
                <circle cx="139" cy="57" r="2.2" fill="#e04f4f" />
                <circle cx="131" cy="64" r="2.2" fill="#9be4ff" />
                <circle cx="144" cy="66" r="2" fill="#ffd86b" />
                <circle cx="118" cy="65" r="2" fill="#e04f4f" />
                {/* Tiny gift boxes beneath tree */}
                <rect x="116" y="75" width="8" height="6" rx="1" fill="#b83436" />
                <rect x="119.5" y="75" width="1.2" height="6" fill="#f7d57c" />
                <rect x="139" y="74" width="9" height="7" rx="1" fill="#27508a" />
                <rect x="143" y="74" width="1.2" height="7" fill="#f7d57c" />
              </svg>
            </div>

            <h2 id="xmasPostcardTitle" className="xmas-postcard-title">
              {greeting.headline}
            </h2>
            <p className="xmas-postcard-body">{greeting.body}</p>

            {/* Crimson Wax-Seal Unsealing Ceremony for 「圣诞夜五人行」 Limited 5-Pack Set */}
            <div
              id="xmasSealBox"
              className={`xmas-seal-box${unsealing ? ' unsealing' : ''}${xmasState.claimedThisYear ? ' unsealed' : ''}`}
            >
              {!xmasState.claimedThisYear ? (
                <>
                  <div className="xmas-seal-head">
                    <span className="xmas-seal-tag">{isEn ? '12.25 LIMITED SET' : '圣诞限定 · 5包必齐'}</span>
                    <strong>{isEn ? 'Christmas Eve Quintet Pouch ×5' : '「圣诞夜五人行」圣诞邮袋 ×5'}</strong>
                  </div>
                  <p className="xmas-seal-desc">
                    {isEn
                      ? 'Break the crimson wax seal to receive 5 Pine-Velvet Pouches. Guaranteed no duplicates — collect all 5 bespoke pixel cards!'
                      : '启封冬日邮局火漆，获赠 5 包定制松绿烫金圣诞邮袋，不重复必齐圣尼古拉、鲁道夫等 5 张节日限定卡。'}
                  </p>
                  <button
                    type="button"
                    id="xmasClaimBtn"
                    className="xmas-seal-btn"
                    onClick={handleClaimPacks}
                    disabled={unsealing}
                  >
                    <span className="xmas-seal-medallion" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <circle cx="12" cy="12" r="10" fill="#8f1e22" stroke="#f4d47c" strokeWidth="1.2" />
                        <path d="M12 5.4 13.6 10.4 18.6 12 13.6 13.6 12 18.6 10.4 13.6 5.4 12 10.4 10.4Z" fill="#ffe9a6" />
                      </svg>
                    </span>
                    <span>
                      {unsealing
                        ? isEn
                          ? 'Breaking Wax Seal...'
                          : '正在启封火漆...'
                        : isEn
                          ? 'Break Wax Seal · Claim 5 Pouches'
                          : '拆开圣诞火漆封缄 · 领圣诞邮袋 ×5'}
                    </span>
                  </button>
                </>
              ) : (
                <>
                  <div className="xmas-seal-head">
                    <span className="xmas-seal-tag claimed">{isEn ? '✓ UNSEALED' : '✓ 火漆已启封'}</span>
                    <strong>
                      {isEn
                        ? `Christmas Quintet · ${xmasState.ownedCount}/${xmasState.totalCount}`
                        : `圣诞夜五人行 · 已收录 ${xmasState.ownedCount} / ${xmasState.totalCount}`}
                    </strong>
                  </div>
                  <div className="xmas-set-pips" aria-label={isEn ? 'Christmas set collection progress' : '圣诞限定卡收集进度'}>
                    {Array.from({ length: xmasState.totalCount }, (_, i) => (
                      <span key={i} className={`xmas-set-pip${i < xmasState.ownedCount ? ' lit' : ''}`} />
                    ))}
                  </div>
                  {xmasState.packStock > 0 ? (
                    <button type="button" id="xmasGoOpenBtn" className="xmas-go-open-btn" onClick={handleGoOpen}>
                      <span>
                        {isEn
                          ? `✦ Open Christmas Pouch (×${xmasState.packStock}) ›`
                          : `✦ 立即去拆圣诞邮袋 (×${xmasState.packStock}) ›`}
                      </span>
                    </button>
                  ) : xmasState.ownedCount >= xmasState.totalCount ? (
                    <div className="xmas-set-complete">
                      {isEn ? '✦ All 5 Christmas Eve cards collected!' : '✦ 圣诞夜五人行全员已收录 · 冬夜来客已点亮'}
                    </div>
                  ) : null}
                </>
              )}
            </div>

            <div className="xmas-postcard-actions">
              <button
                type="button"
                id="xmasRingBtn"
                className={`xmas-action-primary${jingleLit || xmasState.bellUnlocked ? ' jingle-lit' : ''}`}
                onClick={() => triggerBellFx(window.innerWidth / 2, window.innerHeight * 0.25)}
              >
                <span>{isEn ? '🔔 Ring Bell & Snow' : '🔔 摇响铃铛 · 撒雪'}</span>
                <span className="xmas-chime-pips" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <i
                      key={idx}
                      className={
                        xmasState.bellUnlocked || chimeCount >= 5
                          ? 'lit'
                          : idx < chimeCount % 5
                            ? 'lit'
                            : ''
                      }
                    />
                  ))}
                </span>
              </button>
              <button type="button" className="xmas-action-secondary" onClick={handleToggleSnow}>
                {snowOn
                  ? isEn
                    ? '❄ Snow: On'
                    : '❄ 飘雪：已开启'
                  : isEn
                    ? '❄ Snow: Paused'
                    : '❄ 飘雪：已暂停'}
              </button>
            </div>

            {unlockedEggs.length > 0 && (
              <div id="xmasEggStrip" className="xmas-egg-strip">
                <span className="xmas-egg-label">
                  {isEn ? `Hidden Eggs (${unlockedEggs.length}/3)` : `已点亮圣诞彩蛋 (${unlockedEggs.length}/3)`}
                </span>
                <div className="xmas-egg-chips">
                  {unlockedEggs.map((egg) => (
                    <span key={egg} className="xmas-egg-chip">
                      {egg}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <p className="xmas-postcard-foot">{greeting.footnote}</p>
          </div>
        </div>
      </dialog>
    </>
  );
}
