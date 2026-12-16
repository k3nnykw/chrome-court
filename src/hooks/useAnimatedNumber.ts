import { useEffect, useRef, useState } from 'react';

const MIN_COMMIT_INTERVAL_MS = 32; // ~30Hz crisp rolling digits (cuts 120Hz ProMotion React commits 4x!)

/**
 * Smoothly animates a numeric display value using ease-out cubic interpolation on rAF.
 * Snaps immediately under prefers-reduced-motion: reduce or durationMs <= 0.
 * Captures startTime lazily on first rAF frame, clamps progress to [0, 1] to prevent backwards overshoot,
 * and deduplicates/paces React state commits so rapid scoring ticks never thrash mobile reconciliation.
 */
export function useAnimatedNumber(target: number, durationMs = 340, decimals = 0): number {
  const safeInitial = Number.isFinite(target) ? target : 0;
  const [display, setDisplay] = useState(safeInitial);
  const currentRef = useRef(safeInitial);
  const lastCommittedRef = useRef(safeInitial);
  const rafRef = useRef(0);

  useEffect(() => {
    const safeTarget = Number.isFinite(target) ? target : 0;
    const startVal = Number.isFinite(currentRef.current) ? currentRef.current : 0;

    if (Math.abs(safeTarget - startVal) < (decimals > 0 ? 0.005 : 0.5)) {
      currentRef.current = safeTarget;
      if (lastCommittedRef.current !== safeTarget) {
        lastCommittedRef.current = safeTarget;
        setDisplay(safeTarget);
      }
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || durationMs <= 0) {
      currentRef.current = safeTarget;
      if (lastCommittedRef.current !== safeTarget) {
        lastCommittedRef.current = safeTarget;
        setDisplay(safeTarget);
      }
      return;
    }

    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    let startTime: number | null = null;
    let lastCommitTime = 0;
    const factor = Math.pow(10, decimals);

    const step = (now: number) => {
      if (startTime === null) startTime = now;
      const progress = Math.min(1, Math.max(0, (now - startTime) / durationMs));
      const eased = 1 - Math.pow(1 - progress, 3);
      const raw = startVal + (safeTarget - startVal) * eased;
      const rounded = decimals > 0 ? Math.round(raw * factor) / factor : Math.round(raw);
      currentRef.current = raw;

      if (progress < 1) {
        if (
          rounded !== lastCommittedRef.current &&
          (lastCommitTime === 0 || now - lastCommitTime >= MIN_COMMIT_INTERVAL_MS)
        ) {
          lastCommitTime = now;
          lastCommittedRef.current = rounded;
          setDisplay(rounded);
        }
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        currentRef.current = safeTarget;
        if (lastCommittedRef.current !== safeTarget) {
          lastCommittedRef.current = safeTarget;
          setDisplay(safeTarget);
        }
        rafRef.current = 0;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [target, durationMs, decimals]);

  return display;
}
