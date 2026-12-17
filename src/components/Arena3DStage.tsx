import React, { useEffect, useRef } from 'react';
import type { Arena3DEngine, Arena3DState, ArenaStageMode } from '../three/Arena3DEngine';

export interface ScoreArcEvent {
  nonce: number;
  /** Normalized screen X [0..1] of the launching card/slab */
  originX: number;
  /** Normalized screen Y [0..1] of the launching card/slab */
  originY: number;
  /** Normalized screen X [0..1] of the Arena Halo Jumbotron target */
  targetX: number;
  /** Normalized screen Y [0..1] of the Arena Halo Jumbotron target */
  targetY: number;
  accentHex: string;
}

export interface SlamEvent {
  nonce: number;
  bigScore: boolean;
  targetX?: number;
  targetY?: number;
}

export interface ComboPulseEvent {
  nonce: number;
  accentHex: string;
}

interface Arena3DStageProps {
  mode: ArenaStageMode;
  intense?: boolean;
  synergyActive?: boolean;
  bossActive?: boolean;
  accentHex?: string;
  progressRatio?: number;
  paused?: boolean;
  scoreArcEvent?: ScoreArcEvent | null;
  slamEvent?: SlamEvent | null;
  comboPulseEvent?: ComboPulseEvent | null;
}

interface ForegroundArc {
  active: boolean;
  age: number;
  life: number;
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  color: string;
  burstDone: boolean;
}

interface ForegroundSpark {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}

interface PooledSpriteSlot {
  el: HTMLDivElement;
  lastColor: string;
  visible: boolean;
}

const MAX_FG_ARCS = 8;
const TRAIL_NODES_PER_ARC = 4; // 1 luminous orb head + 3 tapered Bezier trail ghosts
const MAX_FG_SPARKS = 36;
const TOTAL_SPRITE_SLOTS = MAX_FG_ARCS * TRAIL_NODES_PER_ARC + MAX_FG_SPARKS;
const BASE_SPRITE_PX = 24;
const HALF_BASE_SPRITE = BASE_SPRITE_PX / 2;
const SLAM_COLORS = ['#fff5cc', '#fbbf24', '#38bdf8', '#34d399'] as const;

const GRADIENT_CACHE = new Map<string, string>();
function getRadialGradientCss(hex: string): string {
  let css = GRADIENT_CACHE.get(hex);
  if (!css) {
    css = `radial-gradient(circle, rgba(255,252,236,1) 0%, ${hex} 38%, rgba(0,0,0,0) 74%)`;
    GRADIENT_CACHE.set(hex, css);
  }
  return css;
}

