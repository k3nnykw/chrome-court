// Zero-dependency Web Audio API synthesizer for Chrome Court SFX

class SoundEngine {
  private ctx: AudioContext | null = null;
  private swishBuffer: AudioBuffer | null = null;
  private ripBuffer: AudioBuffer | null = null;
  private _enabled = true;
  private iosUnlockBound = false;

  constructor() {
    this.bindIOSUnlock();
  }

  private bindIOSUnlock(): void {
    if (this.iosUnlockBound || typeof window === 'undefined') return;
    this.iosUnlockBound = true;
    const unlock = () => {
      const ctx = this.ensureContext();
      if (ctx) {
        try {
          // Play a 1-sample silent buffer inside a direct touch gesture to unlock iOS/iPadOS Safari audio
          const silent = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.onended = () => {
            try {
              src.disconnect();
            } catch {
              // Ignore disconnect errors
            }
          };
          src.start(0);
        } catch {
          // Ignore unlock errors
        }
        if (ctx.state === 'running') {
          window.removeEventListener('touchstart', unlock);
          window.removeEventListener('pointerdown', unlock);
        }
      }
    };
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('pointerdown', unlock, { passive: true });
  }

  public get enabled(): boolean {
    return this._enabled;
  }

  public set enabled(value: boolean) {
    this._enabled = value;
    if (!value && this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this._enabled || typeof window === 'undefined') return null;
    try {
      if (this.ctx && this.ctx.state === 'closed') {
        this.ctx = null;
        this.swishBuffer = null;
        this.ripBuffer = null;
      }
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public dispose(): void {
    try {
      if (this.ctx && this.ctx.state !== 'closed') {
        this.ctx.close().catch(() => {});
      }
    } catch {
      // Ignore audio teardown errors
    } finally {
      this.ctx = null;
      this.swishBuffer = null;
      this.ripBuffer = null;
    }
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    volume: number,
    ramp: 'exp' | 'linear' = 'exp'
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
      if (endFreq !== startFreq) {
        if (ramp === 'exp') {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
        } else {
          osc.frequency.linearRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
        }
      }

      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration + 0.01);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    } catch {
      // Never throw from UI audio feedback
    }
  }

  private getNoiseBuffer(ctx: AudioContext, kind: 'swish' | 'rip'): AudioBuffer | null {
    try {
      if (kind === 'swish' && this.swishBuffer) return this.swishBuffer;
      if (kind === 'rip' && this.ripBuffer) return this.ripBuffer;

      const seconds = kind === 'swish' ? 0.18 : 0.32;
      const size = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i += 1) {
        const env =
          kind === 'swish'
            ? Math.exp(-i / (size * 0.35))
            : Math.sin((i / size) * Math.PI) * 0.9;
        data[i] = (Math.random() * 2 - 1) * env;
      }

      if (kind === 'swish') this.swishBuffer = buffer;
      else this.ripBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  public playCardSelect(selected: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(
      ctx,
      'triangle',
      selected ? 420 : 320,
      selected ? 680 : 210,
      ctx.currentTime,
      0.065,
      0.12
    );
  }

  public playSubShuffle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i += 1) {
      this.playTone(ctx, 'sine', 240 + i * 70, 160, now + i * 0.045, 0.04, 0.08);
    }
  }

  public playScoreTick(stepIndex: number, accent: string): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const semitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semi = semitones[Math.min(stepIndex, semitones.length - 1)];
    const baseFreq = accent === 'rose' ? 180 : 330 * Math.pow(2, semi / 12);
    const type: OscillatorType = accent === 'gold' || accent === 'purple' ? 'triangle' : 'sine';
    this.playTone(
      ctx,
      type,
      baseFreq,
      baseFreq * (accent === 'rose' ? 0.75 : 1.15),
      ctx.currentTime,
      0.11,
      0.14
    );
  }

  public playSwishAndSlam(bigScore: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const buffer = this.getNoiseBuffer(ctx, 'swish');
    if (buffer) {
      try {
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2400, now);
        filter.frequency.exponentialRampToValueAtTime(900, now + 0.16);
        filter.Q.value = 1.6;
        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.18, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        noise.onended = () => {
          try {
            noise.disconnect();
            filter.disconnect();
            noiseGain.disconnect();
          } catch {
            // Ignore
          }
        };
        noise.start(now);
      } catch {
        // Ignore
      }
    }

    this.playTone(ctx, 'sine', bigScore ? 150 : 120, 42, now + 0.04, 0.25, bigScore ? 0.24 : 0.16);

    if (bigScore) {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        this.playTone(ctx, 'triangle', freq, freq, now + 0.06 + idx * 0.03, 0.38, 0.09);
      });
    }
  }

  public playPackRip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const buffer = this.getNoiseBuffer(ctx, 'rip');
    if (buffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1600, now);
        hp.frequency.linearRampToValueAtTime(4200, now + 0.28);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        src.connect(hp);
        hp.connect(g);
        g.connect(ctx.destination);
        src.onended = () => {
          try {
            src.disconnect();
            hp.disconnect();
            g.disconnect();
          } catch {
            // Ignore
          }
        };
        src.start(now);
      } catch {
        // Ignore
      }
    }

    [440, 554.37, 659.25, 880, 1108.73].forEach((freq, i) => {
      this.playTone(ctx, 'sine', freq, freq, now + 0.1 + i * 0.045, 0.42, 0.08);
    });
  }

  public playCardReveal(tierIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (tierIndex >= 7) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, idx) => {
        this.playTone(ctx, 'triangle', f, f, now + idx * 0.055, 0.85, 0.14);
      });
      return;
    }

    if (tierIndex >= 5) {
      [587.33, 739.99, 880, 1174.66].forEach((f, idx) => {
        this.playTone(ctx, 'triangle', f, f, now + idx * 0.045, 0.48, 0.12);
      });
      return;
    }

    const startFreq = 320 + tierIndex * 70;
    this.playTone(ctx, 'triangle', startFreq, startFreq * 1.4, now, 0.14, 0.11);
  }

  public playBuzzerWin(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
      this.playTone(ctx, 'triangle', f, f, now + i * 0.05, 0.62, 0.11);
    });
  }

  public playCashRegister(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [987.77, 1318.51].forEach((f, idx) => {
      this.playTone(ctx, 'sine', f, f, now + idx * 0.07, 0.2, 0.12);
    });
  }

  public playGameOverBuzzer(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, 'sawtooth', 140, 115, ctx.currentTime, 0.45, 0.12, 'linear');
  }
}

export const sfx = new SoundEngine();
