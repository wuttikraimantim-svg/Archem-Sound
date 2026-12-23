/**
 * Web Audio Studio Synth Engine
 * Generates warm, zero-latency ambient lounge music directly in the browser
 * with a real AnalyserNode for live spectrum visualization.
 */

interface SynthPresetConfig {
  bpm: number;
  chords: number[][];
  padType: OscillatorType;
  leadType: OscillatorType;
  filterHz: number;
}

const PRESETS: Record<string, SynthPresetConfig> = {
  morning_bossa: {
    bpm: 92,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [246.94, 293.66, 392.0, 440.0], // G9
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    padType: 'triangle',
    leadType: 'sine',
    filterHz: 1450,
  },
  afternoon_lofi: {
    bpm: 82,
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
    ],
    padType: 'sine',
    leadType: 'triangle',
    filterHz: 1150,
  },
  acoustic_lounge: {
    bpm: 76,
    chords: [
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [146.83, 220.0, 261.63, 329.63], // D9
    ],
    padType: 'triangle',
    leadType: 'sine',
    filterHz: 1300,
  },
  upbeat_office: {
    bpm: 104,
    chords: [
      [293.66, 369.99, 440.0, 554.37], // Dmaj7
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [220.0, 277.18, 329.63, 392.0], // A7
    ],
    padType: 'triangle',
    leadType: 'triangle',
    filterHz: 1650,
  },
};

class StudioSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timerId: number | null = null;
  private keepAliveOsc: OscillatorNode | null = null;
  private keepAliveGain: GainNode | null = null;
  private step = 0;
  private currentPreset: string | null = null;
  private volume = 0.75;
  private running = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 0.4;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.82;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public isUnlocked(): boolean {
    return this.ctx?.state === 'running';
  }

  public unlock(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Autoplay policy requires a user gesture
      });
    }
    return ctx.state === 'running';
  }

  public startKeepAlive(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.keepAliveOsc) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1, ctx.currentTime);
      gain.gain.setValueAtTime(0.00001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.keepAliveOsc = osc;
      this.keepAliveGain = gain;
    } catch {
      this.keepAliveOsc = null;
      this.keepAliveGain = null;
    }
  }

  public stopKeepAlive(): void {
    if (this.keepAliveOsc) {
      try {
        this.keepAliveOsc.stop();
        this.keepAliveOsc.disconnect();
      } catch {
        // ignore teardown
      }
      this.keepAliveOsc = null;
    }
    if (this.keepAliveGain) {
      try {
        this.keepAliveGain.disconnect();
      } catch {
        // ignore teardown
      }
      this.keepAliveGain = null;
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.4, this.ctx.currentTime, 0.05);
    }
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public start(presetId: string): void {
    const resolved = PRESETS[presetId] ? presetId : 'morning_bossa';
    if (this.running && this.currentPreset === resolved) {
      this.unlock();
      return;
    }
    this.stop();

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    this.currentPreset = resolved;
    this.running = true;
    this.step = 0;

    const cfg = PRESETS[resolved];
    const beatMs = Math.round((60 / cfg.bpm) * 1000);

    const playTick = () => {
      if (!this.running || !this.ctx || !this.masterGain) return;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
        return;
      }
      const now = this.ctx.currentTime;
      const chordIdx = Math.floor(this.step / 4) % cfg.chords.length;
      const chord = cfg.chords[chordIdx];

      // Play lush chord pad at the start of every 4-beat bar
      if (this.step % 4 === 0) {
        const barSec = (beatMs * 4) / 1000;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cfg.filterHz, now);
        filter.connect(this.masterGain);

        chord.forEach((freq) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = cfg.padType;
          osc.frequency.setValueAtTime(freq, now);

          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.11, now + 0.22);
          gain.gain.exponentialRampToValueAtTime(0.001, now + barSec);

          osc.connect(gain);
          gain.connect(filter);
          osc.start(now);
          osc.stop(now + barSec + 0.05);
        });
      }

      // Gentle melodic pluck note
      const noteFreq = chord[(this.step * 2 + chordIdx) % chord.length] * 2;
      const leadOsc = this.ctx.createOscillator();
      const leadGain = this.ctx.createGain();
      leadOsc.type = cfg.leadType;
      leadOsc.frequency.setValueAtTime(noteFreq, now);
      leadGain.gain.setValueAtTime(0.001, now);
      leadGain.gain.linearRampToValueAtTime(0.08, now + 0.03);
      leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

      leadOsc.connect(leadGain);
      leadGain.connect(this.masterGain);
      leadOsc.start(now);
      leadOsc.stop(now + 0.7);

      this.step += 1;
    };

    playTick();
    this.timerId = window.setInterval(playTick, beatMs);
  }

  public stop(): void {
    this.running = false;
    this.currentPreset = null;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public dispose(): void {
    this.stop();
    this.stopKeepAlive();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.analyser = null;
    }
  }
}

export const studioSynth = new StudioSynthEngine();
