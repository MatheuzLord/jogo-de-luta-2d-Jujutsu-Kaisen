// Procedural Arcade Fighting Game SFX & Retro Synth BGM (Web Audio API)
// Zero external audio assets required; works offline & on file://.

window.JJK = window.JJK || {};

(function (JJK) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.master = null;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.bgmMode = 'none'; // 'menu' | 'battle' | 'domain' | 'none'
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.28;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.setValueAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime);
      }
      return this.muted;
    }

    noiseBurst(duration, filterFreq, gainVal = 0.35, type = 'bandpass') {
      const ctx = this.ensure();
      if (!ctx) return;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;

      const g = ctx.createGain();
      const now = ctx.currentTime;
      g.gain.setValueAtTime(gainVal, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(now);
    }

    tone(freqStart, freqEnd, duration, wave = 'square', gainVal = 0.25, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      const g = ctx.createGain();
      g.gain.setValueAtTime(gainVal, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playMenuMove() {
      this.tone(540, 720, 0.05, 'square', 0.14);
    }

    playMenuConfirm() {
      this.tone(440, 880, 0.09, 'square', 0.2);
      this.tone(660, 1180, 0.12, 'triangle', 0.18, 0.05);
    }

    playSwing() {
      this.noiseBurst(0.07, 1100, 0.16, 'bandpass');
    }

    playHit(heavy = false) {
      if (heavy) {
        this.tone(170, 42, 0.16, 'sawtooth', 0.42);
        this.noiseBurst(0.14, 650, 0.45, 'lowpass');
      } else {
        this.tone(240, 75, 0.09, 'square', 0.28);
        this.noiseBurst(0.08, 1300, 0.28, 'bandpass');
      }
    }

    playBlock() {
      this.tone(620, 310, 0.08, 'triangle', 0.24);
      this.noiseBurst(0.05, 2200, 0.18, 'highpass');
    }

    playDash() {
      this.noiseBurst(0.11, 1800, 0.2, 'highpass');
      this.tone(220, 420, 0.08, 'sine', 0.12);
    }

    playBlackFlash() {
      this.tone(110, 32, 0.34, 'sawtooth', 0.52);
      this.tone(920, 160, 0.22, 'square', 0.32, 0.02);
      this.noiseBurst(0.28, 900, 0.55, 'lowpass');
    }

    playSlash() {
      this.tone(980, 210, 0.11, 'sawtooth', 0.24);
      this.noiseBurst(0.09, 2600, 0.24, 'highpass');
    }

    playEnergy() {
      this.tone(180, 520, 0.22, 'sawtooth', 0.22);
      this.tone(270, 780, 0.24, 'sine', 0.18, 0.03);
    }

    playDomain() {
      this.tone(90, 45, 0.65, 'sawtooth', 0.44);
      this.tone(180, 360, 0.5, 'triangle', 0.28, 0.08);
      this.tone(360, 720, 0.55, 'sine', 0.22, 0.18);
      this.noiseBurst(0.45, 420, 0.32, 'lowpass');
    }

    playKO() {
      this.tone(140, 28, 0.6, 'sawtooth', 0.5);
      this.noiseBurst(0.45, 500, 0.5, 'lowpass');
    }

    playRoundStart() {
      this.tone(330, 440, 0.1, 'square', 0.22);
      this.tone(440, 660, 0.14, 'square', 0.24, 0.11);
    }

    setBGM(mode) {
      if (this.bgmMode === mode) return;
      this.bgmMode = mode;
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (mode === 'none') return;

      const battleBass = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
      const battleLead = [440, 0, 523.25, 587.33, 659.25, 587.33, 523.25, 493.88, 440, 0, 392, 440, 523.25, 0, 659.25, 783.99];
      const domainBass = [82.41, 82.41, 98.0, 110.0, 82.41, 123.47, 110.0, 98.0];
      const menuNotes = [220, 261.63, 329.63, 392, 329.63, 261.63, 293.66, 349.23];

      const intervalMs = mode === 'menu' ? 230 : (mode === 'domain' ? 125 : 145);

      this.bgmTimer = setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const step = this.bgmStep++;
        if (this.bgmMode === 'menu') {
          const n = menuNotes[step % menuNotes.length];
          this.tone(n, n * 0.99, 0.18, 'triangle', 0.05);
        } else if (this.bgmMode === 'battle') {
          const b = battleBass[step % battleBass.length];
          this.tone(b, b * 0.98, 0.12, 'sawtooth', 0.055);
          const l = battleLead[step % battleLead.length];
          if (l > 0 && step % 2 === 0) {
            this.tone(l, l, 0.11, 'square', 0.035);
          }
          if (step % 4 === 2) {
            this.noiseBurst(0.035, 4200, 0.035, 'highpass');
          }
        } else if (this.bgmMode === 'domain') {
          const b = domainBass[step % domainBass.length];
          this.tone(b, b * 0.95, 0.11, 'sawtooth', 0.07);
          const hi = b * (step % 3 === 0 ? 4 : 3);
          this.tone(hi, hi * 1.02, 0.09, 'square', 0.038);
          if (step % 2 === 0) {
            this.noiseBurst(0.03, 3200, 0.04, 'highpass');
          }
        }
      }, intervalMs);
    }
  }

  JJK.sound = new SoundEngine();
})(window.JJK);
