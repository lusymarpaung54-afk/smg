import type { WeatherType } from './types';

/**
 * Zero-dependency Web Audio procedural nature soundscape & SFX synthesizer.
 * Produces wind howl, rain patter, distant thunder, footsteps, campfire crackle, and summit chimes.
 */
export class MountainAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private fireGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  private volume = 0.65;
  private muted = false;
  private birdTimer = 0;
  private thunderTimer = 0;

  unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Shared 2-second pink-ish noise buffer
      const sr = this.ctx.sampleRate;
      const len = sr * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.08) * 1.4;
      }

      // Wind loop
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 320;
      this.windFilter.Q.value = 1.4;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.06;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      // Rain loop
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1800;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Campfire crackle hum
      const fireSrc = this.ctx.createBufferSource();
      fireSrc.buffer = this.noiseBuffer;
      fireSrc.loop = true;
      const fireFilter = this.ctx.createBiquadFilter();
      fireFilter.type = 'lowpass';
      fireFilter.frequency.value = 420;
      this.fireGain = this.ctx.createGain();
      this.fireGain.gain.value = 0;
      fireSrc.connect(fireFilter);
      fireFilter.connect(this.fireGain);
      this.fireGain.connect(this.masterGain);
      fireSrc.start();

      this.initialized = true;
    } catch {
      // gracefully ignore audio failures
    }
  }

  setVolume(vol: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  updateAmbience(
    dt: number,
    altitudeRatio: number,
    weather: WeatherType,
    isNight: boolean,
    nearFire: boolean,
    elapsed: number
  ): void {
    if (!this.initialized || !this.ctx || !this.windGain || !this.windFilter || !this.rainGain || !this.fireGain) return;
    const now = this.ctx.currentTime;
    const weatherWind = weather === 'badai' ? 0.34 : weather === 'angin' ? 0.25 : weather === 'hujan' ? 0.14 : weather === 'kabut' ? 0.08 : 0.07;
    const windLevel = weatherWind * (0.75 + altitudeRatio * 0.9) * (0.85 + 0.15 * Math.sin(elapsed * 0.45));
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(240 + altitudeRatio * 340 + Math.sin(elapsed * 0.3) * 90, now, 0.3);

    const rainLevel = weather === 'badai' ? 0.22 : weather === 'hujan' ? 0.14 : 0;
    this.rainGain.gain.setTargetAtTime(rainLevel, now, 0.3);

    this.fireGain.gain.setTargetAtTime(nearFire ? 0.16 : 0, now, 0.2);

    // Subtle mountain birds during calm daytime
    this.birdTimer -= dt;
    if (this.birdTimer <= 0 && !isNight && weather !== 'badai' && weather !== 'hujan' && !this.muted) {
      this.birdTimer = 6 + Math.random() * 8;
      this.playBirdChirp();
    }

    // Thunder rumble during storms
    this.thunderTimer -= dt;
    if (weather === 'badai' && this.thunderTimer <= 0 && !this.muted) {
      this.thunderTimer = 9 + Math.random() * 10;
      this.playThunder();
    }
  }

  playFootstep(running: boolean): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = (running ? 620 : 460) * (0.92 + Math.random() * 0.16);
    const gain = this.ctx.createGain();
    const peak = running ? 0.14 : 0.085;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.12);
  }

  playJump(): void {
    this.playTone(150, 260, 0.12, 'sine', 0.09);
  }

  playUiClick(): void {
    this.playTone(520, 660, 0.06, 'triangle', 0.07);
  }

  playPhotoShutter(): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0, 0.1);
  }

  playMissionComplete(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      this.playToneAt(freq, this.ctx!.currentTime + i * 0.11, 0.35, 'triangle', 0.11);
    });
  }

  playSummitFanfare(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playToneAt(freq, this.ctx!.currentTime + i * 0.14, 0.65, 'triangle', 0.13);
    });
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1850 + Math.random() * 700;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.15);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.025, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  private playThunder(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 140;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0, 2.5);
  }

  private playTone(f0: number, f1: number, dur: number, type: OscillatorType, amp: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playToneAt(freq: number, when: number, dur: number, type: OscillatorType, amp: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(amp, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
