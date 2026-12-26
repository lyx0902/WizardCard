// ============================================================================
// WizardCard (巫师牌) - Pure Web Audio API Procedural Sound Synthesizer
// Zero external audio assets required; 100% offline-capable for single .exe.
// ============================================================================

type AudioContextConstructor = typeof AudioContext;

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: AudioContextConstructor;
}

interface ToneOptions {
  startTime: number;
  duration: number;
  type: OscillatorType;
  startFreq: number;
  endFreq?: number;
  peakGain: number;
  attack?: number;
  filterFreq?: number;
  filterQ?: number;
  detune?: number;
}

interface NoiseBurstOptions {
  startTime: number;
  duration: number;
  filterType: BiquadFilterType;
  startFreq: number;
  endFreq?: number;
  q?: number;
  peakGain: number;
  attack?: number;
}

interface BellOptions {
  startTime: number;
  duration: number;
  freq: number;
  peakGain: number;
  overtoneRatio?: number;
  overtoneGain?: number;
  attack?: number;
}

const MIN_GAIN = 0.0001;
const HOVER_DEBOUNCE_MS = 45;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private volume = 0.7;
  private lastHoverAt = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = Boolean(enabled);
    this.syncMasterGain();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    this.volume = Math.min(1, Math.max(0, volume));
    this.syncMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  /**
   * Optional explicit unlock hook for first user pointer/key gesture.
   * Individual play* methods also lazily initialize and resume safely.
   */
  public unlock(): void {
    this.ensureContext();
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    try {
      const target = this.enabled ? this.volume : 0;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    } catch {
      // Ignore Web Audio state errors in restricted environments
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0) return null;
    if (typeof window === 'undefined') return null;

    if (this.ctx) {
      if (this.ctx.state === 'closed') {
        this.ctx = null;
        this.masterGain = null;
        this.noiseBuffer = null;
      } else {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        return this.ctx;
      }
    }

    const AudioCtx =
      window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();

      // Gentle mastering compressor prevents clipping during multi-voice chords or shuffles
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.enabled ? this.volume : 0, ctx.currentTime);

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      return ctx;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }

    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);

    // Warm lightly-smoothed noise (softer than raw harsh white static)
    let prev = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      prev = prev * 0.25 + white * 0.75;
      channel[i] = prev;
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  private playTone(ctx: AudioContext, opts: ToneOptions): void {
    if (!this.masterGain) return;
    const {
      startTime,
      duration,
      type,
      startFreq,
      endFreq,
      peakGain,
      attack = 0.008,
      filterFreq,
      filterQ = 0.8,
      detune = 0,
    } = opts;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (endFreq !== undefined && endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        startTime + duration
      );
    }
    if (detune !== 0) {
      osc.detune.setValueAtTime(detune, startTime);
    }

    const gain = ctx.createGain();
    const safePeak = Math.max(MIN_GAIN, peakGain);
    const attackEnd = startTime + Math.min(attack, duration * 0.45);
    gain.gain.setValueAtTime(MIN_GAIN, startTime);
    gain.gain.linearRampToValueAtTime(safePeak, attackEnd);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, startTime + duration);

    if (filterFreq !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, startTime);
      filter.Q.setValueAtTime(filterQ, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoiseBurst(ctx: AudioContext, opts: NoiseBurstOptions): void {
    if (!this.masterGain) return;
    const {
      startTime,
      duration,
      filterType,
      startFreq,
      endFreq,
      q = 1.2,
      peakGain,
      attack = 0.004,
    } = opts;

    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), startTime);
    if (endFreq !== undefined && endFreq !== startFreq) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, endFreq),
        startTime + duration
      );
    }
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    const safePeak = Math.max(MIN_GAIN, peakGain);
    const attackEnd = startTime + Math.min(attack, duration * 0.4);
    gain.gain.setValueAtTime(MIN_GAIN, startTime);
    gain.gain.linearRampToValueAtTime(safePeak, attackEnd);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    // Randomize buffer start offset so rapid card/shuffle sounds stay organic
    const maxOffset = Math.max(0, source.buffer.duration - duration - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    source.start(startTime, offset);
    source.stop(startTime + duration + 0.02);
  }

  private playBell(ctx: AudioContext, opts: BellOptions): void {
    const {
      startTime,
      duration,
      freq,
      peakGain,
      overtoneRatio = 2.0,
      overtoneGain = 0.28,
      attack = 0.006,
    } = opts;

    this.playTone(ctx, {
      startTime,
      duration,
      type: 'sine',
      startFreq: freq,
      peakGain,
      attack,
    });

    this.playTone(ctx, {
      startTime,
      duration: duration * 0.65,
      type: 'sine',
      startFreq: freq * overtoneRatio,
      peakGain: peakGain * overtoneGain,
      attack: attack * 0.7,
    });
  }

  private run(fn: (ctx: AudioContext, now: number) => void): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      fn(ctx, ctx.currentTime);
    } catch {
      // Never propagate audio errors to UI or test runners
    }
  }

  // --------------------------------------------------------------------------
  // Tabletop Card Foley & UI Cues
  // --------------------------------------------------------------------------

  /** Ultra-subtle soft parchment brush */
  public playCardHover(): void {
    const nowMs = Date.now();
    if (nowMs - this.lastHoverAt < HOVER_DEBOUNCE_MS) return;
    this.lastHoverAt = nowMs;

    this.run((ctx, now) => {
      this.playNoiseBurst(ctx, {
        startTime: now,
        duration: 0.032,
        filterType: 'bandpass',
        startFreq: 2400,
        endFreq: 3100,
        q: 1.5,
        peakGain: 0.055,
        attack: 0.007,
      });
    });
  }

  /** Crisp paper flick noise burst */
  public playCardDeal(): void {
    this.run((ctx, now) => {
      this.playNoiseBurst(ctx, {
        startTime: now,
        duration: 0.058,
        filterType: 'bandpass',
        startFreq: 1750,
        endFreq: 3400,
        q: 1.4,
        peakGain: 0.22,
        attack: 0.003,
      });

      this.playTone(ctx, {
        startTime: now,
        duration: 0.028,
        type: 'triangle',
        startFreq: 540,
        endFreq: 240,
        peakGain: 0.08,
        attack: 0.002,
      });
    });
  }

  /** Warm tactile felt card-slap thump + snap */
  public playCardPlay(): void {
    this.run((ctx, now) => {
      // Soft baize tabletop thump
      this.playTone(ctx, {
        startTime: now,
        duration: 0.095,
        type: 'triangle',
        startFreq: 168,
        endFreq: 58,
        peakGain: 0.34,
        attack: 0.003,
        filterFreq: 420,
      });

      // Linen card edge snap
      this.playNoiseBurst(ctx, {
        startTime: now,
        duration: 0.048,
        filterType: 'bandpass',
        startFreq: 1350,
        endFreq: 900,
        q: 1.1,
        peakGain: 0.24,
        attack: 0.002,
      });
    });
  }

  /** Rapid riffle cascade of 7 soft flicks */
  public playShuffle(): void {
    this.run((ctx, now) => {
      const flickCount = 7;
      for (let i = 0; i < flickCount; i += 1) {
        const t = now + i * 0.032 + (i % 2) * 0.004;
        const centerFreq = 1650 + i * 165;
        this.playNoiseBurst(ctx, {
          startTime: t,
          duration: 0.03,
          filterType: 'bandpass',
          startFreq: centerFreq,
          endFreq: centerFreq * 1.25,
          q: 1.6,
          peakGain: 0.14 + (i === flickCount - 1 ? 0.05 : 0),
          attack: 0.002,
        });
      }

      // Gentle concluding deck-square tap
      this.playTone(ctx, {
        startTime: now + flickCount * 0.032 + 0.02,
        duration: 0.065,
        type: 'sine',
        startFreq: 130,
        endFreq: 68,
        peakGain: 0.16,
        attack: 0.004,
      });
    });
  }

  /** Antique brass stamp / chime click */
  public playBidConfirm(): void {
    this.run((ctx, now) => {
      // Crisp stamp click
      this.playNoiseBurst(ctx, {
        startTime: now,
        duration: 0.022,
        filterType: 'bandpass',
        startFreq: 1200,
        q: 1.4,
        peakGain: 0.14,
        attack: 0.002,
      });

      // Warm brass bell resonance (D5 + A5)
      this.playBell(ctx, {
        startTime: now + 0.005,
        duration: 0.26,
        freq: 587.33,
        peakGain: 0.16,
        overtoneRatio: 2.756,
        overtoneGain: 0.22,
      });

      this.playBell(ctx, {
        startTime: now + 0.045,
        duration: 0.24,
        freq: 880.0,
        peakGain: 0.12,
        overtoneRatio: 2.0,
        overtoneGain: 0.2,
      });
    });
  }

  /** Warm pleasant wooden/harp 2-note arpeggio */
  public playTrickWin(): void {
    this.run((ctx, now) => {
      const notes = [587.33, 880.0]; // D5 -> A5
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.085;
        this.playTone(ctx, {
          startTime: t,
          duration: 0.32,
          type: 'triangle',
          startFreq: freq,
          peakGain: 0.2,
          attack: 0.005,
          filterFreq: 2400,
        });
        this.playTone(ctx, {
          startTime: t,
          duration: 0.2,
          type: 'sine',
          startFreq: freq * 2,
          peakGain: 0.06,
          attack: 0.004,
        });
      });
    });
  }

  // --------------------------------------------------------------------------
  // Arcane & 25th Anniversary Special Card Cues
  // --------------------------------------------------------------------------

  /** Shimmering arcane major-9th bell chord (Dmaj9) */
  public playWizardCast(): void {
    this.run((ctx, now) => {
      const chord = [587.33, 739.99, 880.0, 1108.73, 1318.51]; // D5, F#5, A5, C#6, E6
      chord.forEach((freq, idx) => {
        const t = now + idx * 0.036;
        this.playBell(ctx, {
          startTime: t,
          duration: 0.85 - idx * 0.05,
          freq,
          peakGain: 0.11,
          overtoneRatio: 2.0,
          overtoneGain: 0.32,
          attack: 0.012,
        });
        // Subtle detuned shimmer voice
        this.playTone(ctx, {
          startTime: t + 0.01,
          duration: 0.72,
          type: 'sine',
          startFreq: freq,
          peakGain: 0.045,
          attack: 0.02,
          detune: 7,
        });
      });
    });
  }

  /** Playful bright mischievous two-bell jingle */
  public playJesterChime(): void {
    this.run((ctx, now) => {
      const jingle = [
        { freq: 783.99, offset: 0, dur: 0.2 },      // G5
        { freq: 987.77, offset: 0.055, dur: 0.22 }, // B5
        { freq: 1174.66, offset: 0.115, dur: 0.32 }, // D6
      ];
      jingle.forEach(({ freq, offset, dur }) => {
        this.playBell(ctx, {
          startTime: now + offset,
          duration: dur,
          freq,
          peakGain: 0.15,
          overtoneRatio: 3.01,
          overtoneGain: 0.25,
          attack: 0.003,
        });
      });
    });
  }

  /** Deep brassy low-pass resonant sweep */
  public playDragonRoar(): void {
    this.run((ctx, now) => {
      if (!this.masterGain) return;
      const duration = 0.68;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(980, now);
      filter.frequency.exponentialRampToValueAtTime(175, now + duration);
      filter.Q.setValueAtTime(4.2, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(MIN_GAIN, now);
      env.gain.linearRampToValueAtTime(0.28, now + 0.06);
      env.gain.exponentialRampToValueAtTime(MIN_GAIN, now + duration);

      filter.connect(env);
      env.connect(this.masterGain);

      // Detuned dark brass horn pair
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(77.78, now); // Eb2
      osc1.frequency.exponentialRampToValueAtTime(51.91, now + duration); // Ab1
      osc1.connect(filter);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(116.54, now); // Bb2
      osc2.frequency.exponentialRampToValueAtTime(73.42, now + duration); // D2
      osc2.detune.setValueAtTime(-11, now);
      osc2.connect(filter);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + duration + 0.03);
      osc2.stop(now + duration + 0.03);

      // Fiery breath noise undercurrent
      this.playNoiseBurst(ctx, {
        startTime: now + 0.02,
        duration: 0.52,
        filterType: 'lowpass',
        startFreq: 520,
        endFreq: 160,
        q: 1.8,
        peakGain: 0.18,
        attack: 0.05,
      });
    });
  }

  /** Delicate high crystalline pentatonic twinkle */
  public playFairySparkle(): void {
    this.run((ctx, now) => {
      // D-major pentatonic celesta cascade
      const notes = [880.0, 987.77, 1174.66, 1318.51, 1479.98, 1760.0];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.048;
        this.playBell(ctx, {
          startTime: t,
          duration: 0.42,
          freq,
          peakGain: 0.1,
          overtoneRatio: 2.99,
          overtoneGain: 0.22,
          attack: 0.004,
        });
      });
    });
  }

  /** Punchy filtered noise boom */
  public playBombBlast(): void {
    this.run((ctx, now) => {
      // Sub-bass impact drop
      this.playTone(ctx, {
        startTime: now,
        duration: 0.28,
        type: 'sine',
        startFreq: 132,
        endFreq: 34,
        peakGain: 0.44,
        attack: 0.003,
      });

      // Initial crack transient
      this.playNoiseBurst(ctx, {
        startTime: now,
        duration: 0.065,
        filterType: 'bandpass',
        startFreq: 1600,
        endFreq: 600,
        q: 0.9,
        peakGain: 0.28,
        attack: 0.002,
      });

      // Deep rolling explosion body
      this.playNoiseBurst(ctx, {
        startTime: now + 0.008,
        duration: 0.48,
        filterType: 'lowpass',
        startFreq: 1050,
        endFreq: 120,
        q: 1.5,
        peakGain: 0.34,
        attack: 0.006,
      });
    });
  }

  /** Mystical harp glissando */
  public playSpecialCard(): void {
    this.run((ctx, now) => {
      // Luminous D Lydian harp sweep
      const notes = [587.33, 739.99, 830.61, 880.0, 1108.73, 1174.66];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.042;
        this.playTone(ctx, {
          startTime: t,
          duration: 0.46,
          type: 'triangle',
          startFreq: freq,
          peakGain: 0.13,
          attack: 0.005,
          filterFreq: 3200,
        });
        this.playTone(ctx, {
          startTime: t,
          duration: 0.34,
          type: 'sine',
          startFreq: freq * 2,
          peakGain: 0.045,
          attack: 0.004,
        });
      });
    });
  }

  // --------------------------------------------------------------------------
  // Round Scoring, Victory & UI Click Cues
  // --------------------------------------------------------------------------

  /** Triumphant warm brass-harp triad */
  public playRoundHit(): void {
    this.run((ctx, now) => {
      const triad = [293.66, 369.99, 440.0, 587.33]; // D4, F#4, A4, D5
      triad.forEach((freq, idx) => {
        const t = now + idx * 0.055;
        this.playTone(ctx, {
          startTime: t,
          duration: 0.52,
          type: 'triangle',
          startFreq: freq,
          peakGain: 0.17,
          attack: 0.014,
          filterFreq: 1850,
        });
        this.playBell(ctx, {
          startTime: t + 0.01,
          duration: 0.45,
          freq: freq * 2,
          peakGain: 0.06,
          overtoneRatio: 2.0,
          overtoneGain: 0.2,
        });
      });
    });
  }

  /** Gentle muted woodblock descending two-tone */
  public playRoundMiss(): void {
    this.run((ctx, now) => {
      const tones = [
        { freq: 329.63, offset: 0 },     // E4
        { freq: 261.63, offset: 0.135 }, // C4
      ];
      tones.forEach(({ freq, offset }) => {
        const t = now + offset;
        this.playTone(ctx, {
          startTime: t,
          duration: 0.2,
          type: 'triangle',
          startFreq: freq,
          endFreq: freq * 0.96,
          peakGain: 0.2,
          attack: 0.005,
          filterFreq: 950,
        });
        this.playTone(ctx, {
          startTime: t,
          duration: 0.16,
          type: 'sine',
          startFreq: freq * 1.5,
          peakGain: 0.055,
          attack: 0.003,
        });
      });
    });
  }

  /** Celebratory medieval guild fanfare chord progression */
  public playVictoryFanfare(): void {
    this.run((ctx, now) => {
      // Noble D -> G -> A -> D medieval brass & harp progression
      const chords: Array<{ time: number; dur: number; freqs: number[]; gain: number }> = [
        { time: 0.0, dur: 0.28, freqs: [293.66, 440.0, 587.33], gain: 0.13 },
        { time: 0.26, dur: 0.28, freqs: [392.0, 493.88, 587.33], gain: 0.13 },
        { time: 0.52, dur: 0.3, freqs: [440.0, 554.37, 659.25], gain: 0.14 },
        {
          time: 0.82,
          dur: 0.92,
          freqs: [293.66, 369.99, 440.0, 587.33, 739.99, 880.0],
          gain: 0.14,
        },
      ];

      chords.forEach(({ time, dur, freqs, gain }) => {
        freqs.forEach((freq, idx) => {
          this.playTone(ctx, {
            startTime: now + time + idx * 0.012,
            duration: dur,
            type: 'triangle',
            startFreq: freq,
            peakGain: gain,
            attack: 0.018,
            filterFreq: 1900,
          });
          // Soft warm brass sawtooth undertone for lower voices
          if (idx < 3) {
            this.playTone(ctx, {
              startTime: now + time,
              duration: dur * 0.9,
              type: 'sawtooth',
              startFreq: freq,
              peakGain: gain * 0.28,
              attack: 0.025,
              filterFreq: 1100,
            });
          }
        });
      });

      // Sparkling harp flourish crowning the final chord
      const flourish = [587.33, 739.99, 880.0, 1174.66, 1479.98];
      flourish.forEach((freq, idx) => {
        this.playBell(ctx, {
          startTime: now + 0.88 + idx * 0.055,
          duration: 0.62,
          freq,
          peakGain: 0.09,
          overtoneRatio: 2.0,
          overtoneGain: 0.25,
        });
      });
    });
  }

  /** Crisp soft UI wood/ivory click */
  public playClick(): void {
    this.run((ctx, now) => {
      this.playTone(ctx, {
        startTime: now,
        duration: 0.026,
        type: 'sine',
        startFreq: 720,
        endFreq: 330,
        peakGain: 0.14,
        attack: 0.002,
      });

      this.playNoiseBurst(ctx, {
        startTime: now,
        duration: 0.014,
        filterType: 'bandpass',
        startFreq: 2400,
        q: 1.8,
        peakGain: 0.075,
        attack: 0.001,
      });
    });
  }
}

export const soundEngine = new SoundEngine();
