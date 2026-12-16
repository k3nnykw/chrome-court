import React, { useEffect, useRef } from 'react';

interface ArenaAtmosphereCanvasProps {
  /** Increments on play score / big hit to emit a brief burst of gold/cyan arena embers */
  burstNonce?: number;
  /** True during active scoring playback for heightened volumetric shimmer */
  intense?: boolean;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  warm: boolean;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  warm: boolean;
}

function createBokehSprite(warm: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 24;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const g = ctx.createRadialGradient(12, 12, 0.5, 12, 12, 11.5);
  if (warm) {
    g.addColorStop(0, 'rgba(255, 248, 224, 1)');
    g.addColorStop(0.28, 'rgba(255, 220, 140, 0.65)');
    g.addColorStop(0.65, 'rgba(245, 180, 68, 0.16)');
    g.addColorStop(1, 'rgba(245, 180, 68, 0)');
  } else {
    g.addColorStop(0, 'rgba(232, 250, 255, 1)');
    g.addColorStop(0.28, 'rgba(125, 211, 252, 0.6)');
    g.addColorStop(0.65, 'rgba(56, 189, 248, 0.14)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 24, 24);
  return c;
}

function drawFeatheredSpotlightCone(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  angleRad: number,
  length: number,
  spread: number
) {
  // Two-layer rotated anisotropic radial gradient -> smooth cross-axis AND lengthwise falloff (zero hard polygon edges!)
  const layers = [
    { rx: length, ry: spread * 1.35, c0: 'rgba(255, 226, 158, 0.28)', c1: 'rgba(242, 184, 88, 0.10)' },
    { rx: length * 0.78, ry: spread * 0.58, c0: 'rgba(255, 242, 200, 0.44)', c1: 'rgba(250, 202, 114, 0.14)' },
  ];
  for (const l of layers) {
    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate(angleRad);
    ctx.scale(1, l.ry / Math.max(1, l.rx));
    const g = ctx.createRadialGradient(l.rx * 0.22, 0, 2, l.rx * 0.36, 0, l.rx);
    g.addColorStop(0, l.c0);
    g.addColorStop(0.45, l.c1);
    g.addColorStop(1, 'rgba(242, 184, 88, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.rx * 0.36, 0, l.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function buildStaticBeamsLayer(width: number, height: number): HTMLCanvasElement {
  // 0.5x offscreen resolution for silky hardware bilinear softening and 75% less offscreen VRAM
  const lw = Math.max(1, Math.floor(width * 0.5));
  const lh = Math.max(1, Math.floor(height * 0.5));
  const layer = document.createElement('canvas');
  layer.width = lw;
  layer.height = lh;
  const ctx = layer.getContext('2d');
  if (!ctx) return layer;

  const isPortrait = width < 640;
  const beamLen = Math.hypot(lw, lh) * (isPortrait ? 0.56 : 0.48);
  const beamSpread = Math.min(lw, lh) * (isPortrait ? 0.26 : 0.22);
  // Match WebP diagonal shaft vector on desktop (~39 deg) & frame Jumbotron on portrait (~56 deg)
  const angle = isPortrait ? 0.96 : 0.68;

  drawFeatheredSpotlightCone(ctx, -lw * 0.03, -lh * 0.03, angle, beamLen, beamSpread);
  drawFeatheredSpotlightCone(ctx, lw * 1.03, -lh * 0.03, Math.PI - angle, beamLen, beamSpread);

  // Soft center cyan-gold halo haze directly behind top-center jumbotron (unclipped full-layer fillRect!)
  const haloR = Math.max(16, Math.min(lw * 0.3, 160));
  const haloGrad = ctx.createRadialGradient(lw * 0.5, lh * 0.16, 4, lw * 0.5, lh * 0.18, haloR);
  haloGrad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
  haloGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.09)');
  haloGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = haloGrad;
  ctx.fillRect(0, 0, lw, lh);

  return layer;
}

/**
 * 60/120Hz delta-time normalized atmospheric canvas:
 * - Pre-rendered cross-axis feathered radial volumetric spotlight cones (0.5x cached on resize)
 * - Soft-glow offscreen bokeh dust motes sparkling inside spotlight cone corridors
 * - Celebratory score ember bursts (guarded against reduced-motion & hidden tabs)
 */
export const ArenaAtmosphereCanvas: React.FC<ArenaAtmosphereCanvasProps> = ({
  burstNonce = 0,
  intense = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const embersRef = useRef<Ember[]>([]);
  const lastBurstNonceRef = useRef(burstNonce);
  const intenseRef = useRef(intense);
  intenseRef.current = intense;

  useEffect(() => {
    if (burstNonce <= lastBurstNonceRef.current) {
      lastBurstNonceRef.current = burstNonce;
      return;
    }
    lastBurstNonceRef.current = burstNonce;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    for (let i = 0; i < 32; i += 1) {
      const angle = (Math.PI * 2 * i) / 32 + (Math.random() - 0.5) * 0.35;
      const speed = 1.6 + Math.random() * 4.0;
      embersRef.current.push({
        x: w * 0.5 + (Math.random() - 0.5) * Math.min(240, w * 0.3),
        y: h * 0.44 + (Math.random() - 0.5) * 32,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        life: 0,
        maxLife: 40 + Math.random() * 32,
        size: 6 + Math.random() * 7,
        warm: i % 3 !== 0,
      });
    }
    if (embersRef.current.length > 120) {
      embersRef.current.splice(0, embersRef.current.length - 120);
    }
  }, [burstNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const warmSprite = reducedMotion ? null : createBokehSprite(true);
    const coolSprite = reducedMotion ? null : createBokehSprite(false);

    let width = 0;
    let height = 0;
    let dpr = 1;
    let beamsLayer: HTMLCanvasElement | null = null;
    let motes: DustMote[] = [];

    const makeMote = (idx: number): DustMote => ({
      x: Math.random() * Math.max(width, 1),
      y: Math.random() * Math.max(height, 1),
      vx: (Math.random() - 0.5) * 0.18,
      vy: -0.07 - Math.random() * 0.19,
      size: 5 + Math.random() * 7.5,
      alpha: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      warm: idx % 5 !== 0,
    });

    const paintStaticBeams = () => {
      if (!beamsLayer) return;
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = width < 640 ? 0.36 : 0.26;
      ctx.drawImage(beamsLayer, 0, 0, width, height);
      ctx.restore();
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextW = Math.max(1, Math.floor(rect.width));
      const nextH = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(nextW * dpr);
      canvas.height = Math.floor(nextH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const prevW = width || nextW;
      const prevH = height || nextH;
      width = nextW;
      height = nextH;
      beamsLayer = buildStaticBeamsLayer(width, height);

      if (reducedMotion) {
        paintStaticBeams();
        return;
      }

      const targetCount = width < 640 ? 24 : 44;
      if (motes.length === 0) {
        motes = Array.from({ length: targetCount }, (_, i) => makeMote(i));
      } else {
        for (const m of motes) {
          m.x = Math.min(width, Math.max(0, (m.x / prevW) * width));
          m.y = Math.min(height, Math.max(0, (m.y / prevH) * height));
        }
        while (motes.length < targetCount) motes.push(makeMote(motes.length));
        if (motes.length > targetCount) motes.length = targetCount;
      }
    };

    resize();
    window.addEventListener('resize', resize);

    if (reducedMotion || !warmSprite || !coolSprite) {
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    let rafId = 0;
    let lastNow = performance.now();
    let t = 0;

    const beamWeight = (x: number, y: number) => {
      const ny = y / Math.max(height, 1);
      if (ny > 0.72) return 0.14;
      const nx = x / Math.max(width, 1);
      const distLeft = Math.abs(nx - (0.04 + ny * 0.34));
      const distRight = Math.abs(1 - nx - (0.04 + ny * 0.34));
      const cone = Math.max(0, 1 - Math.min(distLeft, distRight) / 0.24);
      return 0.16 + cone * (1 - ny * 0.55) * 0.84;
    };

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (document.hidden) {
        lastNow = now;
        return;
      }
      const dt = Math.min(Math.max((now - lastNow) / 16.667, 0.1), 2.5);
      lastNow = now;
      t += 0.014 * dt;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      if (beamsLayer) {
        const baseAlpha = intenseRef.current ? 0.42 : width < 640 ? 0.36 : 0.26;
        ctx.globalAlpha = baseAlpha + Math.sin(t * 0.85) * 0.045;
        ctx.drawImage(beamsLayer, 0, 0, width, height);
      }

      for (const m of motes) {
        m.x += (m.vx + Math.sin(t + m.phase) * 0.1) * dt;
        m.y += m.vy * dt;
        if (m.y < -12) {
          m.y = height * 0.78 + Math.random() * height * 0.22;
          m.x = Math.random() * width;
        }
        if (m.x < -12) m.x = width + 12;
        if (m.x > width + 12) m.x = -12;

        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.8 + m.phase));
        const a = m.alpha * twinkle * beamWeight(m.x, m.y);
        if (a <= 0.03) continue;

        ctx.globalAlpha = Math.min(0.85, a);
        const half = m.size * 0.5;
        ctx.drawImage(m.warm ? warmSprite : coolSprite, m.x - half, m.y - half, m.size, m.size);
      }

      const embers = embersRef.current;
      for (let i = embers.length - 1; i >= 0; i -= 1) {
        const e = embers[i];
        e.life += dt;
        if (e.life >= e.maxLife) {
          embers.splice(i, 1);
          continue;
        }
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const drag = Math.pow(0.985, dt);
        e.vx *= drag;
        e.vy += 0.045 * dt;
        const fade = 1 - e.life / e.maxLife;
        const sz = e.size * (0.45 + fade * 0.55);
        ctx.globalAlpha = fade * 0.95;
        ctx.drawImage(e.warm ? warmSprite : coolSprite, e.x - sz * 0.5, e.y - sz * 0.5, sz, sz);
      }

      ctx.restore();
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[2] h-full w-full"
    />
  );
};