export const Arena3DStage: React.FC<Arena3DStageProps> = React.memo(
  ({
    mode,
    intense = false,
    synergyActive = false,
    bossActive = false,
    accentHex = '#f5c969',
    progressRatio = 0,
    paused = false,
    scoreArcEvent = null,
    slamEvent = null,
    comboPulseEvent = null,
  }) => {
    const fallbackImgRef = useRef<HTMLImageElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const fxLayerRef = useRef<HTMLDivElement>(null);
    const spriteSlotsRef = useRef<PooledSpriteSlot[]>([]);
    const engineRef = useRef<Arena3DEngine | null>(null);

    const latestStateRef = useRef<Arena3DState>({
      mode,
      intense,
      synergyActive,
      bossActive,
      accentHex,
      progressRatio,
    });
    latestStateRef.current = {
      mode,
      intense,
      synergyActive,
      bossActive,
      accentHex,
      progressRatio,
    };

    const pausedRef = useRef(paused);
    pausedRef.current = paused;

    // Initialize nonce refs from initial props so remounting after Shop/Title NEVER replays stale FX
    const lastArcNonceRef = useRef(scoreArcEvent?.nonce ?? 0);
    const lastSlamNonceRef = useRef(slamEvent?.nonce ?? 0);
    const lastComboNonceRef = useRef(comboPulseEvent?.nonce ?? 0);

    // Zero-allocation fixed object pools for the GPU-composited z-[25] foreground FX pass
    // Uses compositor-only transform/opacity DOM sprites instead of a 2nd 2D canvas to eliminate
    // 2D-over-WebGL2 GPU readback stalls on iOS Safari / Apple Metal & slow devices!
    const fgStateRef = useRef<{
      arcs: ForegroundArc[];
      sparks: ForegroundSpark[];
      rafId: number;
      lastTs: number;
      width: number;
      height: number;
      layerVisible: boolean;
    }>({
      arcs: Array.from({ length: MAX_FG_ARCS }, () => ({
        active: false,
        age: 0,
        life: 0.44,
        sx: 0,
        sy: 0,
        cx: 0,
        cy: 0,
        ex: 0,
        ey: 0,
        color: '#fbbf24',
        burstDone: false,
      })),
      sparks: Array.from({ length: MAX_FG_SPARKS }, () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        age: 0,
        life: 0.4,
        size: 3,
        color: '#fbbf24',
      })),
      rafId: 0,
      lastTs: 0,
      width: 1,
      height: 1,
      layerVisible: false,
    });

    const allocArc = (): ForegroundArc => {
      const pool = fgStateRef.current.arcs;
      let oldest = pool[0];
      let oldestRatio = -1;
      for (let i = 0; i < MAX_FG_ARCS; i += 1) {
        if (!pool[i].active) return pool[i];
        const r = pool[i].age / Math.max(0.01, pool[i].life);
        if (r > oldestRatio) {
          oldestRatio = r;
          oldest = pool[i];
        }
      }
      return oldest;
    };

    const allocSpark = (): ForegroundSpark => {
      const pool = fgStateRef.current.sparks;
      let oldest = pool[0];
      let oldestRatio = -1;
      for (let i = 0; i < MAX_FG_SPARKS; i += 1) {
        if (!pool[i].active) return pool[i];
        const r = pool[i].age / Math.max(0.01, pool[i].life);
        if (r > oldestRatio) {
          oldestRatio = r;
          oldest = pool[i];
        }
      }
      return oldest;
    };

    const hideSpriteSlot = (slot: PooledSpriteSlot) => {
      if (!slot.visible) return;
      slot.visible = false;
      slot.el.style.opacity = '0';
    };

    const updateSpriteSlot = (
      slot: PooledSpriteSlot,
      x: number,
      y: number,
      radius: number,
      alpha: number,
      color: string
    ) => {
      if (alpha <= 0.01 || radius <= 0.2) {
        hideSpriteSlot(slot);
        return;
      }
      const el = slot.el;
      if (slot.lastColor !== color) {
        slot.lastColor = color;
        el.style.background = getRadialGradientCss(color);
      }
      const scale = (radius * 2) / BASE_SPRITE_PX;
      el.style.transform = `translate3d(${(x - HALF_BASE_SPRITE).toFixed(1)}px,${(y - HALF_BASE_SPRITE).toFixed(1)}px,0) scale(${scale.toFixed(2)})`;
      el.style.opacity = alpha.toFixed(2);
      slot.visible = true;
    };

    const clearForegroundFx = () => {
      const fg = fgStateRef.current;
      if (fg.rafId) {
        window.cancelAnimationFrame(fg.rafId);
        fg.rafId = 0;
      }
      for (let i = 0; i < MAX_FG_ARCS; i += 1) fg.arcs[i].active = false;
      for (let i = 0; i < MAX_FG_SPARKS; i += 1) fg.sparks[i].active = false;
      const slots = spriteSlotsRef.current;
      for (let i = 0; i < slots.length; i += 1) {
        hideSpriteSlot(slots[i]);
      }
      if (fg.layerVisible && fxLayerRef.current) {
        fxLayerRef.current.style.visibility = 'hidden';
        fg.layerVisible = false;
      }
    };

    // Dynamically hydrate pure WebGL2 engine after first paint so FCP/TTI is zero-blocked on mobile
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      let cancelled = false;
      let localEngine: Arena3DEngine | null = null;
      let mountRaf = 0;

      const hydrate = () => {
        void import('../three/Arena3DEngine').then(({ Arena3DEngine: EngineCtor }) => {
          if (cancelled) return;
          localEngine = new EngineCtor(canvas, latestStateRef.current, {
            paused: pausedRef.current,
            initialImage: fallbackImgRef.current,
          });
          engineRef.current = localEngine;
        });
      };

      mountRaf = window.requestAnimationFrame(hydrate);

      return () => {
        cancelled = true;
        if (mountRaf) window.cancelAnimationFrame(mountRaf);
        if (localEngine) {
          localEngine.dispose();
          if (engineRef.current === localEngine) {
            engineRef.current = null;
          }
          localEngine = null;
        }
      };
    }, []);

    // Pre-allocate GPU-composited foreground FX sprite pool once per stage mount
    useEffect(() => {
      const layer = fxLayerRef.current;
      if (!layer) return;

      const frag = document.createDocumentFragment();
      const slots: PooledSpriteSlot[] = [];
      for (let i = 0; i < TOTAL_SPRITE_SLOTS; i += 1) {
        const el = document.createElement('div');
        el.style.cssText = `position:fixed;top:0;left:0;width:${BASE_SPRITE_PX}px;height:${BASE_SPRITE_PX}px;border-radius:9999px;pointer-events:none;contain:strict;opacity:0;transform:translate3d(-999px,-999px,0);will-change:transform,opacity;`;
        frag.appendChild(el);
        slots.push({ el, lastColor: '', visible: false });
      }
      layer.appendChild(frag);
      spriteSlotsRef.current = slots;

      const syncFgSize = () => {
        fgStateRef.current.width = Math.max(1, window.innerWidth);
        fgStateRef.current.height = Math.max(1, window.innerHeight);
      };
      syncFgSize();

      const handleVisibility = () => {
        if (document.hidden) clearForegroundFx();
      };
      const reducedQuery =
        typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-reduced-motion: reduce)')
          : null;
      const handleReducedMotion = (e: MediaQueryListEvent) => {
        if (e.matches) clearForegroundFx();
      };

      window.addEventListener('resize', syncFgSize, { passive: true });
      document.addEventListener('visibilitychange', handleVisibility);
      reducedQuery?.addEventListener('change', handleReducedMotion);

      return () => {
        window.removeEventListener('resize', syncFgSize);
        document.removeEventListener('visibilitychange', handleVisibility);
        reducedQuery?.removeEventListener('change', handleReducedMotion);
        clearForegroundFx();
        spriteSlotsRef.current = [];
        layer.textContent = '';
      };
    }, []);

    useEffect(() => {
      engineRef.current?.setPaused(paused);
      if (paused) {
        clearForegroundFx();
      }
    }, [paused]);

    const ensureFgLoop = () => {
      const fg = fgStateRef.current;
      if (fg.rafId || document.hidden || pausedRef.current) return;
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) return;

      if (!fg.layerVisible && fxLayerRef.current) {
        fxLayerRef.current.style.visibility = 'visible';
        fg.layerVisible = true;
      }

      fg.lastTs = performance.now();
      const tick = (now: number) => {
        const slots = spriteSlotsRef.current;
        if (slots.length === 0 || document.hidden || pausedRef.current) {
          clearForegroundFx();
          return;
        }

        const dt = Math.min(0.05, Math.max(0.004, (now - fg.lastTs) / 1000));
        fg.lastTs = now;

        let anyActive = false;
        const isMobile = fg.width < 768;

        // 1. Advance pooled Bezier arcs (slots 0 .. MAX_FG_ARCS * TRAIL_NODES_PER_ARC - 1)
        for (let i = 0; i < MAX_FG_ARCS; i += 1) {
          const a = fg.arcs[i];
          const baseSlot = i * TRAIL_NODES_PER_ARC;
          if (!a.active) {
            for (let step = 0; step < TRAIL_NODES_PER_ARC; step += 1) {
              hideSpriteSlot(slots[baseSlot + step]);
            }
            continue;
          }

          a.age += dt;
          const t = Math.min(1, a.age / a.life);
          const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const env = Math.sin(t * Math.PI);

          for (let step = 0; step < TRAIL_NODES_PER_ARC; step += 1) {
            const ts = Math.max(0, ease - step * 0.052);
            const invS = 1 - ts;
            const tx = invS * invS * a.sx + 2 * invS * ts * a.cx + ts * ts * a.ex;
            const ty = invS * invS * a.sy + 2 * invS * ts * a.cy + ts * ts * a.ey;
            const radius = (step === 0 ? 11.5 : 7.5 - step * 1.4) * 1.95;
            const alpha = (step === 0 ? 0.98 : 0.52 - step * 0.11) * env;
            updateSpriteSlot(slots[baseSlot + step], tx, ty, radius, alpha, a.color);
          }

          if (a.age >= a.life) {
            a.active = false;
            for (let step = 0; step < TRAIL_NODES_PER_ARC; step += 1) {
              hideSpriteSlot(slots[baseSlot + step]);
            }
            if (!a.burstDone) {
              a.burstDone = true;
              const burstCount = isMobile ? 7 : 11;
              for (let k = 0; k < burstCount; k += 1) {
                const sp = allocSpark();
                const ang = Math.random() * Math.PI * 2;
                const spd = 65 + Math.random() * 145;
                sp.active = true;
                sp.x = a.ex + (Math.random() - 0.5) * 24;
                sp.y = a.ey + (Math.random() - 0.5) * 12;
                sp.vx = Math.cos(ang) * spd * 1.2;
                sp.vy = Math.sin(ang) * spd * 0.72;
                sp.age = 0;
                sp.life = 0.34 + Math.random() * 0.3;
                sp.size = 4.2 + Math.random() * 4.8;
                sp.color = k % 3 === 0 ? '#fff6d6' : a.color;
              }
              anyActive = true;
            }
          } else {
            anyActive = true;
          }
        }

        // 2. Advance pooled foreground burst sparks
        const sparkSlotOffset = MAX_FG_ARCS * TRAIL_NODES_PER_ARC;
        const drag = Math.exp(-3.2 * dt);
        for (let i = 0; i < MAX_FG_SPARKS; i += 1) {
          const s = fg.sparks[i];
          const slot = slots[sparkSlotOffset + i];
          if (!s.active) {
            hideSpriteSlot(slot);
            continue;
          }
          s.age += dt;
          if (s.age >= s.life) {
            s.active = false;
            hideSpriteSlot(slot);
            continue;
          }
          anyActive = true;
          const t = s.age / s.life;
          s.vx *= drag;
          s.vy = s.vy * drag + 160 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;

          const rem = 1 - t;
          const alpha = rem * Math.sqrt(rem);
          const radius = s.size * (1 - t * 0.38);
          updateSpriteSlot(slot, s.x, s.y, radius, alpha, s.color);
        }

        if (anyActive) {
          fg.rafId = window.requestAnimationFrame(tick);
        } else {
          fg.rafId = 0;
          if (fg.layerVisible && fxLayerRef.current) {
            fxLayerRef.current.style.visibility = 'hidden';
            fg.layerVisible = false;
          }
        }
      };

      fg.rafId = window.requestAnimationFrame(tick);
    };

    useEffect(() => {
      engineRef.current?.updateState({
        mode,
        intense,
        synergyActive,
        bossActive,
        accentHex,
        progressRatio,
      });
    }, [mode, intense, synergyActive, bossActive, accentHex, progressRatio]);

    useEffect(() => {
      if (!scoreArcEvent || scoreArcEvent.nonce <= lastArcNonceRef.current) return;
      lastArcNonceRef.current = scoreArcEvent.nonce;
      if (document.hidden || pausedRef.current) return;
      engineRef.current?.triggerScorePulse(scoreArcEvent.accentHex);

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) return;

      const fg = fgStateRef.current;
      const sx = scoreArcEvent.originX * fg.width;
      const sy = scoreArcEvent.originY * fg.height;
      const ex = scoreArcEvent.targetX * fg.width;
      const ey = scoreArcEvent.targetY * fg.height;
      const sideBend = sx < ex ? -Math.min(110, fg.width * 0.11) : Math.min(110, fg.width * 0.11);
      const cx = (sx + ex) * 0.5 + sideBend;
      const cy = Math.min(sy, ey) + Math.abs(sy - ey) * 0.25 - 45;

      const arc = allocArc();
      arc.active = true;
      arc.age = 0;
      arc.life = 0.44;
      arc.sx = sx;
      arc.sy = sy;
      arc.cx = cx;
      arc.cy = cy;
      arc.ex = ex;
      arc.ey = ey;
      arc.color = scoreArcEvent.accentHex;
      arc.burstDone = false;
      ensureFgLoop();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scoreArcEvent]);

    useEffect(() => {
      if (!slamEvent || slamEvent.nonce <= lastSlamNonceRef.current) return;
      lastSlamNonceRef.current = slamEvent.nonce;
      if (document.hidden || pausedRef.current) return;
      const tx = slamEvent.targetX ?? 0.5;
      const ty = slamEvent.targetY ?? 0.2;
      engineRef.current?.triggerSlam(slamEvent.bigScore, ty, tx);

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) return;

      const fg = fgStateRef.current;
      const ex = (slamEvent.targetX ?? 0.5) * fg.width;
      const ey = ty * fg.height;
      const isMobile = fg.width < 768;
      const count = isMobile ? (slamEvent.bigScore ? 18 : 11) : slamEvent.bigScore ? 26 : 16;
      for (let i = 0; i < count; i += 1) {
        const sp = allocSpark();
        const ang = Math.random() * Math.PI * 2;
        const spd = 85 + Math.random() * (slamEvent.bigScore ? 225 : 150);
        sp.active = true;
        sp.x = ex + (Math.random() - 0.5) * 60;
        sp.y = ey + (Math.random() - 0.5) * 18;
        sp.vx = Math.cos(ang) * spd * 1.25;
        sp.vy = Math.sin(ang) * spd * 0.72 - 35;
        sp.age = 0;
        sp.life = 0.48 + Math.random() * 0.42;
        sp.size = 5 + Math.random() * 6.5;
        sp.color = SLAM_COLORS[Math.floor(Math.random() * SLAM_COLORS.length)];
      }
      ensureFgLoop();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slamEvent]);

    useEffect(() => {
      if (!comboPulseEvent || comboPulseEvent.nonce <= lastComboNonceRef.current) return;
      lastComboNonceRef.current = comboPulseEvent.nonce;
      if (document.hidden || pausedRef.current) return;
      engineRef.current?.triggerComboPulse(comboPulseEvent.accentHex);
    }, [comboPulseEvent]);

    const fallbackImg =
      mode === 'vault' ? './assets/title-vault-bg.webp' : './assets/arena-court-bg.webp';

    return (
      <>
        {/* Instant first-paint static WebP layer & seamless fallback if WebGL is unavailable or context lost */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
          <img
            key={mode}
            ref={fallbackImgRef}
            src={fallbackImg}
            alt=""
            decoding="async"
            fetchPriority="high"
            onLoad={(e) => {
              engineRef.current?.attachBackdropImage(mode, e.currentTarget);
            }}
            onError={() => {
              engineRef.current?.ensureStageTexture(mode);
            }}
            className="h-full w-full object-cover object-center select-none"
          />
        </div>

        {/* Live 3D WebGL2 Championship Vault Stage (Asynchronously Hydrated Pure WebGL2 Linear-to-sRGB Engine) */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          data-arena-3d={mode}
          className="pointer-events-none fixed inset-0 z-[2] h-full w-full"
        />

        {/* Zero-Canvas GPU-Composited Foreground FX Layer (Pooled Transform/Opacity Bezier Arcs & Jumbotron Bursts above HUD, below z-50 modals) */}
        <div
          ref={fxLayerRef}
          aria-hidden="true"
          data-arena-fx={mode}
          style={{ visibility: 'hidden' }}
          className="pointer-events-none fixed inset-0 z-[25] overflow-hidden mix-blend-screen"
        />
      </>
    );
  }
);
