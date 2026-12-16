import type { Options } from 'canvas-confetti';

type ConfettiFn = typeof import('canvas-confetti');

let cachedConfetti: ConfettiFn | null = null;
let loadingPromise: Promise<ConfettiFn | null> | null = null;
let resetGeneration = 0;

function loadConfetti(): Promise<ConfettiFn | null> {
  if (cachedConfetti) return Promise.resolve(cachedConfetti);
  if (!loadingPromise) {
    loadingPromise = import('canvas-confetti')
      .then((mod) => {
        const fn = (mod as unknown as { default?: ConfettiFn }).default ?? (mod as unknown as ConfettiFn);
        cachedConfetti = fn;
        return cachedConfetti;
      })
      .catch(() => {
        loadingPromise = null;
        return null;
      });
  }
  return loadingPromise;
}

export function fireConfetti(options: Options): void {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  const gen = resetGeneration;
  if (cachedConfetti) {
    cachedConfetti({
      ...options,
      disableForReducedMotion: true,
    });
    return;
  }
  void loadConfetti().then((fn) => {
    if (!fn || gen !== resetGeneration) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    fn({
      ...options,
      disableForReducedMotion: true,
    });
  });
}

export function resetConfetti(): void {
  resetGeneration += 1;
  if (cachedConfetti) {
    cachedConfetti.reset();
  }
}
