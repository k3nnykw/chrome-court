// Studio-grade zero-dependency procedural Web Audio API synth, foley & spatial sound engine for CHROME COURT

interface AmbientBedHandle {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  gain: GainNode;
  filter: BiquadFilterNode;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;

  private swishBuffer: AudioBuffer | null = null;
  private ripBuffer: AudioBuffer | null = null;
  private snapBuffer: AudioBuffer | null = null;
  private crowdBuffer: AudioBuffer | null = null;

  private ambientBed: AmbientBedHandle | null = null;
  private fadingAmbientBeds = new Set<AmbientBedHandle>();
  private ambientRequested = false;

  private _enabled = true;
  private unlockHandler: (() => void) | null = null;
  private visibilityBound = false;
  private lastHoverMs = 0;

  constructor() {
    this.bindIOSUnlock();
    this.bindVisibility();
  }

  private unbindIOSUnlock(): void {
    if (!this.unlockHandler || typeof window === 'undefined') return;
    const handler = this.unlockHandler;
    this.unlockHandler = null;
    window.removeEventListener('touchstart', handler);
    window.removeEventListener('touchend', handler);
    window.removeEventListener('pointerdown', handler);
    window.removeEventListener('click', handler);
    window.removeEventListener('keydown', handler);
  }

  private bindIOSUnlock(): void {
    if (this.unlockHandler || typeof window === 'undefined') return;
    const unlock = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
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
      const finalizeUnlock = () => {
        if (!this.ctx || this.ctx !== ctx) return;
        if (!this._enabled || (typeof document !== 'undefined' && document.hidden)) {
          this.stopAmbientBed(true);
          if (this.ctx.state !== 'closed' && (this.ctx.state as string) !== 'suspended') {
            this.ctx.suspend().catch(() => {});
          }
          return;
        }
        if (this.ctx.state === 'running') {
          this.unbindIOSUnlock();
          this.syncAmbientBed(this.ctx);
        }
      };
      if (ctx.state === 'running') {
        finalizeUnlock();
      } else if (ctx.state !== 'closed') {
        ctx.resume().then(finalizeUnlock).catch(() => {});
      }
    };
    this.unlockHandler = unlock;
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || this.ctx.state === 'closed') return;
      if (document.hidden) {
        this.stopAmbientBed(true);
        if ((this.ctx.state as string) !== 'suspended') {
          this.ctx.suspend().catch(() => {});
        }
      } else if (this._enabled && (this.ctx.state as string) !== 'running') {
        const activeCtx = this.ctx;
        // Proactively arm gesture unlock so even a hung/pending iOS non-gesture resume() recovers on next touch
        this.bindIOSUnlock();
        activeCtx
          .resume()
          .then(() => {
            if (this.ctx !== activeCtx) return;
            if (!this._enabled || document.hidden) {
              this.stopAmbientBed(true);
              activeCtx.suspend().catch(() => {});
            } else if (activeCtx.state === 'running') {
              this.unbindIOSUnlock();
              this.syncAmbientBed(activeCtx);
            } else {
              this.bindIOSUnlock();
            }
          })
          .catch(() => {
            if (this.ctx === activeCtx && this._enabled && !document.hidden) {
              this.bindIOSUnlock();
            }
          });
      } else if (this._enabled && this.ctx.state === 'running') {
        this.unbindIOSUnlock();
        this.syncAmbientBed(this.ctx);
      }
    });
  }

  public get enabled(): boolean {
    return this._enabled;
  }

  public set enabled(value: boolean) {
    this._enabled = value;
    if (!value) {
      // Immediately stop & disconnect ambient oscillators BEFORE suspending AudioContext so they never leak or double on resume
      this.stopAmbientBed(true);
      if (this.ctx && this.ctx.state !== 'closed' && (this.ctx.state as string) !== 'suspended') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (this.ctx && this.ctx.state !== 'closed') {
      if (typeof document !== 'undefined' && document.hidden) return;
      const activeCtx = this.ctx;
      if ((activeCtx.state as string) !== 'running') {
        this.bindIOSUnlock();
        activeCtx
          .resume()
          .then(() => {
            if (this.ctx !== activeCtx) return;
            if (!this._enabled || (typeof document !== 'undefined' && document.hidden)) {
              this.stopAmbientBed(true);
              activeCtx.suspend().catch(() => {});
            } else if (activeCtx.state === 'running') {
              this.unbindIOSUnlock();
              this.syncAmbientBed(activeCtx);
            } else {
              this.bindIOSUnlock();
            }
          })
          .catch(() => {
            if (this.ctx === activeCtx && this._enabled && !(typeof document !== 'undefined' && document.hidden)) {
              this.bindIOSUnlock();
            }
          });
      } else {
        this.unbindIOSUnlock();
        this.syncAmbientBed(activeCtx);
      }
    }
  }

  private syncAmbientBed(ctx: AudioContext): void {
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (!this._enabled || !this.ambientRequested || isHidden || ctx.state !== 'running') {
      this.stopAmbientBed(ctx.state !== 'running' || isHidden);
      return;
    }
    this.startAmbientBed(ctx);
  }

  private buildArenaImpulse(ctx: AudioContext): AudioBuffer {
    const duration = 0.95;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        const rem = 1 - i / length;
        const white = Math.random() * 2 - 1;
        // Fast cubic decay matches pow(1 - t, 2.75) without 90,000 transcendental pow() calls on mobile CPU
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * rem * rem * rem * 0.65;
      }
      // Subtle early arena reflections (16ms, 31ms, 52ms)
      const reflections = [0.016, 0.031, 0.052];
      reflections.forEach((sec, idx) => {
        const sampleIdx = Math.floor(sec * ctx.sampleRate) + ch * 19;
        if (sampleIdx < length) {
          data[sampleIdx] += (0.26 - idx * 0.06) * (ch === 0 ? 1 : -1);
        }
      });
    }
    return impulse;
  }

  private getRunningContext(): AudioContext | null {
    if (
      !this._enabled ||
      !this.ctx ||
      this.ctx.state !== 'running' ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return null;
    }
    return this.ctx;
  }

  private ensureContext(): AudioContext | null {
    if (
      !this._enabled ||
      typeof window === 'undefined' ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return null;
    }
    try {
      if (this.ctx && this.ctx.state === 'closed') {
        this.resetGraphRefs();
      }
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        const createdCtx = new AudioCtx();
        this.ctx = createdCtx;
        createdCtx.addEventListener('statechange', () => {
          if (this.ctx !== createdCtx) return;
          const state = createdCtx.state as string;
          if (state === 'interrupted') {
            this.stopAmbientBed(true);
            this.bindIOSUnlock();
          } else if (state === 'running') {
            if (!this._enabled || (typeof document !== 'undefined' && document.hidden)) {
              this.stopAmbientBed(true);
              createdCtx.suspend().catch(() => {});
            } else {
              this.unbindIOSUnlock();
              this.syncAmbientBed(createdCtx);
            }
          }
        });

        // Master mastering chain: masterGain -> gentle compressor -> destination
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.9, this.ctx.currentTime);

        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);

        // Defer stereo arena reverb impulse generation off the click gesture frame so first tap has 0ms audio stall
        const masterForReverb = this.masterGain;
        window.setTimeout(() => {
          if (this.ctx !== createdCtx || this.masterGain !== masterForReverb || createdCtx.state === 'closed') {
            return;
          }
          try {
            const conv = createdCtx.createConvolver();
            conv.buffer = this.buildArenaImpulse(createdCtx);
            const send = createdCtx.createGain();
            send.gain.setValueAtTime(0.24, createdCtx.currentTime);
            send.connect(conv);
            conv.connect(masterForReverb);
            this.reverbNode = conv;
            this.reverbSend = send;
          } catch {
            this.reverbNode = null;
            this.reverbSend = null;
          }
        }, 0);
      }
      // Handle both 'suspended' and iOS Safari's 'interrupted' state
      if ((this.ctx.state as string) !== 'running' && this.ctx.state !== 'closed') {
        const activeCtx = this.ctx;
        this.bindIOSUnlock();
        activeCtx
          .resume()
          .then(() => {
            if (this.ctx !== activeCtx) return;
            if (!this._enabled || (typeof document !== 'undefined' && document.hidden)) {
              this.stopAmbientBed(true);
              activeCtx.suspend().catch(() => {});
            } else if (activeCtx.state === 'running') {
              this.unbindIOSUnlock();
              this.syncAmbientBed(activeCtx);
            } else {
              this.bindIOSUnlock();
            }
          })
          .catch(() => {
            if (this.ctx === activeCtx && this._enabled && !(typeof document !== 'undefined' && document.hidden)) {
              this.bindIOSUnlock();
            }
          });
      } else if (this.ctx.state === 'running') {
        this.unbindIOSUnlock();
        this.syncAmbientBed(this.ctx);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private teardownAmbientHandle(handle: AmbientBedHandle): void {
    this.fadingAmbientBeds.delete(handle);
    handle.oscA.onended = null;
    try {
      handle.oscA.stop();
    } catch {
      // Ignore already-stopped oscillator
    }
    try {
      handle.oscB.stop();
    } catch {
      // Ignore already-stopped oscillator
    }
    try {
      handle.oscA.disconnect();
      handle.oscB.disconnect();
      handle.filter.disconnect();
      handle.gain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }

  private resetGraphRefs(): void {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.reverbNode = null;
    this.reverbSend = null;
    this.swishBuffer = null;
    this.ripBuffer = null;
    this.snapBuffer = null;
    this.crowdBuffer = null;
    this.ambientBed = null;
    this.fadingAmbientBeds.clear();
  }

  public dispose(): void {
    this.stopAmbientBed(true);
    try {
      if (this.ctx && this.ctx.state !== 'closed') {
        this.ctx.close().catch(() => {});
      }
    } catch {
      // Ignore audio teardown errors
    } finally {
      this.resetGraphRefs();
    }
  }

  /** Ultra-subtle (-34 dB) warm vault harmonic air bed — gently fades in on user interaction */
  public setAmbientActive(active: boolean): void {
    this.ambientRequested = active;
    if (!active) {
      this.stopAmbientBed(!this.ctx || this.ctx.state !== 'running');
      return;
    }
    if (this.ctx) {
      this.syncAmbientBed(this.ctx);
    }
  }

  private startAmbientBed(ctx: AudioContext): void {
    if (this.ambientBed || !this.masterGain) return;
    // Immediately clean up any still-fading ambient pair so beds never overlap
    if (this.fadingAmbientBeds.size > 0) {
      for (const handle of Array.from(this.fadingAmbientBeds)) {
        this.teardownAmbientHandle(handle);
      }
    }
    try {
      const now = ctx.currentTime;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(65.41, now); // Warm C2 arena sub-air
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(98.0, now); // Soft G2 fifth

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.016, now + 1.8);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      oscA.start(now);
      oscB.start(now);

      this.ambientBed = { oscA, oscB, filter, gain };
    } catch {
      // Ignore ambient bed init errors
    }
  }

  private stopAmbientBed(immediate = false): void {
    const ctx = this.ctx;
    const active = this.ambientBed;
    this.ambientBed = null;

    if (immediate || !ctx || ctx.state !== 'running') {
      for (const handle of Array.from(this.fadingAmbientBeds)) {
        this.teardownAmbientHandle(handle);
      }
      if (active) {
        this.teardownAmbientHandle(active);
      }
      return;
    }

    if (!active) return;
    this.fadingAmbientBeds.add(active);
    try {
      const now = ctx.currentTime;
      active.gain.gain.cancelScheduledValues(now);
      active.gain.gain.setValueAtTime(Math.max(0.0001, active.gain.gain.value), now);
      active.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      active.oscA.stop(now + 0.25);
      active.oscB.stop(now + 0.25);
      active.oscA.onended = () => {
        this.teardownAmbientHandle(active);
      };
    } catch {
      this.teardownAmbientHandle(active);
    }
  }

  private connectOutput(
    ctx: AudioContext,
    source: AudioNode,
    pan: number,
    reverbMix: number
  ): () => void {
    const dest = this.masterGain ?? ctx.destination;
    const clampedPan = Math.max(-0.85, Math.min(0.85, pan));
    let panner: StereoPannerNode | null = null;
    let wetGain: GainNode | null = null;

    try {
      if (typeof ctx.createStereoPanner === 'function' && Math.abs(clampedPan) > 0.01) {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(clampedPan, ctx.currentTime);
        source.connect(panner);
        panner.connect(dest);
      } else {
        source.connect(dest);
      }

      if (reverbMix > 0.01 && this.reverbSend) {
        wetGain = ctx.createGain();
        wetGain.gain.setValueAtTime(reverbMix, ctx.currentTime);
        (panner ?? source).connect(wetGain);
        wetGain.connect(this.reverbSend);
      }
    } catch {
      try {
        source.connect(dest);
      } catch {
        // Ignore
      }
    }

    return () => {
      try {
        source.disconnect();
        panner?.disconnect();
        wetGain?.disconnect();
      } catch {
        // Ignore
      }
    };
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    volume: number,
    options?: {
      ramp?: 'exp' | 'linear';
      pan?: number;
      reverb?: number;
      attack?: number;
      filterHz?: number;
    }
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const ramp = options?.ramp ?? 'exp';
      const attack = options?.attack ?? 0.005;

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(24, startFreq), startTime);
      if (endFreq !== startFreq) {
        if (ramp === 'exp') {
          osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), startTime + duration);
        } else {
          osc.frequency.linearRampToValueAtTime(Math.max(24, endFreq), startTime + duration);
        }
      }

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(attack, duration * 0.35));
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration + 0.015);

      let filter: BiquadFilterNode | null = null;
      if (options?.filterHz) {
        filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(options.filterHz, startTime);
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }

      const disconnectOut = this.connectOutput(
        ctx,
        gain,
        options?.pan ?? 0,
        options?.reverb ?? 0.18
      );

      osc.onended = () => {
        try {
          osc.disconnect();
          filter?.disconnect();
        } catch {
          // Ignore
        }
        disconnectOut();
      };
      osc.start(startTime);
      osc.stop(startTime + duration + 0.025);
    } catch {
      // Never throw from UI audio feedback
    }
  }

  private getNoiseBuffer(
    ctx: AudioContext,
    kind: 'swish' | 'rip' | 'snap' | 'crowd'
  ): AudioBuffer | null {
    try {
      if (kind === 'swish' && this.swishBuffer) return this.swishBuffer;
      if (kind === 'rip' && this.ripBuffer) return this.ripBuffer;
      if (kind === 'snap' && this.snapBuffer) return this.snapBuffer;
      if (kind === 'crowd' && this.crowdBuffer) return this.crowdBuffer;

      const seconds =
        kind === 'snap' ? 0.045 : kind === 'swish' ? 0.22 : kind === 'rip' ? 0.38 : 1.1;
      const size = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let pink = 0;
      for (let i = 0; i < size; i += 1) {
        const t = i / size;
        const white = Math.random() * 2 - 1;
        if (kind === 'snap') {
          data[i] = white * Math.exp(-t * 9.5);
        } else if (kind === 'swish') {
          data[i] = white * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) * Math.exp(-t * 3.8);
        } else if (kind === 'rip') {
          // Crinkled foil micro-burst modulation
          const crinkle = 0.55 + 0.45 * Math.sin(t * 95 + Math.random() * 1.4);
          data[i] = white * Math.sin(t * Math.PI) * crinkle;
        } else {
          // Warm pink arena crowd swell (polynomial decay avoids 48,000 Math.pow calls on mobile CPU)
          pink = pink * 0.86 + white * 0.14;
          const attack = t < 0.38 ? t / 0.38 : 1;
          const rem = 1 - t;
          const swell = attack * rem * Math.sqrt(rem);
          data[i] = pink * swell * 2.1;
        }
      }

      if (kind === 'swish') this.swishBuffer = buffer;
      else if (kind === 'rip') this.ripBuffer = buffer;
      else if (kind === 'snap') this.snapBuffer = buffer;
      else this.crowdBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private playFilteredNoise(
    ctx: AudioContext,
    kind: 'swish' | 'rip' | 'snap' | 'crowd',
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    startHz: number,
    endHz: number,
    q: number,
    volume: number,
    pan = 0,
    reverb = 0.2
  ): void {
    const buffer = this.getNoiseBuffer(ctx, kind);
    if (!buffer) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(startHz, startTime);
      if (endHz !== startHz) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), startTime + duration);
      }
      filter.Q.value = q;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      const disconnectOut = this.connectOutput(ctx, gain, pan, reverb);

      src.onended = () => {
        try {
          src.disconnect();
          filter.disconnect();
        } catch {
          // Ignore
        }
        disconnectOut();
      };
      src.start(startTime);
      src.stop(startTime + duration + 0.02);
    } catch {
      // Ignore
    }
  }

  /** Ultra-subtle sleeved cardstock brush on pointer hover (never creates AudioContext before user gesture) */
  public playCardHover(pan = 0): void {
    const ctx = this.getRunningContext();
    if (!ctx || typeof performance === 'undefined') {
      return;
    }
    const nowMs = performance.now();
    if (nowMs - this.lastHoverMs < 65) return;
    this.lastHoverMs = nowMs;

    const now = ctx.currentTime;
    this.playFilteredNoise(
      ctx,
      'snap',
      now,
      0.028,
      'bandpass',
      3400,
      2100,
      2.2,
      0.026,
      pan,
      0.06
    );
  }

  /** Physical Topps Chrome card snap + warm harmonic click on select/deselect */
  public playCardSelect(selected: boolean, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp acrylic/cardstock transient
    this.playFilteredNoise(
      ctx,
      'snap',
      now,
      0.036,
      'bandpass',
      selected ? 2600 : 1700,
      selected ? 1400 : 900,
      1.8,
      selected ? 0.075 : 0.055,
      pan,
      0.12
    );
    // Warm tonal snap body
    this.playTone(ctx, 'triangle', selected ? 392 : 311, selected ? 659.25 : 220, now, 0.07, 0.1, {
      pan,
      reverb: 0.16,
      filterHz: 2800,
    });
    if (selected) {
      this.playTone(ctx, 'sine', 987.77, 1318.51, now + 0.012, 0.055, 0.045, {
        pan,
        reverb: 0.25,
      });
    }
  }

  /** Tactile machined brass/obsidian UI button click */
  public playButtonClick(kind: 'primary' | 'secondary' | 'ui' = 'ui'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'primary') {
      this.playFilteredNoise(ctx, 'snap', now, 0.032, 'bandpass', 2200, 1200, 1.5, 0.07, 0, 0.18);
      this.playTone(ctx, 'triangle', 180, 95, now, 0.08, 0.12, { reverb: 0.2 });
      this.playTone(ctx, 'sine', 523.25, 659.25, now + 0.01, 0.09, 0.065, { reverb: 0.28 });
    } else if (kind === 'secondary') {
      this.playFilteredNoise(ctx, 'snap', now, 0.028, 'bandpass', 2800, 1600, 2.0, 0.055, 0, 0.14);
      this.playTone(ctx, 'sine', 440, 587.33, now, 0.065, 0.06, { reverb: 0.2 });
    } else {
      this.playFilteredNoise(ctx, 'snap', now, 0.024, 'bandpass', 3000, 1900, 2.1, 0.04, 0, 0.1);
    }
  }

  /** Realistic stereo-sweeping 5-card substitution riffle */
  public playSubShuffle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 5; i += 1) {
      const t = now + i * 0.036;
      const pan = -0.6 + i * 0.3;
      this.playFilteredNoise(ctx, 'snap', t, 0.035, 'bandpass', 2200 + i * 240, 1100, 1.6, 0.065, pan, 0.18);
      this.playTone(ctx, 'triangle', 220 + i * 35, 165, t, 0.038, 0.045, { pan, reverb: 0.14 });
    }
  }

  /** Tasteful crystalline chime when locking in a tier 2+ combo preview */
  public playComboPreview(tier: number): void {
    if (tier < 2) return;
    const ctx = this.getRunningContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord =
      tier >= 4 ? [523.25, 659.25, 783.99, 1046.5] : tier >= 3 ? [440, 554.37, 659.25] : [392, 587.33];
    chord.forEach((f, idx) => {
      this.playTone(ctx, 'sine', f, f, now + idx * 0.028, 0.24, 0.035, {
        pan: (idx - (chord.length - 1) / 2) * 0.22,
        reverb: 0.38,
      });
    });
  }

  /** Escalating harmonic Rhodes/marimba scoring tick with stereo court positioning & accent timbre */
  public playScoreTick(stepIndex: number, accent: string, pan = 0): void {
    const ctx = this.getRunningContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pentatonic = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
    const semi = pentatonic[Math.min(stepIndex, pentatonic.length - 1)];

    if (accent === 'rose') {
      // Q4 Boss Rival Lock — deep damped low-end thud
      this.playTone(ctx, 'sawtooth', 165, 92, now, 0.18, 0.11, {
        pan,
        reverb: 0.28,
        filterHz: 420,
      });
      this.playTone(ctx, 'sine', 95, 58, now, 0.2, 0.13, { pan, reverb: 0.2 });
      return;
    }

    const baseFreq = 293.66 * Math.pow(2, semi / 12); // Warm D major pentatonic ascent
    const isFoil = accent === 'gold' || accent === 'purple';
    const isSynergy = accent === 'emerald';

    // Core warm pluck
    this.playTone(ctx, 'triangle', baseFreq, baseFreq * 1.01, now, 0.16, 0.12, {
      pan,
      reverb: 0.32,
      filterHz: isFoil ? 4200 : 2800,
    });
    // Soft bell overtone
    this.playTone(ctx, 'sine', baseFreq * 2, baseFreq * 2.02, now + 0.008, 0.14, isFoil ? 0.065 : 0.04, {
      pan,
      reverb: 0.42,
    });

    if (isFoil) {
      // Metallic refractor sparkle shimmer
      this.playTone(ctx, 'sine', baseFreq * 3, baseFreq * 3.04, now + 0.02, 0.22, 0.036, {
        pan: pan * 0.7,
        reverb: 0.55,
      });
    } else if (isSynergy) {
      // Resonant harmonic fifth for ability/slab synergy
      this.playTone(ctx, 'triangle', baseFreq * 1.498, baseFreq * 1.5, now + 0.015, 0.2, 0.055, {
        pan: -pan * 0.4,
        reverb: 0.42,
        filterHz: 3000,
      });
    }
  }

  /** Nylon net swish + deep hardwood arena sub-drop + championship chord swell + big-play crowd roar */
  public playSwishAndSlam(bigScore: boolean, scoreValue = 0): void {
    const ctx = this.getRunningContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Sculpted nylon net swish
    this.playFilteredNoise(ctx, 'swish', now, 0.21, 'bandpass', 3200, 980, 1.7, 0.19, 0, 0.42);
    this.playFilteredNoise(ctx, 'swish', now + 0.03, 0.16, 'highpass', 4200, 2200, 0.8, 0.08, 0.15, 0.35);

    // 2. Deep arena bass slam impact
    this.playTone(ctx, 'sine', bigScore ? 148 : 118, 38, now + 0.035, 0.32, bigScore ? 0.24 : 0.17, {
      reverb: 0.25,
    });

    // 3. Championship chord bloom & subtle arena crowd swell on big plays
    if (bigScore || scoreValue >= 1200) {
      const notes = bigScore ? [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5] : [329.63, 493.88, 659.25];
      notes.forEach((freq, idx) => {
        this.playTone(ctx, 'triangle', freq, freq, now + 0.055 + idx * 0.028, 0.52, 0.068, {
          pan: (idx - (notes.length - 1) / 2) * 0.18,
          reverb: 0.5,
          filterHz: 2600,
        });
      });
      this.playFilteredNoise(ctx, 'crowd', now + 0.08, 0.95, 'bandpass', 820, 1350, 0.75, bigScore ? 0.095 : 0.055, 0, 0.65);
    }
  }

  /** Multi-stage physical metallic foil pack tear + radiant interior chord bloom */
  public playPackRip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Crisp crinkled foil tear sweeping left-to-right across stereo field
    this.playFilteredNoise(ctx, 'rip', now, 0.34, 'highpass', 1500, 4800, 0.9, 0.22, -0.3, 0.28);
    this.playFilteredNoise(ctx, 'snap', now + 0.06, 0.04, 'bandpass', 4200, 2400, 1.8, 0.11, 0.2, 0.2);

    // Luminous harmonic light-burst reveal chord
    [440, 554.37, 659.25, 880, 1108.73, 1318.51].forEach((freq, i) => {
      this.playTone(ctx, 'sine', freq, freq, now + 0.12 + i * 0.042, 0.56, 0.062, {
        pan: -0.45 + i * 0.18,
        reverb: 0.55,
      });
    });
  }

  /** Rarity-tiered 3D card flip & reveal sound design (culminating in 1/1 Superfractor fanfare) */
  public playCardReveal(tierIndex: number, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Crisp cardstock flip transient
    this.playFilteredNoise(ctx, 'snap', now, 0.04, 'bandpass', 2400, 1300, 1.7, 0.085, pan, 0.2);

    if (tierIndex >= 7) {
      // 1/1 SUPERFRACTOR: sub-drop + golden harmonic fanfare + shimmer choir
      this.playTone(ctx, 'sine', 130, 40, now, 0.45, 0.22, { reverb: 0.35 });
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0].forEach((f, idx) => {
        this.playTone(ctx, 'triangle', f, f, now + 0.03 + idx * 0.052, 0.95, 0.095, {
          pan: -0.5 + idx * 0.16,
          reverb: 0.65,
          filterHz: 4600,
        });
      });
      this.playFilteredNoise(ctx, 'crowd', now + 0.1, 1.0, 'bandpass', 950, 1500, 0.8, 0.08, 0, 0.65);
      return;
    }

    if (tierIndex >= 5) {
      // Gold / Red Wave rare pull shimmer arpeggio
      [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, idx) => {
        this.playTone(ctx, 'triangle', f, f, now + idx * 0.042, 0.58, 0.088, {
          pan: pan * 0.6 + (idx - 2) * 0.14,
          reverb: 0.52,
          filterHz: 3600,
        });
      });
      return;
    }

    if (tierIndex >= 2) {
      // Prism / Wave refractor dual chime
      const f = 392 + tierIndex * 55;
      this.playTone(ctx, 'triangle', f, f * 1.25, now, 0.22, 0.095, { pan, reverb: 0.38 });
      this.playTone(ctx, 'sine', f * 1.5, f * 2, now + 0.03, 0.26, 0.06, { pan, reverb: 0.45 });
      return;
    }

    const startFreq = 320 + tierIndex * 65;
    this.playTone(ctx, 'triangle', startFreq, startFreq * 1.32, now, 0.14, 0.09, {
      pan,
      reverb: 0.24,
    });
  }

  /** Warm Championship Arena quarter-victory fanfare */
  public playBuzzerWin(fromUserGesture = false): void {
    const ctx = fromUserGesture ? this.ensureContext() : this.getRunningContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, 'sine', 130.81, 65.41, now, 0.4, 0.18, { reverb: 0.35 });
    [261.63, 329.63, 392.0, 523.25, 659.25, 783.99].forEach((f, i) => {
      this.playTone(ctx, 'triangle', f, f, now + i * 0.052, 0.72, 0.088, {
        pan: -0.4 + i * 0.16,
        reverb: 0.55,
        filterHz: 3200,
      });
    });
    this.playFilteredNoise(ctx, 'crowd', now + 0.12, 1.0, 'bandpass', 900, 1450, 0.7, 0.085, 0, 0.65);
  }

  /** Crisp metallic Hobby Shop vault/coin purchase chime */
  public playCashRegister(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playFilteredNoise(ctx, 'snap', now, 0.03, 'highpass', 3600, 5000, 1.2, 0.06, -0.15, 0.2);
    [987.77, 1318.51, 1975.53].forEach((f, idx) => {
      this.playTone(ctx, 'sine', f, f, now + idx * 0.055, 0.24, idx === 2 ? 0.045 : 0.09, {
        pan: -0.15 + idx * 0.15,
        reverb: 0.36,
      });
    });
  }

  /** Warm authentic stadium end-of-game horn (detuned filtered brass pair, never harsh) */
  public playGameOverBuzzer(): void {
    const ctx = this.getRunningContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, 'sawtooth', 146.83, 128, now, 0.65, 0.09, {
      ramp: 'linear',
      pan: -0.18,
      reverb: 0.5,
      filterHz: 520,
    });
    this.playTone(ctx, 'sawtooth', 148.4, 129.5, now, 0.65, 0.09, {
      ramp: 'linear',
      pan: 0.18,
      reverb: 0.5,
      filterHz: 520,
    });
    this.playTone(ctx, 'sine', 73.42, 65.41, now, 0.7, 0.14, {
      ramp: 'linear',
      reverb: 0.35,
    });
  }
}

export const sfx = new SoundEngine();
