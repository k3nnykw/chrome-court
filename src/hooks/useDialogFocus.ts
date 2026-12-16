import { RefObject, useLayoutEffect, useRef } from 'react';

let pendingDialogTrigger: HTMLElement | null = null;

/**
 * Captures the currently focused trigger element synchronously on click BEFORE React commits
 * sibling `inert` attributes while a code-split `React.lazy` modal chunk is loading.
 */
export function capturePendingDialogTrigger(): void {
  if (typeof document === 'undefined') return;
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (active && active !== document.body) {
    pendingDialogTrigger = active;
  }
}

/**
 * Manages accessible dialog focus lifecycle safely across React StrictMode, lazy Suspense chunks,
 * and sibling `inert` updates:
 * - Captures the triggering element before `inert` commits to the DOM (falling back to captured pending trigger)
 * - Moves focus into the dialog container (`tabIndex={-1}`) before paint
 * - Restores focus to the triggering element on close/unmount after parent `inert` clears
 */
export function useDialogFocus(
  dialogRef: RefObject<HTMLElement | null>,
  active = true,
  options?: { isTransientFallback?: boolean }
): void {
  const isTransient = Boolean(options?.isTransientFallback);
  const previousElRef = useRef<HTMLElement | null>(null);
  const wasActiveRef = useRef(false);
  const restoreRafRef = useRef<number | null>(null);

  if (typeof document !== 'undefined') {
    if (active && !wasActiveRef.current) {
      const current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (
        pendingDialogTrigger &&
        pendingDialogTrigger.isConnected &&
        !dialogRef.current?.contains(pendingDialogTrigger)
      ) {
        previousElRef.current = pendingDialogTrigger;
      } else if (current && current !== document.body && !dialogRef.current?.contains(current)) {
        previousElRef.current = current;
      }
      if (!isTransient) {
        pendingDialogTrigger = null;
      }
      wasActiveRef.current = true;
    } else if (!active && wasActiveRef.current) {
      wasActiveRef.current = false;
    }
  }

  useLayoutEffect(() => {
    if (!active || typeof document === 'undefined') return;

    if (restoreRafRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(restoreRafRef.current);
      restoreRafRef.current = null;
    }

    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      dialog.focus({ preventScroll: true });
    }

    return () => {
      const restore = () => {
        restoreRafRef.current = null;
        const prev = previousElRef.current;
        previousElRef.current = null;
        wasActiveRef.current = false;
        if (
          prev &&
          prev.isConnected &&
          !prev.closest('[inert]') &&
          !(prev as HTMLButtonElement).disabled
        ) {
          if (pendingDialogTrigger === prev) {
            pendingDialogTrigger = null;
          }
          prev.focus({ preventScroll: true });
        }
      };

      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        restoreRafRef.current = window.requestAnimationFrame(restore);
      } else {
        restore();
      }
    };
  }, [dialogRef, active]);
}
