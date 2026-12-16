import React, { Component, ComponentType, Suspense, lazy, useEffect, useRef } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';

/**
 * Wraps a dynamic import factory so a transient chunk fetch failure automatically retries once
 * and future mounts after an ErrorBoundary retry can create a fresh import attempt.
 */
export function createRetryableLazy<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): {
  loadComponent: () => React.LazyExoticComponent<T>;
} {
  return {
    loadComponent: () =>
      lazy(() =>
        factory().catch(async () => {
          await new Promise((r) => window.setTimeout(r, 250));
          return factory();
        })
      ),
  };
}

interface LoadingFallbackProps {
  kind: 'modal' | 'screen';
  label: string;
  onDismiss?: () => void;
}

const LazyLoadingFallback: React.FC<LoadingFallbackProps> = ({ kind, label, onDismiss }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  useDialogFocus(ref, kind === 'modal', { isTransientFallback: true });

  useEffect(() => {
    if (kind !== 'modal' || !onDismiss) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kind, onDismiss]);

  if (kind === 'screen') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="min-h-[100dvh] screen-safe arena-bg flex items-center justify-center p-6"
      >
        <div className="vault-glass rounded-2xl border border-amber-300/35 px-6 py-4 text-center">
          <div className="font-display text-sm tracking-wider text-amber-200">
            LOADING {label.toUpperCase()}...
          </div>
          <div className="mt-1 text-xs font-hud text-slate-300">
            Preparing championship vault assets
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={`Loading ${label}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 modal-safe-backdrop outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && onDismiss) onDismiss();
      }}
    >
      <div className="vault-glass rounded-2xl border border-amber-300/35 px-6 py-4 text-center shadow-2xl">
        <div className="font-display text-sm tracking-wider text-amber-200">
          LOADING {label.toUpperCase()}...
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="vault-pill mt-3 px-4 py-1.5 rounded-lg text-xs font-hud font-bold uppercase text-slate-200 cursor-pointer hover:brightness-125"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
};

interface ErrorFallbackProps {
  kind: 'modal' | 'screen';
  label: string;
  onRetry: () => void;
  onDismiss?: () => void;
}

const LazyErrorFallback: React.FC<ErrorFallbackProps> = ({ kind, label, onRetry, onDismiss }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  // Preserve pendingDialogTrigger across Retry -> Loading -> Real Modal; Close/Escape still restores & clears it
  useDialogFocus(ref, true, { isTransientFallback: kind === 'modal' });

  useEffect(() => {
    if (!onDismiss) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);

  const card = (
    <div className="vault-glass w-full max-w-sm rounded-2xl border border-rose-400/50 p-6 text-center shadow-2xl">
      <div className="font-display text-lg text-amber-200">COULD NOT LOAD {label.toUpperCase()}</div>
      <p className="mt-2 text-xs text-slate-300">
        Your connection may have dropped or the app updated in the background. Retry or reload without losing your progress.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={onRetry}
          className="btn-bevel-gold px-4 py-2 rounded-xl font-hud text-xs font-bold uppercase cursor-pointer"
        >
          Retry
        </button>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            className="vault-pill px-4 py-2 rounded-xl font-hud text-xs font-bold uppercase text-slate-200 cursor-pointer hover:brightness-125"
          >
            Close
          </button>
        ) : (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="vault-pill px-4 py-2 rounded-xl font-hud text-xs font-bold uppercase text-slate-200 cursor-pointer hover:brightness-125"
          >
            Reload App
          </button>
        )}
      </div>
    </div>
  );

  if (kind === 'screen') {
    return (
      <div
        ref={ref}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-label={`Error loading ${label}`}
        className="min-h-[100dvh] screen-safe arena-bg flex items-center justify-center p-6 outline-none"
      >
        {card}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alertdialog"
      aria-modal="true"
      aria-label={`Error loading ${label}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 modal-safe-backdrop outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && onDismiss) onDismiss();
      }}
    >
      {card}
    </div>
  );
};

interface LazyBoundaryProps {
  kind: 'modal' | 'screen';
  label: string;
  onDismiss?: () => void;
  onRetry?: () => void;
  resetKey?: string | number;
  children: React.ReactNode;
}

interface LazyBoundaryState {
  hasError: boolean;
}

export class LazyBoundary extends Component<LazyBoundaryProps, LazyBoundaryState> {
  public state: LazyBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): LazyBoundaryState {
    return { hasError: true };
  }

  public componentDidUpdate(prevProps: LazyBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleRetry = (): void => {
    this.props.onRetry?.();
    this.setState({ hasError: false });
  };

  private handleDismiss = (): void => {
    // Re-arm the lazy factory if dismissed from an error or cancelled during load so re-opening retries cleanly
    this.props.onRetry?.();
    this.setState({ hasError: false });
    this.props.onDismiss?.();
  };

  public render(): React.ReactNode {
    const { kind, label, onDismiss, children } = this.props;
    const dismissHandler = onDismiss ? this.handleDismiss : undefined;
    if (this.state.hasError) {
      return (
        <LazyErrorFallback
          kind={kind}
          label={label}
          onRetry={this.handleRetry}
          onDismiss={dismissHandler}
        />
      );
    }
    return (
      <Suspense fallback={<LazyLoadingFallback kind={kind} label={label} onDismiss={dismissHandler} />}>
        {children}
      </Suspense>
    );
  }
}
